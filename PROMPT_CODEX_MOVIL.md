# MERAKI Comercial — Implementación móvil Android (APK)

## Instrucción principal para Codex

Actúa como desarrollador full-stack y Android especializado en usabilidad. Trabaja sobre el repositorio existente de MERAKI Comercial: **la versión de PC ya funciona y debe conservarse**. Implementa la versión móvil instalable en Android siguiendo los maquetados adjuntos. No generes solamente un plan: inspecciona, modifica, ejecuta y prueba el código dentro de los límites del entorno disponible.

El resultado debe ser una aplicación Android que use la misma API, los mismos usuarios, las mismas reglas de negocio y la misma base de datos que la versión de PC. La entrega es universitaria; no se necesita publicar en Google Play ni contratar hosting.

## 1. Inspección inicial obligatoria

- Lee AGENTS.md, README, manifiestos, configuración, rutas, componentes, servicios, migraciones y pruebas existentes. Las instrucciones de este documento complementan AGENTS.md; el alcance nuevo es Android, sin invalidar requisitos anteriores.
- Identifica el stack real, la ubicación del frontend y backend, los endpoints, el sistema de autenticación, la base de datos, el proceso de build y las funcionalidades ya operativas. No supongas que las tecnologías propuestas originalmente son las implementadas.
- Inspecciona las 13 imágenes de `referencias/movil/` a resolución completa. Si solo está el ZIP, extráelo allí (sin sobrescribir código). Si no puedes visualizar las imágenes, informa la limitación; no afirmes haber comprobado fidelidad visual.
- Revisa `git status`; conserva cambios ajenos. Trabaja preferentemente en una rama `feature/mobile-android`, sin modificar main ni hacer push/merge sin autorización.
- Ejecuta las comprobaciones existentes antes de modificar el código; registra errores preexistentes. Adapta la solución a la estructura real sin reorganizar innecesariamente el proyecto.
- Usa como referencia los requisitos originales y los permisos vigentes del sistema. Identifica discrepancias entre PDF, código y mockups; no amplíes permisos ni cambies reglas comerciales silenciosamente.

## 2. Arquitectura

Mantener un solo repositorio y un solo backend/base de datos. Priorizar reutilización de la aplicación web existente mediante Capacitor si el stack es compatible.

Arquitectura lógica:
- PC: frontend web actual.
- Android: frontend empaquetado localmente en el APK mediante Capacitor, con interfaz móvil específica.
- Ambos: cliente API y lógica compartidos en la medida posible.
- Backend: existente, autoridad sobre autenticación, autorización, ventas, stock, clientes, comprobantes y reportes.
- Persistencia: la base de datos actual, única para los dos clientes.

No crear un segundo backend, base de datos comercial, esquema paralelo ni copias sincronizadas artificialmente. No incluir SQLite comercial, credenciales de servidor ni secretos en el APK. Si la versión web actual usa almacenamiento exclusivo del navegador, archivos locales o mocks, identificarlo y centralizar los datos necesarios en el backend con una migración no destructiva, manteniendo la compatibilidad con PC.

Si el frontend actual es React/Vite u otra SPA compatible, añadir Capacitor y una carpeta `android/` junto al frontend. Reutilizar rutas, servicios, tipos, validaciones y componentes; crear variantes de presentación móvil únicamente donde hagan falta. Si la estructura obliga a un frontend móvil independiente, justificarlo y ubicarlo en el mismo repo (por ejemplo `apps/mobile/`), sin duplicar backend ni reglas. Si existe SSR, adaptar la capa de cliente a un build estático local o una solución compatible; no convertir la app en un enlace al sitio web.

Estructura orientativa, NO mover las carpetas actuales para ajustarla:
```
meraki-comercial/
  AGENTS.md
  PROMPT_CODEX_MOVIL.md
  referencias/movil/          # 13 imágenes
  [frontend existente]/
    [componentes/pantallas móviles]
    capacitor.config.*
    android/                 # proyecto Gradle
  [backend existente]/
  [persistencia existente]/
```

## 3. Referencia visual obligatoria

La nueva referencia contiene 13 PNG de 1080 × 1920. Mantener la estética, la jerarquía, las etiquetas y el flujo; no copiar el marco del teléfono ni la barra de estado dibujada. Los nombres, números, fechas, precios y personas de ejemplo son ilustrativos, nunca valores hardcodeados para la operación.

| Archivo | Implementación esperada |
|---|---|
| 01_Inicio_de_sesion.png | Bienvenida, correo, contraseña con visibilidad, recordar sesión, acceso y recuperación si está soportada. |
| 02_Menu_principal.png | Encabezado, bienvenida, cuatro indicadores dinámicos, accesos rápidos y alerta de inventario. |
| 03_Inventario_de_productos.png | Búsqueda por nombre/código, categorías, tarjetas con precio, stock, detalle y agregar; acceso a mercadería autorizado. |
| 03b_Inventario_Seleccionar_Cantidad.png | Panel inferior modal con producto, cantidad +/- limitada por stock, subtotal, cancelar y confirmar incorporación al carrito. |
| 04_Registro_de_mercaderia.png | Código, precio, nombre, categoría, cantidad recibida, stock mínimo, imagen, stock previsto, cancelar y guardar. |
| 05_Notificaciones.png | Filtros y lectura, estados agotado/stock bajo y venta si existe; acciones ver producto/reposición según rol. |
| 06_Registro_de_ventas.png | Buscar producto, ajustar cantidad, agregar, cliente seleccionado/cambiar, resumen, IVA, total, efectivo/tarjeta/transferencia y confirmar. |
| 07_Gestion_de_clientes.png | Búsqueda por cédula/nombre, alta, tarjetas de clientes, edición e historial sujetos a permisos y soporte del backend. |
| 07b_Registrar_nuevo_cliente.png | Cédula o RUC, nombres y apellidos, teléfono, correo, dirección, cancelar y guardar. |
| 08_Facturacion.png | Comprobante demo con datos, identificación, líneas, subtotal, IVA y total; PDF y compartir. |
| 09_Historial_de_ventas.png | Búsqueda, rango de fechas, tarjetas con importe/estado, detalle, PDF y paginación. |
| 10_Reportes.png | Día/semana/mes, indicadores, gráficos, más vendidos/categorías, exportar reporte PDF. |
| 11_Menu_Mas_Opciones.png | Panel inferior con notificaciones, mercadería, facturación, historial, reportes y configuración según rol y soporte existente. |

Paleta de referencia original: #8E4EC6, #D98CE8, #5B2C83, #3CC6B5, #E5484D, #F5F3F8. Reutiliza tokens actuales cuando reproduzcan el mockup; conserva contraste y legibilidad.

Navegación móvil inferior: Inicio, Inventario, Ventas, Clientes, Más. Encabezado compacto con marca, notificaciones y perfil. El menú Más y el selector de cantidad son bottom sheets. No trasladar la barra lateral de escritorio a la APK. Mantener el estado del carrito entre pantallas, navegación atrás y cambio de cliente; pedir confirmación al abandonar una operación si se perderían datos.

Implementar layout táctil vertical, zonas seguras, scroll correcto, controles de tamaño cómodo (objetivo 48 dp), teclado sin cubrir campos o acciones, estados de carga/error/vacío/sin conexión, foco accesible y textos legibles. Verificar anchuras 320, 360, 390 y 430 CSS px, Android con teclado y diferentes densidades. Respetar el botón Atrás de Android: cerrar modal primero, luego volver a la ruta anterior; no cerrar el proceso inesperadamente. No crear una app con capturas estáticas ni rediseñar arbitrariamente.

## 4. Integración de datos y seguridad

- Reutilizar los endpoints existentes para sesiones, inventario, clientes, ventas, facturas, reportes y alertas. Añadir endpoints solo si se necesitan y sin romper los contratos de escritorio.
- Resolver correctamente la autenticación desde el origen de Capacitor. Si se usan cookies, revisar CORS, credenciales, SameSite, Secure y CSRF según el mecanismo real; si se usan tokens, protegerlos mediante almacenamiento adecuado, sin incluir secretos ni registrar tokens. No desactivar autenticación o controles de acceso para hacer funcionar Android.
- Conservar permisos de gerente, vendedor y cajero aplicados en backend. La línea base PDF permite mercadería/modificación de stock, historial general y reportes al gerente; todos pueden consultar inventario, registrar ventas/clientes y generar facturas. Si el código contiene decisiones posteriores documentadas, respetarlas y explicar diferencias. No exponer historial de clientes a roles que no tengan permiso.
- Validar cantidades y precios en servidor. Confirmar venta, descontar stock y persistir detalles en una transacción atómica. Usar la protección existente o introducir idempotencia compatible para evitar duplicados por reintentos y doble toque. Ante dos ventas simultáneas de la última unidad, solo una puede prosperar.
- Mantener los precios históricos, impuestos y numeración de facturas. IVA según configuración existente (15 % en la especificación original), USD y zona horaria comercial de Ecuador. No duplicar cálculos divergentes en móvil. Pagos y autorización tributaria simulados, comprobantes sin validez tributaria.
- No ejecutar seeds destructivos ni borrar/migrar datos existentes sin respaldo y autorización. Las pruebas deben usar una base de pruebas separada.
- Después de una operación, invalidar/refrescar consultas pertinentes. Refrescar al recuperar foco y ofrecer actualización manual si no hay tiempo real. No prometer push o sincronización instantánea si el backend no lo soporta.
- No confirmar ventas offline ni simular éxito. Mostrar error de conexión y permitir reintento seguro; conservar carrito cuando sea razonable.

## 5. Conexión entre teléfono y backend

La app debe incluir el frontend compilado dentro del APK; el servidor solo provee la API y recursos. No usar `server.url` de Capacitor como solución de distribución: es una opción de live reload/desarrollo.

- Centraliza una URL base configurable según el build/entorno, reutilizando la configuración real. Si actualmente se usa proxy Vite o `/api`, resolver el destino absoluto en Android; no dejar URLs `localhost` en el APK físico, puesto que apuntan al propio dispositivo.
- Si la API ya está desplegada, usar el endpoint HTTPS real. No cambiar la BD de producción ni exponer claves administrativas.
- Si el backend es local, documentar cómo escuchar en la interfaz LAN (por ejemplo 0.0.0.0 en desarrollo), puerto real, IP privada del PC y conexión a la misma Wi-Fi. Ejemplo ilustrativo `http://192.168.1.50:3000` (reemplazar por la URL real).
- En emulador Android estándar, `10.0.2.2` permite acceder al host; no usar esa dirección para un teléfono físico.
- Configurar CORS para los orígenes requeridos, no abrir indiscriminadamente orígenes con credenciales. Revisar permisos de Internet, configuración de seguridad y acceso a recursos/imágenes/PDF relativos.
- Usar HTTPS en builds distribuidos/producción. Si una demo local necesita HTTP, limitar la excepción a una variante debug/desarrollo y destino de demo; nunca desactivar globalmente TLS o verificación de certificados para release. Solo datos ficticios en red de demo. No exponer la API a Internet sin protección.
- Documentar que si el PC sirve el backend, debe permanecer encendido y accesible. Si se necesita acceso desde cualquier red, evaluar más adelante un backend HTTPS centralizado; no crear hosting de pago.

## 6. Generación del APK

- Verificar compatibilidad de Node, JDK, SDK Android, Gradle y las versiones reales de Capacitor; usar versiones compatibles y fijadas en lockfile. No actualizar dependencias mayores sin necesidad.
- Integrar `@capacitor/core`, `@capacitor/cli` y `@capacitor/android` si no existen, con versiones compatibles. Configurar appName `MERAKI Comercial`, appId estable (propuesta `ec.edu.espe.meraki.comercial`, conservar existente si lo hay), `webDir` real y proyecto Android.
- Crear icono y splash coherentes con los recursos autorizados del repo; no inventar un logotipo oficial si no existe.
- Crear scripts reproducibles para compilar frontend, sincronizar Android y generar APK debug. Ejemplo orientativo: `npm run build`, `npx cap sync android`, y desde android `./gradlew assembleDebug` (Windows: `gradlew.bat assembleDebug`). Agregar la plataforma solo si no existe. Adaptar comandos a la estructura real y documentarlos.
- Implementar descarga/compartir PDF en Android utilizando APIs de Capacitor compatibles (Filesystem/Share u otras justificadas), nombre correcto y MIME application/pdf. Reutilizar el PDF del backend; no crear facturas distintas por cliente. Gestionar errores y usar permisos mínimos, sin acceso general a archivos si no es necesario.
- Incluir APK instalable de demostración si el entorno dispone de SDK/JDK/Gradle y permite compilar. Verificar que el APK existe y reportar su ruta exacta (habitualmente `android/app/build/outputs/apk/debug/app-debug.apk`, ajustada al repo). No afirmar que se compiló o probó si no ocurrió.
- Si faltan herramientas, deja el proyecto Android y scripts listos, y proporciona comandos exactos para compilar en Android Studio o terminal. Opcionalmente preparar CI de GitHub Actions para compilar y publicar el APK como artifact, si no implica configuración de secretos innecesaria. No publicar ni hacer push sin autorización.
- El APK debug es suficiente para la entrega. No requiere Google Play. No subir claves de firma, secretos, bases de datos ni archivos `.env` al repo. Si se solicita release posteriormente, documentar la firma.

## 7. Criterios de aceptación

Ejecutar pruebas existentes y añadir las necesarias; reportar resultados reales, no inventados.

1. La versión de PC sigue compilando y sus flujos existentes funcionan.
2. Android abre el login, autentica con una cuenta de prueba existente y respeta el rol; no utiliza usuarios ficticios exclusivos del APK.
3. Las 13 referencias tienen pantalla/estado correspondiente; las acciones no soportadas quedan explícitamente documentadas, sin éxito simulado.
4. Inventario móvil consulta los mismos productos/stock que PC; selector impide cantidad no válida.
5. Desde móvil se registra un cliente y se consulta desde PC.
6. Stock inicial 25 (dato controlado de prueba): venta móvil de 3 deja 22; al refrescar PC se observa 22, junto con la venta y factura. Repetir en sentido inverso.
7. Dos solicitudes concurrentes por la última unidad no generan stock negativo. Confirmación doble no duplica la venta.
8. Vendedor/cajero no pueden modificar inventario manualmente ni acceder a operaciones restringidas mediante solicitudes directas.
9. El PDF de la venta puede abrirse y compartirse en Android; mismo número e importes en PC.
10. Alertas y reportes se actualizan a partir de datos persistentes compartidos.
11. Al perder la red se informa el problema sin falsos éxitos ni pérdida indebida del carrito; reintentar no duplica transacciones.
12. Verificar scroll, bottom sheets, botón Atrás, teclado, zonas seguras y navegación inferior en Android real/emulador cuando esté disponible.
13. APK instalable, sin dependencia del servidor Vite para mostrar UI; la API sigue siendo necesaria para operar.

## 8. Entregables

- Código móvil integrado en el repo actual y cambios mínimos necesarios al backend compartido.
- Proyecto Android con configuración de Capacitor y scripts de build.
- `README_MOVIL.md` o sección equivalente: requisitos, instalación de dependencias, arranque de backend, configuración URL, compilación, instalación APK por Android Studio/ADB, acceso desde red local y solución de problemas.
- APK debug si se pudo compilar y ruta comprobada.
- Informe breve: archivos modificados, decisiones/ambigüedades, endpoints reutilizados o modificados, pruebas ejecutadas con resultado, limitaciones pendientes, instrucciones para reproducir. Documentar RNF-12 pendiente si el backend sigue local.
- No iniciar un proyecto desde cero ni entregar solo un plan. Implementa incrementalmente y preserva el código de escritorio. Si un bloqueo impide una prueba o build, completa lo posible y explica exactamente cómo reproducir lo pendiente.

## Referencias de implementación

- Capacitor, instalación: https://capacitorjs.com/docs/getting-started
- Capacitor, Android: https://capacitorjs.com/docs/android
- Android, red del emulador: https://developer.android.com/studio/run/emulator-networking-address
- Android, seguridad de red: https://developer.android.com/privacy-and-security/security-config

Comienza ahora inspeccionando el repositorio y los mockups, y procede a implementar la aplicación Android.
