package ec.edu.espe.meraki.comercial;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.util.Base64;
import android.webkit.CookieManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.Cookie;
import okhttp3.HttpUrl;
import okhttp3.Interceptor;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okhttp3.ResponseBody;
import org.json.JSONTokener;

@CapacitorPlugin(name = "MerakiNative")
public class MerakiNativePlugin extends Plugin {
    private static final int MAX_RESPONSE_BYTES = 16 * 1024 * 1024;
    private static final int MAX_BASE64_LENGTH = 4 * ((MAX_RESPONSE_BYTES + 2) / 3);
    private static final String SESSION_COOKIE = "meraki_session";
    private static final Pattern SESSION_HEADER = Pattern.compile("(?:^|;\\s*)(meraki_session=[a-f0-9]{64})(?:;|$)");
    private static final List<String> API_METHODS = Arrays.asList("GET", "HEAD", "POST", "PATCH", "PUT", "DELETE");

    private final ExecutorService files = Executors.newSingleThreadExecutor();
    private final AtomicBoolean savingFile = new AtomicBoolean();
    private final OkHttpClient client = new OkHttpClient.Builder()
        .followRedirects(false)
        .followSslRedirects(false)
        .retryOnConnectionFailure(false)
        .callTimeout(25, TimeUnit.SECONDS)
        .addInterceptor(this::useSessionCookie)
        .build();

    private Response useSessionCookie(Interceptor.Chain chain) throws IOException {
        Request request = chain.request();
        String url = request.url().toString();
        CookieManager cookies = CookieManager.getInstance();
        String stored = cookies.getCookie(url);
        if (stored != null) {
            Matcher matcher = SESSION_HEADER.matcher(stored);
            if (matcher.find()) request = request.newBuilder().header("Cookie", matcher.group(1)).build();
        }

        Response response = chain.proceed(request);
        for (String value : response.headers("Set-Cookie")) {
            Cookie cookie = Cookie.parse(request.url(), value);
            if (cookie != null && SESSION_COOKIE.equals(cookie.name()) && cookie.httpOnly()
                    && cookie.hostOnly() && request.url().host().equals(cookie.domain()) && "/".equals(cookie.path())) {
                // Only the network layer handles this header. Preserve the server's expiry and flags.
                cookies.setCookie(url, value);
                cookies.flush();
            }
        }
        return response;
    }

    private HttpUrl apiUrl(String path) {
        HttpUrl origin = HttpUrl.parse(getConfig().getString("apiOrigin", ""));
        boolean debug = (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (origin == null || !origin.username().isEmpty() || !origin.password().isEmpty()
                || !"/".equals(origin.encodedPath()) || origin.query() != null || origin.fragment() != null
                || (!origin.isHttps() && !debug)) {
            throw new IllegalStateException("El APK no tiene un servidor de API válido.");
        }

        URI relative = URI.create(path);
        if (!path.startsWith("/api/") || relative.getRawAuthority() != null || relative.getFragment() != null
                || relative.getPath().contains("\\")) {
            throw new IllegalArgumentException("La ruta no pertenece a la API.");
        }
        HttpUrl url = origin.resolve(path);
        if (url == null || !url.encodedPath().startsWith("/api/")) {
            throw new IllegalArgumentException("La ruta no pertenece a la API.");
        }
        return url;
    }

    @PluginMethod
    public void request(PluginCall call) {
        Request request;
        try {
            String method = call.getString("method", "GET").toUpperCase(Locale.ROOT);
            if (!API_METHODS.contains(method)) throw new IllegalArgumentException("Método no admitido.");
            JSObject headers = call.getObject("headers", new JSObject());
            String contentType = headers.getString("content-type", "application/json");
            String data = call.getString("data");
            RequestBody body = "GET".equals(method) || "HEAD".equals(method)
                    ? null
                    : RequestBody.create(data == null ? "" : data, MediaType.get(contentType));
            Request.Builder builder = new Request.Builder()
                .url(apiUrl(call.getString("path", "")))
                .method(method, body);
            String operation = headers.getString("idempotency-key");
            if (operation != null) builder.header("Idempotency-Key", operation);
            request = builder.build();
        } catch (IllegalArgumentException | IllegalStateException error) {
            call.reject(error.getMessage());
            return;
        }

        boolean binary = Boolean.TRUE.equals(call.getBoolean("binary", false));
        client.newCall(request).enqueue(new Callback() {
            @Override
            public void onFailure(Call failedCall, IOException error) {
                call.reject("No se pudo conectar con el servidor.");
            }

            @Override
            public void onResponse(Call httpCall, Response response) {
                try (Response closeable = response) {
                    call.resolve(readResponse(closeable, binary));
                } catch (Exception error) {
                    call.reject("No se pudo leer la respuesta del servidor.");
                }
            }
        });
    }

    private JSObject readResponse(Response response, boolean binary) throws Exception {
        JSObject result = new JSObject();
        result.put("status", response.code());
        String type = response.header("Content-Type", "");
        if (!type.isEmpty()) result.put("contentType", type);

        ResponseBody body = response.body();
        if (body == null || response.code() == 204 || response.code() == 205 || response.code() == 304) return result;
        byte[] bytes;
        try (InputStream input = body.byteStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) {
                if (output.size() + count > MAX_RESPONSE_BYTES) throw new IOException("Respuesta demasiado grande.");
                output.write(buffer, 0, count);
            }
            bytes = output.toByteArray();
        }

        if (binary && response.isSuccessful()) {
            result.put("data", Base64.encodeToString(bytes, Base64.NO_WRAP));
        } else if (bytes.length > 0 && type.toLowerCase(Locale.ROOT).startsWith("application/json")) {
            result.put("data", new JSONTokener(new String(bytes, StandardCharsets.UTF_8)).nextValue());
        }
        return result;
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        String name = call.getString("filename", "");
        String type = call.getString("contentType", "").split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
        String encoded = call.getString("base64", "");
        if (!name.matches("[A-Za-z0-9][A-Za-z0-9_.-]{0,127}")
                || !("application/pdf".equals(type) || "text/csv".equals(type))
                || encoded.isEmpty() || encoded.length() > MAX_BASE64_LENGTH) {
            call.reject("El archivo no se puede guardar.");
            return;
        }
        if (!savingFile.compareAndSet(false, true)) {
            call.reject("Ya hay una descarga en curso.");
            return;
        }

        files.execute(() -> {
            File pending = null;
            try {
                pending = File.createTempFile("meraki-save-", ".tmp", getContext().getCacheDir());
                try (FileOutputStream output = new FileOutputStream(pending)) {
                    output.write(Base64.decode(encoded, Base64.DEFAULT));
                }
                // Capacitor saves activity options on recreation. Keep only the cache filename there.
                call.getData().remove("base64");
                call.getData().put("pendingFile", pending.getName());
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(type)
                    .putExtra(Intent.EXTRA_TITLE, name);
                File prepared = pending;
                getActivity().runOnUiThread(() -> {
                    try {
                        startActivityForResult(call, intent, "onDocumentSelected");
                    } catch (ActivityNotFoundException error) {
                        prepared.delete();
                        savingFile.set(false);
                        call.reject("Este dispositivo no tiene un selector de archivos disponible.");
                    }
                });
            } catch (Exception error) {
                if (pending != null) pending.delete();
                savingFile.set(false);
                call.reject("No se pudo preparar el archivo.");
            }
        });
    }

    @ActivityCallback
    private void onDocumentSelected(PluginCall call, ActivityResult result) {
        if (call == null) {
            savingFile.set(false);
            return;
        }
        String name = call.getString("pendingFile", "");
        if (!name.matches("meraki-save-[A-Za-z0-9-]+\\.tmp")) {
            savingFile.set(false);
            call.reject("No se encontró la descarga preparada.");
            return;
        }
        File pending = new File(getContext().getCacheDir(), name);
        Intent data = result.getData();
        Uri destination = result.getResultCode() == Activity.RESULT_OK && data != null ? data.getData() : null;
        if (destination == null) {
            pending.delete();
            savingFile.set(false);
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        files.execute(() -> {
            try (FileInputStream input = new FileInputStream(pending);
                    OutputStream output = getContext().getContentResolver().openOutputStream(destination, "wt")) {
                if (output == null) throw new IOException("El destino no está disponible.");
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    output.write(buffer, 0, count);
                }
            } catch (Exception error) {
                call.reject("No se pudo guardar el archivo en la ubicación elegida.");
                return;
            } finally {
                pending.delete();
                savingFile.set(false);
            }
            call.resolve(new JSObject().put("saved", true));
        });
    }

    @Override
    protected void handleOnDestroy() {
        client.dispatcher().cancelAll();
        files.shutdown();
        super.handleOnDestroy();
    }
}
