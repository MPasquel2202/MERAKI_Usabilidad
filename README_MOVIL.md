# MERAKI Comercial para Android

## Demo autónoma para el estudio de usabilidad

La variante **MERAKI Comercial Demo** incluye el frontend y el catálogo de prueba. Los clientes, inventario, alertas y ventas se guardan de forma persistente en el dispositivo. Iniciar sesión, vender y generar el comprobante PDF funcionan con el teléfono desconectado. Instalar la demo en otro teléfono crea otro conjunto de datos de prueba.

### Instalar y entrar

1. Transfiere **MERAKI-Comercial-demo.apk** al teléfono Android e inicia la instalación desde Archivos. Si Android lo solicita, habilita la instalación para la aplicación que abrió el archivo y continúa.
2. Abre **MERAKI Comercial Demo**. Desde **Cuentas de prueba** puedes consultar los accesos para los tres roles.
3. Entra con `gerente@meraki.test`, `vendedor@meraki.test` o `cajero@meraki.test`. La contraseña común es `MerakiDemo2026!`.

La demo se instala con un identificador propio, `ec.edu.espe.meraki.comercial.demo`. Para volver a los datos iniciales, borra el almacenamiento de la **demo** en los ajustes de Android. Eso elimina los registros creados durante la prueba en ese teléfono.

### Volver a compilar

Desde la raíz del repositorio, con JDK 21, Android SDK Platform 35 y Android SDK Build Tools 34.0.0 y 35.0.0:

```sh
npm ci
npm run android:demo
```

El APK queda en `android/app/build/outputs/apk/debug/MERAKI-Comercial-demo.apk`. Para instalar desde tu PC con el teléfono conectado y depuración USB habilitada, usa:

```sh
adb install -r android/app/build/outputs/apk/debug/MERAKI-Comercial-demo.apk
```

Para verificar el frontend autónomo en Chromium sin red, ejecuta `npm run test:mobile-offline`. El ensayo usa una instalación de prueba separada y comprueba que nunca se solicite una API externa.

### Verificación de la demo

La firma y el contenido del APK debug se verificaron con Android Build Tools. Las dos pruebas de Chromium sin conexión pasaron contra los recursos extraídos del APK final. Comprobaron el alta de un cliente, la venta y el cambio de existencias, la persistencia al recargar, los PDF, la reposición y los permisos. El puente Android se emuló en estas pruebas. La instalación y los selectores nativos quedan por comprobar en un teléfono físico.

Para repetir la prueba con el contenido del instalador, extrae el APK como archivo ZIP y configura `MERAKI_OFFLINE_TEST_WEB_DIR` con la ruta completa a su carpeta `assets/public` antes de ejecutar `npm run test:mobile-offline`.

## Variante conectada del proyecto original

La aplicación Android incluye el frontend React compilado dentro del APK mediante Capacitor 7. PC y Android llaman al mismo servidor Express y comparten sus cuentas, permisos, clientes, facturas y existencias en SQLite. El APK requiere acceso al servidor para operar. El servidor puede atender la web y la API en el mismo puerto.

## Requisitos

- Node.js 24.12 o posterior dentro de la serie 24 y npm.
- Android Studio o herramientas de línea de comandos de Android.
- JDK 21 para Gradle. Configura el JDK de Gradle en Android Studio o establece `JAVA_HOME`.
- Android SDK Platform 35, Build Tools 34.0.0 y Platform Tools. Configura `ANDROID_HOME` o la ruta del SDK mediante `android/local.properties` en tu máquina. Usa el wrapper Gradle del proyecto.
- Android 7.0 o posterior (API 24) en el teléfono o emulador.

## Arrancar el backend y PC

Abre la raíz del repositorio y ejecuta:

```sh
npm ci
npm run db:setup
npm run build
npm start
```

Abre `http://127.0.0.1:3000/login` en el PC. La cuenta demo `gerente@meraki.test` usa la contraseña `MerakiDemo2026!`. También puedes entrar con `vendedor@meraki.test` o `cajero@meraki.test` con la misma contraseña. Si ya tienes SQLite configurada, arranca ambos clientes contra la misma instancia y ruta de base de datos. `db:setup` usa el seed idempotente del proyecto.

### Usar un teléfono físico por Wi‑Fi

1. En el PC, localiza la IPv4 privada de la red Wi‑Fi, por ejemplo `192.168.1.50`. Conecta el teléfono a esa misma red.
2. En el PC, copia `.env.example` a `.env` si aún no existe. Configura `HOST=0.0.0.0` y `MERAKI_DEMO=1` para esta prueba con datos ficticios. Si ya iniciaste el servidor, reinícialo con `npm start`.
3. Si es necesario, permite el puerto TCP 3000 en el cortafuegos de la **red privada**. Comprueba desde el navegador del teléfono que `http://192.168.1.50:3000/login` carga, usando tu IP real. El PC debe permanecer encendido con el servidor activo.

Para un emulador Android estándar en el mismo PC, usa `http://10.0.2.2:3000` como origen de la API y puedes dejar el servidor escuchando en loopback. Si ya existe un backend HTTPS, usa su origen real al compilar y mantén la misma instancia para PC y Android.

## Compilar e instalar el APK

En una segunda terminal, desde la raíz, ejecuta uno de estos comandos con el origen que corresponda:

```sh
# Emulador Android
npm run android:apk -- http://10.0.2.2:3000

# Teléfono físico. Sustituye la IP por la de tu PC.
npm run android:apk -- http://192.168.1.50:3000
```

El origen es la URL base con puerto si aplica, sin `/api` ni otra ruta. El script compila en `dist/mobile`, sincroniza Capacitor y ejecuta `assembleDebug`. La compilación destinada al escritorio se mantiene en `dist/client`. El APK queda en `android/app/build/outputs/apk/debug/app-debug.apk`.

Instala en un emulador o dispositivo conectado con depuración USB:

```sh
adb devices
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

En Android Studio, ejecuta antes `npm run android:sync -- <origen>`, abre la carpeta `android/`, selecciona un dispositivo y pulsa **Run**. Para crear el APK manualmente después de sincronizar, ejecuta `./gradlew assembleDebug` (macOS/Linux) o `.\gradlew.bat assembleDebug` (PowerShell) dentro de `android/`. Si cambia la IP del PC, vuelve a compilar e instalar el APK con el origen nuevo.

HTTP solo está habilitado en el APK de depuración para la IPv4 privada indicada al compilar. La variante release exige HTTPS. Usa datos ficticios en la demo local y mantén el puerto fuera de Internet. El origen configurado es público para quien inspeccione el APK. Guarda credenciales del servidor únicamente en el servidor.

## Uso y solución de problemas

- La barra inferior incluye Inicio, Inventario, Ventas, Clientes y Más. Desde Inventario, **Agregar** abre el selector de cantidad. Agregar o elegir un cliente conserva el carrito durante la navegación.
- Si no hay conexión, comprueba el origen con el que se compiló el APK, que el backend esté activo y que ambos dispositivos puedan comunicarse. `10.0.2.2` está reservado para el emulador. Si el APK de un teléfono tiene esa dirección o la IP cambió, recompílalo con la IPv4 privada correcta.
- Si no recibes una respuesta al confirmar una venta, usa **Comprobar confirmación** antes de registrar otra. El backend usa la misma clave de idempotencia para recuperar el resultado. El carrito se conserva en memoria y la aplicación guarda solo la clave de recuperación por usuario.
- **PDF** abre el selector de archivos de Android para guardar el mismo comprobante del servidor. **Compartir** usa el selector nativo. El comprobante muestra la leyenda de demostración y los pagos son simulados.
- Si Gradle no encuentra el SDK, instala la plataforma y las herramientas indicadas y revisa la ubicación de `ANDROID_HOME`. El primer build necesita descargar Gradle y dependencias.
- Si la instalación indica una firma incompatible, usa la misma clave de depuración con la que se instaló la copia anterior o instala el APK en otro emulador/dispositivo.

## Alcance y decisiones

- Las 13 referencias móviles se inspeccionaron y se conservaron localmente en `referencias/movil/`. Se reutiliza la identidad visual y el flujo comercial del proyecto.
- Se añadió búsqueda autenticada de clientes por nombre en `GET /api/customers?name=...`, con un máximo de 16 resultados y sin correo ni dirección en la lista. La búsqueda exacta por cédula y los permisos previos siguen vigentes.
- El acceso a historial general, mercadería y reportes sigue siendo de gerencia. Facturación muestra comprobantes recientes dentro del alcance del usuario autenticado. No se añadieron edición de clientes, RUC, configuración general, notificaciones de ventas, recuperación por correo ni envío SMTP.
- SQLite sigue alojada en la máquina que sirve Express. El almacenamiento administrado en la nube (RNF-12) queda pendiente. Las operaciones hechas sin conexión no se confirman ni escriben localmente.
- Se reutilizan la sesión del servidor, los endpoints de ventas y la protección existente contra reintentos. Android usa una conexión nativa limitada al origen de API configurado, con cookies guardadas en el dispositivo por el sistema. El navegador de PC conserva su flujo de sesión y sus validaciones de origen.

## Pruebas de integración

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` y `npm test` | Tipos correctos. 25 pruebas aprobadas de dominio, API y adaptador Android. |
| `npm run test:e2e` | Compilación de PC, 13 pruebas aprobadas y dos repeticiones móviles omitidas de la recepción que pasó en escritorio. |
| `npm run test:mobile` | Tres pruebas aprobadas. Ejecuta el frontend compilado para Android en Chromium con el puente nativo emulado y el frontend de PC en otro contexto. Ambos acceden mediante HTTP a una sola instancia Express y una SQLite temporal. |
| `npm run android:apk -- http://10.0.2.2:3000` | APK debug compilado con JDK 21 y Gradle 8.11.1. Se verificaron la firma del APK, el frontend incluido y el origen de API configurado. Gradle rechazó preparar una variante release con un origen HTTP. |

La suite móvil verifica un alta de cliente visible desde PC, una venta móvil que cambia el stock de 25 a 22 y una venta en PC que lo cambia a 21, visible en Android. También verifica permisos, límite de cantidad, recuperación de una respuesta perdida sin duplicar la venta, recepción que resuelve una alerta y generación PDF. Los escenarios de desbordamiento del selector se probaron en Chromium a 320, 360, 390 y 430 CSS px.

Se instaló mediante ADB una compilación con el origen de pruebas en un emulador Android 15 y el sistema abrió su actividad. El emulador sin aceleración no respondió en el WebView durante la prueba interactiva. El flujo bidireccional, el selector, Atrás y las llamadas a descarga y compartir se comprobaron con la suite que emula el puente; queda pendiente repetirlos con un emulador acelerado o un teléfono.

Para repetir la prueba con un dispositivo, compila Android con el origen de la API de una instancia de pruebas. Abre la web de esa instancia en PC y registra una venta en cada cliente, comprobando el stock y los comprobantes desde el otro. Comprueba **Descargar PDF**, **Compartir factura** y que **Atrás** cierra el selector de cantidad antes de abandonar Inventario.
