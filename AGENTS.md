# MERAKI Comercial — Contexto, especificación operativa y prompt para Codex

**Versión:** 0.1 · implementación preliminar universitaria\
**Idioma de la interfaz:** español (Ecuador)\
**Estrategia:** Mobile First, aplicación web responsive, funcional y ejecutable localmente.\
**Estado:** instrucciones de desarrollo; no constituye una aplicación ya implementada ni una nueva aprobación formal de requisitos.

## 0. Instrucción principal para el agente

Actúa como desarrollador full-stack senior, con experiencia en UX/UI, aplicaciones comerciales y pruebas de software. Implementa MERAKI Comercial en este repositorio. No te limites a producir un análisis, una propuesta, un wireframe, pantallas estáticas o un tutorial: escribe el código necesario, crea la base de datos, ejecuta las pruebas disponibles y deja una aplicación funcional y reproducible.

El objetivo es una primera entrega universitaria de Ingeniería de Usabilidad. Prioriza la experiencia móvil, la fidelidad a las referencias visuales existentes, los flujos comerciales completos y la facilidad de ejecutar y modificar el proyecto. No es un sistema de producción ni un comercio electrónico público.

Lee este archivo completo y examina las referencias visuales antes de escribir las interfaces. Si el repositorio está vacío, inicialízalo. Si contiene código, inspecciónalo y conserva el trabajo existente cuando sea compatible; no lo sobrescribas indiscriminadamente. Registra supuestos y discrepancias en `docs/DECISIONES.md`. Las decisiones reversibles descritas aquí permiten avanzar sin pedir confirmaciones innecesarias. No inventes requisitos aprobados, datos reales, integraciones ni resultados de pruebas.

## 1. Fuentes, precedencia y preparación del repositorio

Fuentes originales del proyecto:

- `MERAKI_Comercial_Especificacion_de_Requisitos.pdf`: 26 RF, 16 RNF, seis reglas de negocio y ocho tareas CTT de referencia. Versión 1.0, pendiente de validación formal por el equipo/docente. No se dispone de los diagramas CTT y HTA originales.
- `MERAKI Movil.zip`: 10 imágenes PNG; el menú principal contiene tres variantes por rol.
- `MERAKI - Web PC.zip`: 10 imágenes PNG.
- Decisiones del usuario: aplicación funcional universitaria, libertad tecnológica, mobile first, conservar maquetados existentes como primera versión, permitir mejoras posteriores, simulación fiscal realista, sin hosting de pago definido.

Precedencia propuesta para trabajar: decisiones explícitas del usuario > PDF para alcance, permisos y reglas > maquetados para experiencia visual y organización de tareas > decisiones técnicas de este archivo. En conflicto entre un permiso mostrado en un maquetado y la matriz del PDF, aplica la matriz del PDF. Si el usuario cambia explícitamente un requisito, registra la modificación. El PDF y las imágenes complementan este archivo: el presente Markdown contiene la línea base funcional necesaria para avanzar.

Estructura sugerida de insumos antes de iniciar:

```text
meraki-comercial/
├── AGENTS.md                      # este archivo, en la raíz
└── referencias/
    ├── MERAKI_Comercial_Especificacion_de_Requisitos.pdf
    ├── movil/                     # extraer MERAKI Movil.zip aquí
    └── pc/                        # extraer MERAKI - Web PC.zip aquí
```

Si los ZIP se encuentran todavía comprimidos, inspecciónalos y extrae únicamente los archivos esperados de forma segura en esas carpetas (sin sobrescribir contenido ajeno). Si los nombres contienen espacios, acentos o variantes de codificación, localiza por nombre aproximado y módulo; conserva los originales. No uses los PNG como fondos de página, no copies el marco de teléfono, navegador, barra de estado, marca de agua de Balsamiq ni sus datos de ejemplo como contenido estático. Reconstruye las interfaces con HTML/CSS y componentes funcionales. Si faltan referencias, registra cuáles y usa la descripción de este archivo; no afirmes haberlas inspeccionado.

### 1.1 Correspondencia de referencias visuales

| Módulo | PNG móvil (nombre aproximado) | PNG PC (nombre aproximado) |
|---|---|---|
| M01 Acceso | Inicio de sesión .png | Inicio de sesión.png |
| M02 Menú | Menú principal.png | Menú principal.png |
| M03 Inventario | Inventario de productos.png | nventario de productos.png (sic) |
| M04 Mercadería | Registro de mercadería.png | Registro de mercadería.png |
| M05 Alertas | Notificaciones.png | Notificaciones.png |
| M06 Ventas | Registro de venta.png | nueva venta.png |
| M07 Clientes | Gestión Clientes.png | clientes.png |
| M08 Factura | Factura.png | factura.png |
| M09 Historial | 09 - Historial de ventas.png | Historial de ventas.png |
| M10 Reportes | Reportes.png | 10 - Reportes del gerente.png |

## 2. Problema, alcance y actores

MERAKI Comercial es un sistema interno de una empresa dedicada a bisutería y maquillaje. Sustituye el manejo manual de inventario, ventas y facturación por información centralizada y actualizada. Permite consultar productos, ingresar mercadería, controlar existencias, registrar ventas y clientes, generar facturas PDF y consultar historial/reportes.

Actores: gerente (supervisión y administración), vendedor y cajero (consulta y registro de operaciones comerciales). Los compradores no son usuarios del sistema. No crear registro público, tienda en línea, marketplace, integración bancaria, autorización fiscal real, ERP contable, gestión de proveedores ni módulos fuera del alcance.

La autenticación, persistencia, búsquedas, filtros, operaciones de inventario, ventas, cálculo de importes, generación PDF, notificaciones, historial y reportes serán reales. Solo se simulan los pagos externos y la autorización fiscal. No solicitar números de tarjeta, CVV, contraseñas bancarias ni usar datos personales reales. No enviar correos o mensajes sin acción explícita del usuario y configuración real.

## 3. Requisitos funcionales de referencia (PDF)

| ID | Requisito | Módulo |
|---|---|---|
| RF-01 | Inicio y cierre de sesión | M01 |
| RF-02 | Validar credenciales | M01 |
| RF-03 | Gestionar permisos por rol: gerente, vendedor, cajero | Transversal |
| RF-04 | Menú principal según rol | M02 |
| RF-05 | Consultar inventario de productos | M03 |
| RF-06 | Buscar por nombre o código | M03 |
| RF-07 | Filtrar por precio, categoría, subcategoría y stock bajo | M03 |
| RF-08 | Mostrar fotografía, código, nombre, precio y stock | M03 |
| RF-09 | Registrar nuevos productos | M04 |
| RF-10 | Modificar información de productos | M04 |
| RF-11 | Actualizar cantidades de mercadería | M04 |
| RF-12 | Generar alertas de stock bajo | M05 |
| RF-13 | Registrar ventas | M06 |
| RF-14 | Agregar productos al carrito | M06 |
| RF-15 | Modificar cantidades y retirar productos del carrito | M06 |
| RF-16 | Validar stock antes de confirmar venta | M06 |
| RF-17 | Calcular subtotal, IVA del 15 % y total | M06, M08 |
| RF-18 | Buscar clientes registrados | M07 |
| RF-19 | Registrar clientes nuevos | M07 |
| RF-20 | Confirmar venta | M06, M08 |
| RF-21 | Descontar automáticamente el inventario vendido | M06, M04 |
| RF-22 | Generar facturas PDF | M08 |
| RF-23 | Permitir descargar y enviar facturas | M08 |
| RF-24 | Consultar historial de ventas | M09 |
| RF-25 | Generar reportes diarios de ventas | M10 |
| RF-26 | Mostrar notificaciones del sistema | M05 |

### 3.1 Tareas CTT de referencia (asociación propuesta en el PDF)

| ID | Tarea | RF |
|---|---|---|
| T1 | Iniciar sesión | 01–04 |
| T2 | Consultar productos y stock | 05–08 |
| T3 | Registrar mercadería nueva | 09–11 |
| T4 | Consultar alertas de stock bajo | 12,26 |
| T5 | Registrar una venta | 13–17,20,21 |
| T6 | Buscar o registrar un cliente | 18,19 |
| T7 | Emitir y enviar factura | 22,23 |
| T8 | Consultar reportes de ventas | 24,25 |

### 3.2 Requisitos no funcionales y tratamiento preliminar

| ID | Requisito del PDF | Implementación o criterio propuesto |
|---|---|---|
| RNF-01 | Interfaz intuitiva y fácil | Flujos del maquetado, etiquetas claras y estados comprensibles |
| RNF-02 | Diseño responsive | CSS mobile first, layouts adaptables |
| RNF-03 | PC y móvil | Probar anchos móviles y escritorio |
| RNF-04 | Identidad visual MERAKI | Tokens de marca y referencias PNG |
| RNF-05 | Botones visibles e identificables | Acciones primarias claras, iconos con texto cuando proceda |
| RNF-06 | Navegación sencilla, pocos pasos | Menú por rol, flujo de venta de tres pasos |
| RNF-07 | Protección por autenticación | Sesiones seguras, hash de contraseñas y rutas protegidas |
| RNF-08 | Acceso restringido por rol | Autorización en servidor, no solo ocultar botones |
| RNF-09 | Inventario actualizado | Consultas después de mutaciones y al recuperar foco; validación final en servidor |
| RNF-10 | Integridad de datos | Restricciones SQL, transacciones y dinero exacto |
| RNF-11 | Respuestas reducidas | Consultas eficientes, índices, medición local; no afirmar SLA |
| RNF-12 | Almacenamiento en la nube | Pendiente para entrega final: SQLite local para preliminar; documentar limitación |
| RNF-13 | Alertas y mensajes claros | Mensajes en español, accionables, sin errores técnicos crudos |
| RNF-14 | Retroalimentación visual | Carga, éxito real, error, vacío, deshabilitado y reintento |
| RNF-15 | Tipografía legible y contraste adecuado | Referencia WCAG 2.2 AA; contraste, foco, semántica y teclado |
| RNF-16 | Prevención de errores en ventas | Stock validado, cantidades correctas, revisión e idempotencia |

No hay métricas numéricas aprobadas en el PDF. Los tamaños, tiempos y pautas de accesibilidad de este documento son criterios de trabajo, no resultados medidos ni certificaciones.

### 3.3 Reglas de negocio del PDF

- RN-01: uso interno, solo personal autorizado.
- RN-02: solo gerente registra mercadería y modifica inventario manualmente.
- RN-03: verificar existencias antes de confirmar y descontar stock automáticamente.
- RN-04: IVA 15 % según la especificación; aplicabilidad tributaria y autorización fiscal real requieren validación independiente.
- RN-05: alertas de stock bajo; umbral original no definido, aquí se propone mínimo por producto.
- RN-06: Internet requerido para operación normal de la solución en nube. La preliminar local requiere conexión al servidor local, no a Internet; registrar diferencia, no declarar RNF-12/RN-06 plenamente satisfechos.

## 4. Roles y permisos

| Acción | Gerente | Vendedor | Cajero |
|---|:---:|:---:|:---:|
| Iniciar y cerrar sesión | Sí | Sí | Sí |
| Consultar/buscar inventario | Sí | Sí | Sí |
| Registrar y editar productos/mercadería | Sí | No | No |
| Modificar manualmente existencias | Sí | No | No |
| Consultar alertas de stock bajo | Sí | Sí | Sí |
| Registrar ventas | Sí | Sí | Sí |
| Buscar y registrar clientes | Sí | Sí | Sí |
| Generar y descargar factura de venta autorizada | Sí | Sí | Sí |
| Consultar historial global | Sí | No | No |
| Consultar reportes globales | Sí | No | No |

Un vendedor/cajero sí puede provocar el descuento automático como consecuencia de su venta. No tiene permiso de ajuste manual. El servidor debe derivar usuario/rol de la sesión, ignorar roles enviados por el cliente y comprobar autorización en todas las operaciones. Acceso sin sesión: 401; autenticado sin permiso: 403. Las rutas, consultas y descargas se protegen también en backend; no basta ocultar enlaces.

El maquetado muestra mercadería con perfil vendedor, historial con perfil cajero y accesos globales en menús de roles no autorizados. Conserva la estructura visual pero corrige estas incoherencias. En dashboard, gerente ve datos globales; vendedor/cajero pueden ver inventario y alertas y, como propuesta, métricas agregadas de sus propias operaciones (sin acceso al historial global). Permitir ver/descargar comprobante de su propia venta recién realizada o por identificador autorizado; no habilitar listado global ni acceso a ventas ajenas. No crear administración pública de usuarios. Tres cuentas demo preaprovisionadas.

## 5. Decisión técnica para la preliminar

Usa un monolito web modular: cliente React + TypeScript + Vite; CSS responsive con tokens y componentes propios; React Router; servidor Node.js + Express + TypeScript; SQLite persistente (por ejemplo, better-sqlite3 con consultas parametrizadas y transacciones); Zod o validación equivalente; Lucide React; Recharts para gráficos; PDFKit o biblioteca PDF equivalente; Vitest y Playwright. Evita dependencias grandes sin justificación. Usa versiones estables mutuamente compatibles, lockfile y runtime Node soportado por dependencias. Comprueba las versiones en el entorno y documenta las realmente instaladas; no inventes compatibilidad.

Esta arquitectura local sustituye provisionalmente la propuesta Supabase/PostgreSQL para simplificar la primera entrega. No requiere claves externas, hosting de pago, Docker ni cuentas de terceros. No usa localStorage como base de datos comercial ni como autoridad de sesión. La separación repositorios/servicios facilitará migrar más adelante, pero no prometas que migrar SQLite a PostgreSQL será automático. Si una dependencia no puede instalarse en el entorno, intenta una alternativa compatible y documenta el cambio; no sustituyas funcionalidad por mocks silenciosos.

### 5.1 Estructura sugerida

```text
meraki-comercial/
├── AGENTS.md
├── README.md
├── package.json
├── package-lock.json
├── .env.example
├── .gitignore
├── referencias/                      # fuentes originales
├── docs/
│   ├── DECISIONES.md
│   ├── TRAZABILIDAD.md
│   └── PRUEBAS.md
├── client/
│   ├── src/
│   │   ├── app/                      # providers, rutas, guardas
│   │   ├── layouts/                  # AppShell, navegación móvil/PC
│   │   ├── components/ui/            # controles reutilizables
│   │   ├── features/                 # auth, dashboard, inventory, alerts,
│   │   │                             # sales, customers, invoices, history, reports
│   │   ├── lib/                      # API, formato, errores
│   │   ├── styles/                   # tokens, globales, responsive
│   │   └── assets/
│   └── public/
├── server/
│   ├── src/
│   │   ├── app.ts                    # app Express testeable
│   │   ├── index.ts                  # arranque
│   │   ├── config/
│   │   ├── db/                       # conexión, migraciones, seed
│   │   ├── middleware/               # sesión, permisos, errores
│   │   ├── modules/                  # rutas, servicios, repositorios por dominio
│   │   └── lib/                      # seguridad, dinero, PDF, fechas
│   └── data/                         # SQLite y archivos subidos, ignorados por Git
├── shared/                           # tipos/validaciones compartidos, sin lógica privilegiada
└── tests/                            # unitarias, integración y e2e
```

Puede ajustarse si el repositorio existente lo requiere. Usa npm workspaces o scripts raíz equivalentes; no fragmentes la ejecución en una docena de comandos. Frontend y API bajo el mismo origen mediante proxy en desarrollo; en modo build, Express puede servir estáticos del frontend. No habilites CORS abierto innecesariamente.

### 5.2 Ejecución esperada

Ofrece scripts raíz reales y documentados:

```bash
npm install
npm run db:setup        # migraciones y seed demo idempotente
npm run dev             # frontend + backend
npm run test            # unitarias/integración
npm run test:e2e        # navegador; documentar instalación de Playwright si hace falta
npm run build
npm start               # servir build + API
```

Añade `npm run typecheck` y `npm run lint` si configuras el linter. Define `.env.example`, puertos, ruta de DB y secretos de sesión; usa defaults seguros para entorno local o genera un secreto local aleatorio. No incluir claves reales, DB, uploads, `.env` ni tokens en Git. El modo demo debe ser explícito y no permitir cuentas de demostración en despliegues públicos por accidente. Explica cómo acceder desde teléfono en la misma LAN (host/IP, firewall, red confiable) sin exponer el servidor a Internet; no habilites escucha pública automáticamente. En red local HTTP, usa únicamente credenciales y datos de prueba; TLS para despliegues no locales.

## 6. Sistema de diseño y estrategia Mobile First

Conserva las interfaces de Balsamiq como base cercana al resultado final. Implementa primero todos los flujos esenciales a 360–430 CSS px y después reproduce las composiciones de PC. Una sola aplicación, un backend, un estado de sesión/carrito y componentes comunes; no dos apps ni dos fuentes de datos. No reducir mecánicamente un diseño de escritorio para móvil.

### 6.1 Identidad visual (PDF, p. 6)

| Token | Valor |
|---|---|
| Violeta principal | `#8E4EC6` |
| Lila | `#D98CE8` |
| Violeta oscuro | `#5B2C83` |
| Verde agua | `#3CC6B5` |
| Rojo | `#E5484D` |
| Fondo | `#F5F3F8` |

Define variables CSS para colores, superficie, texto, bordes, radios, espaciados, estados y tipografía. Usa una sans-serif legible cercana a las referencias, sin depender de una CDN para arrancar. Usa violeta oscuro cuando haga falta para contraste de texto; no asumir que todos los colores de marca tienen contraste suficiente. Verde agua para éxito/disponible, rojo para error/agotado y ámbar auxiliar para stock bajo. No depender solo del color; texto e icono indican estado. Evita rediseños arbitrarios, modo oscuro, animaciones decorativas, gradientes y dashboards genéricos si no aparecen en los maquetados.

### 6.2 Layout y comportamiento responsive

- Móvil: encabezado con marca, usuario, rol y notificaciones; barra inferior por rol con acceso Más si corresponde; formularios verticales; inventario en tarjetas/lista; ventas en tres pasos con resumen/carrito y controles accesibles; reportes apilados. Respeta área segura inferior; no ocultar acciones con teclado, barra fija o scroll.
- PC: barra lateral violeta con logo, navegación y cierre de sesión; cabecera con perfil; inventario/historial en tablas; mercadería con formulario y panel de imagen/resumen; venta catálogo y carrito simultáneos; cliente formulario y resumen; factura vista previa y pago lado a lado; reportes en rejilla. Mantener ancho legible en formularios.
- Puntos de prueba propuestos: 320, 360, 390, 430, 768, 1024, 1440 px. Usa breakpoints por contenido (p. ej. 768/1024), no detección de user-agent. No scroll horizontal de toda la página. No perder carrito, cliente ni filtros al cambiar tamaño de ventana dentro de la misma sesión.
- Controles táctiles preferentemente 44×44 CSS px; texto de formulario legible (aprox. 16 px); foco visible, orden lógico, etiquetas, mensajes asociados, semántica HTML, teclado y lectores de pantalla básicos. Contraste AA como objetivo, sin afirmar certificación. No deshabilitar zoom.
- Componentes comunes: Button, Field/Input/Select, SearchBar, FilterPanel, StatusBadge, ProductCard, ProductTable, Modal/Drawer, Stepper, CartSummary, MetricCard, Toast/InlineAlert, EmptyState, LoadingState, Pagination, Navigation, ConfirmDialog. No crear un framework UI propio innecesario.
- Todas las operaciones asíncronas muestran carga y error recuperable. Confirmar acciones destructivas o descarte de venta con datos; impedir dobles envíos. Si un botón no está implementado en la preliminar, etiquetarlo claramente y documentarlo; no fingir que funciona.

## 7. Módulos y pantallas a implementar

### M01 — Autenticación (RF-01–03; T1)

Ruta `/login`. Móvil: zona superior de bienvenida violeta, tarjeta blanca de formulario, correo, contraseña, visibilidad, recordar sesión, iniciar sesión, recuperación. PC: marca a izquierda y formulario a derecha, como referencia. Mostrar errores claros y permitir Enter. Los iconos sociales del maquetado no tienen destinos confirmados: no inventar enlaces; omitir o marcar como no disponibles. No incluir marcos de dispositivo.

Tres cuentas demo (credenciales ficticias y exclusivas de entorno local). Login con correo y contraseña, hash en DB, sesión de servidor y cookie HttpOnly, SameSite apropiado y Secure cuando se use HTTPS. Rotar ID al autenticar, expirar, cerrar sesión invalidándola en servidor. Recordar sesión: definir duración de demo documentada; no guardar contraseña. Recuperación: si no existe correo configurado, presentar mensaje de demostración sin fingir envío y documentar que la recuperación real queda pendiente. No permitir registro público ni cambio de rol desde UI. Redirigir a menú autorizado.

### M02 — Menú principal (RF-03–04; T1)

Ruta `/`. Saludo, nombre y rol actuales, fecha comercial, tarjetas KPI (ventas, transacciones, stock/alertas según alcance), accesos rápidos y actividad reciente permitida. Datos provenientes de API, no constantes copiadas de PNG. Gerente: totales globales; demás roles: métricas propias permitidas y sin enlaces a historial/reportes globales. Mantén el diseño compacto móvil y la composición de paneles PC. Cierre de sesión accesible.

### M03 — Inventario (RF-05–08; T2)

Ruta `/inventario` y detalle accesible. Búsqueda por nombre/código, filtros combinables de categoría, subcategoría dependiente, rango/selección de precio y disponibilidad, limpiar filtros, contador real de resultados. Ver foto (fallback si no existe), código, nombre, categoría, precio y stock. Tarjetas/lista móvil con estado y acceso al detalle; tabla PC. Botón registrar mercadería solo gerente. Estados calculados: agotado `stock=0`; bajo `0<stock<=minimo`; disponible `stock>minimo`. Filtro de stock bajo permite distinguir agotado, y dejar claro si un filtro agrupa ambos. Stock entero no negativo; categorías de bisutería y maquillaje. Mostrar precio en USD, consistente con precio sin IVA de la simulación.

### M04 — Registro de mercadería (RF-09–11; T3)

Ruta `/inventario/mercaderia`, gerente. Buscar producto existente o elegir nuevo. Formulario: código único, nombre, categoría, subcategoría, precio unitario base, cantidad recibida, mínimo, descripción e imagen. Para existente, precargar y mostrar stock actual y previsto. Guardar registro, cancelar sin mutación, feedback real. Separar edición de metadatos de recepción/ajuste en servicio, aunque compartan UI. Recepción positiva entera; alta permite stock inicial cero; mínimo entero >=0; precio positivo, máximo razonable definido; código y nombre obligatorios; subcategoría coherente. No permitir editar stock arbitrariamente saltándose movimiento. Para ajuste manual opcional autorizado, registrar diferencia, motivo y nunca resultado negativo. Al guardar recalcular en servidor con stock vigente y registrar movimiento. Ejemplo: 4 + 12 = 16; mínimo 5. Subidas de imagen con tamaño/tipo limitado y nombre de archivo generado seguro, sin rutas proporcionadas por cliente. No eliminar productos definitivamente.

### M05 — Notificaciones (RF-12,26; T4)

Ruta `/notificaciones`. Contadores sin leer, bajo y agotado; filtros todas/no leídas/tipo; tarjetas con prioridad, producto, código, fecha, unidades y mínimo. Ver producto, marcar leída, actualizar existencias solo gerente. Alertas persistentes derivadas de transiciones de estado: una activa por producto; resolver cuando cambia de estado o se repone y crear nueva si aplica; marcar leída no resuelve. Lectura por usuario. Evitar duplicados ante consultas o mutaciones que no cambian estado. Inicializar coherentemente con seed. Actualizar contadores tras cambios.

### M06 — Registro de venta (RF-13–17,20,21; T5)

Ruta `/ventas/nueva`, disponible para los tres roles. Flujo de tres pasos visible en stepper: 1 Productos → 2 Cliente → 3 Pago y factura. Móvil muestra búsqueda, categorías, catálogo, selector de cantidad, agregar, ver carrito, resumen y continuar; PC catálogo y carrito simultáneos. Botones reales para incrementar/decrementar, retirar, editar cantidades y cancelar. No permitir agregar agotados ni superar stock conocido. Conservar carrito al regresar y al registrar cliente; no descontar inventario al agregar. Cancelar pide confirmación si existe borrador. No continuar con carrito vacío. Mostrar unidades, subtotal, IVA, total. Guardar estado de borrador en memoria compartida por flujo; si se usa sessionStorage para recuperación al recargar, limitar datos y limpiar al cerrar sesión/confirmar, nunca guardar sesión o datos sensibles. No prometer reserva de stock.

**Confirmación final en servidor:** recalcular importes a partir de datos DB; si cambió precio/IVA respecto a la revisión mostrada, devolver conflicto con información necesaria para revisar y confirmar de nuevo. Revalidar cantidades, cliente y stock. Confirmar pago simulado. Crear venta, detalles, número lógico de factura, descuento y movimientos en una sola transacción; actualizar alertas dentro de la misma transacción. Usar clave de idempotencia única por usuario/operación y verificar coincidencia del contenido. Un reintento idéntico devuelve la venta ya creada; una clave con contenido distinto se rechaza. El cliente genera la clave una vez para esa confirmación y la conserva en reintentos ambiguos; antes de intentar otra venta consultar el resultado. Si la transacción falla, no dejar venta ni stock parcial. No permitir que dos ventas concurrentes consuman la última unidad; usar transacción de escritura y actualización condicional `stock >= cantidad`, verificar filas afectadas. Tras confirmar, bloquear mutaciones del carrito y mostrar resultado de factura recuperable.

### M07 — Clientes (RF-18–19; T6)

Ruta `/ventas/nueva/cliente` o paso equivalente. Buscar por identificación (cédula en maquetado) y seleccionar; alta con cédula, nombre, apellido, teléfono, correo, dirección. Móvil formulario vertical, PC formulario y resumen. Propuesta preliminar: cédula de diez dígitos (cadena, no número), nombres obligatorios, contacto opcional con validación de formato cuando se ingrese. Normalizar espacios y correo; identificación única; si existe, ofrecer seleccionar, no duplicar. No validar como si se hubiera consultado una autoridad. RUC, consumidor final y validación oficial de dígito verificador quedan pendientes salvo decisión explícita. No exigir información adicional ni añadir edición/eliminación general fuera de alcance. Cliente asociado antes de confirmar; conservar carrito y totales al volver.

### M08 — Pago y factura (RF-22–23; T7)

Ruta `/ventas/nueva/factura` (paso final) y vista de factura confirmada protegida. Mostrar vista previa con la marca, cliente, productos, cantidad, precio, importes y total; método efectivo, tarjeta o transferencia. Efectivo: valor recibido >= total, cambio exacto; tarjeta/transferencia: confirmación manual simulada sin pedir datos bancarios. Requiere confirmación de pago. Botón Generar factura confirma la venta una única vez (según transacción M06) y presenta PDF real; después habilitar descargar/compartir y finalizar. Previsualización antes de confirmar no es comprobante emitido. No mostrar éxito antes de recibir confirmación del servidor.

PDF con número único, fecha, emisor ficticio MERAKI Comercial, ciudad de referencia Quito, cliente ficticio, líneas de producto, cantidades, precios, base, IVA, total y método. Formato ilustrativo ecuatoriano `001-001-000000128` (establecimiento-punto-secuencial, valores demo). Generar secuencial en servidor dentro de la transacción, con restricción única. No copiar número de maqueta como número fijo. Usar leyenda prominente **COMPROBANTE DE DEMOSTRACIÓN — SIN VALIDEZ TRIBUTARIA**; estado fiscal `SIMULADO`, sin claves de acceso/autorizaciones reales ni afirmar envío/aceptación SRI. Datos de emisor/cliente deben ser ficticios, nunca copiar correos/números personales de los maquetados.

La tasa 15 % se basa en RF-17 del PDF, no en una verificación normativa actual. Moneda USD, fecha comercial `America/Guayaquil`. Estos parámetros son de simulación; no declarar cumplimiento de normativa vigente. Si se dispone de acceso web para ampliar realismo fiscal, consultar fuentes oficiales SRI, anotar URLs/fecha y distinguirlas de las reglas de demo; no bloquear preliminar por falta de Internet. No cambiar el IVA fijado por el requisito sin autorización.

Descargar PDF válido con `application/pdf` y nombre seguro. Compartir archivo cuando Web Share de archivos esté disponible (acción de usuario); alternativa de descarga y opción de compartir/enviar manualmente, informando limitaciones del navegador. Correo real solo si está configurado y con acción explícita; si no lo está, no mostrar falso éxito de envío, documentar cumplimiento parcial de RF-23. Generar PDF a partir de snapshots persistidos, no precios/nombres actuales; si PDF falla tras venta confirmada, reintentar generación/descarga sin crear otra venta ni volver a descontar stock. Solo el gerente o el responsable autorizado puede acceder a factura por ID.

### M09 — Historial (RF-24; T8)

Ruta `/historial`, gerente. Buscar por factura o cliente, filtros de fecha inicial/final, cliente, estado y método, limpiar filtros, paginación real, detalle de venta y descarga. Móvil tarjetas; PC tabla. Mostrar fecha, número, cliente, responsable, método, total y estado. Los maquetados representan ventas anuladas; se permite seed histórico anulado coherente que no cuente como ingreso ni produzca descuento vigente. No implementar acción de anular, devolver o editar ventas sin definir reglas. No proporcionar descargas de documentos anulados como comprobantes válidos. Fechas en zona comercial, con rango inclusivo de días mediante límites de inicio/fin exclusivos adecuados.

### M10 — Reportes (RF-25; T8)

Ruta `/reportes`, gerente. Periodo hoy (obligatorio), semana/mes/personalizado como extensiones propuestas si se mantienen simples. KPIs: importe total de ventas completadas, número de transacciones, unidades vendidas (suma cantidades), productos con stock bajo; identificar si se excluyen agotados. Gráfico ventas por hora para día, por día para rangos largos; ventas por categoría, productos más vendidos y resumen de existencias actuales, etiquetado como actual y no histórico. Derivar de datos reales, excluir anuladas de ingresos/unidades, respetar periodo y zona horaria. Gráficos legibles con texto alternativo/resumen. Implementar exportación CSV y PDF de reporte si es viable para fidelidad al maquetado; reportar explícitamente si queda pendiente (extensión no aprobada). No usar valores de ejemplo constantes.

## 8. Modelo de datos lógico propuesto

Usa migraciones versionadas, claves foráneas habilitadas (`PRAGMA foreign_keys=ON`), restricciones `CHECK`, `UNIQUE`, índices y timestamps UTC. WAL/busy timeout según soporte del driver para acceso local concurrente; transacciones cortas. Genera IDs de forma consistente. Usa nombres SQL coherentes. Los siguientes campos son el mínimo; ajusta técnicamente sin romper reglas.

| Tabla | Campos / restricciones esenciales |
|---|---|
| users | id, name, email unique normalizado, password_hash, role (manager/seller/cashier o equivalentes), active, created_at |
| sessions | id/token hash, user_id FK, expires_at; almacenar sesiones de servidor, limpiar expiradas |
| categories | id, name unique |
| subcategories | id, category_id FK, name, unique(category_id,name) |
| products | id, code unique, name, subcategory_id FK (categoría derivable), description, image_path, price_cents, stock, min_stock, active, timestamps; cantidades no negativas |
| inventory_movements | id, product_id FK, type (initial, receipt, adjustment, sale), signed_quantity, previous_stock, resulting_stock, user_id FK, sale_id nullable FK, reason, created_at; auditoría |
| customers | id, identification unique (texto), first_name, last_name, phone, email, address, created_at |
| sales | id, customer_id FK, user_id FK, status, subtotal_cents, tax_cents, total_cents, tax_rate_bps, payment_method, received_cents nullable, change_cents nullable, idempotency_key, request_fingerprint, created_at; unique(user_id,idempotency_key) |
| sale_items | id, sale_id FK, product_id FK, product_code_snapshot, product_name_snapshot, category_name_snapshot, quantity, unit_price_cents, line_subtotal_cents; cantidad positiva y producto único por venta |
| invoices | id, sale_id unique FK, number unique, sequence unique para serie demo, issuer_snapshot, customer_snapshot, fiscal_status, created_at; datos suficientes para reconstruir PDF |
| alerts | id, product_id FK, type (low/out), created_at, resolved_at nullable; máximo una alerta activa por producto |
| alert_reads | alert_id FK, user_id FK, read_at; clave primaria compuesta |

Índices sugeridos: código/nombre, subcategoría, fecha de ventas, customer_id, user_id, sale_id, product_id, alertas activas. Los nombres del estado y método en DB pueden ser técnicos, pero UI siempre en español. No almacenar credenciales en texto claro ni duplicar datos derivados salvo snapshots históricos y totales de venta. Usa política de borrado restrictiva para datos históricos; seed idempotente sin eliminar información del usuario. Los reportes se calculan desde ventas/detalles y stock actual.

### 8.1 Dinero, stock e integridad

Precio base sin IVA. Representar importes como centavos enteros; tasa en puntos básicos (1500 = 15 %). Calcular `subtotal = sum(unit_price_cents * quantity)`, `tax = redondeo half-up(subtotal * tax_rate_bps / 10000)`, `total = subtotal + tax`. Redondear IVA una vez por venta para reproducir maquetado; usar aritmética segura con límites o BigInt/decimal exacto, nunca floats binarios para importes finales. API debe validar centavos y cantidades dentro de rangos seguros. Formatear USD en español consistentemente, preferir coma decimal del maquetado; no usar separadores visuales como formato interno.

Ejemplo de aceptación: 2 × $3,50 + 1 × $4,50 = $11,50; IVA $1,73; total $13,23. Con efectivo $20,00, cambio $6,77. El servidor es fuente de verdad. Precios/IVA actuales se contrastan con revisión del cliente, pero no se aceptan importes calculados por el cliente como autoridad. Mantén tasa y datos de cliente/emisor/productos históricos en venta/factura. No aceptar stock negativo, ventas vacías, cantidades fraccionarias ni stock/precio manipulados desde la interfaz.

## 9. Contrato de API orientativo

Prefijo `/api`. Rutas y payloads pueden ajustarse; preservar responsabilidades y permisos. JSON estructurado con errores (`code`, `message`, opcional `fieldErrors`) y estados HTTP correctos. Validar parámetros, queries, cuerpos y tamaño. Consultas SQL parametrizadas. No exponer hashes, tokens, rutas internas ni trazas al cliente.

| Método y ruta | Uso | Permiso |
|---|---|---|
| POST `/auth/login` | correo, contraseña, recordar | público limitado |
| POST `/auth/logout` | invalidar sesión | sesión |
| GET `/auth/me` | identidad y rol | sesión |
| GET `/dashboard` | métricas según alcance | sesión |
| GET `/categories` | categorías/subcategorías | sesión |
| GET `/products` | búsqueda, filtros, paginación | sesión |
| GET `/products/:id` | detalle | sesión |
| POST `/products` | crear producto | gerente |
| PATCH `/products/:id` | editar metadatos | gerente |
| POST `/products/:id/movements` | recepción/ajuste autorizado | gerente |
| POST `/products/:id/image` | imagen validada | gerente |
| GET `/alerts` | alertas y contadores | sesión |
| POST `/alerts/:id/read` | marcar lectura propia | sesión |
| GET `/customers?identification=...` | buscar identificación | sesión |
| POST `/customers` | crear cliente | sesión |
| POST `/sales/confirm` | transacción de venta | sesión |
| GET `/sales/confirmation/:key` | recuperar confirmación ambigua propia | sesión |
| GET `/sales` | historial global filtrado | gerente |
| GET `/sales/:id` | detalle histórico | gerente |
| GET `/invoices/:id` | datos de comprobante | gerente o responsable autorizado |
| GET `/invoices/:id/pdf` | PDF regenerable | gerente o responsable autorizado |
| GET `/reports` | agregados por periodo | gerente |
| GET `/reports/export` | CSV/PDF si se implementa | gerente |

Ordena rutas específicas antes de parámetros dinámicos cuando corresponda. Para `POST /sales/confirm`, incluir customerId, líneas con productId/cantidad y precio esperado, tasa esperada, método, efectivo recibido si aplica, confirmación manual y clave de idempotencia. El servidor recalcula todos los importes y usa identidad de sesión; devuelve venta/invoice ID y totales confirmados. 409 para stock/precio/duplicado/conflicto, 400/422 para entradas inválidas. Evitar exponer listados de clientes innecesarios y datos de otros vendedores. Añade rate limit al login, hash de contraseña con algoritmo seguro (p. ej. scrypt/Argon2/bcrypt), cookies seguras, protección CSRF para mutaciones basadas en cookies (validar origen y/o token según arquitectura), límites de tamaño y cabeceras adecuadas. No implementar SQL por concatenación de entradas. No abrir carpetas de uploads privadas sin control.

## 10. Datos de demostración y fiscalidad

Crea seed idempotente para cuentas demo (`gerente@meraki.test`, `vendedor@meraki.test`, `cajero@meraki.test`), nombres ficticios, contraseñas generadas o documentadas exclusivamente para modo demo; no usar contraseñas del usuario. El README debe indicar credenciales de demostración o cómo obtenerlas y procedimiento de reset explícito (destructivo solo con confirmación/flag documentado). Los correos `.test` no son direcciones reales.

Usa catálogo representativo de los maquetados, valores en USD y fotos propias/autorizadas o ilustraciones SVG locales con fallback. Precios base y stock de ejemplo, no datos de empresa verificados:

| Código | Producto | Categoría | Precio | Stock | Mínimo |
|---|---|---|---:|---:|---:|
| BIS001 | Aretes de corazón | Bisutería | 3.50 | 25 | 5 |
| BIS002 | Collar dorado | Bisutería | 7.50 | 12 | 5 |
| BIS003 | Pulsera de perlas | Bisutería | 5.00 | 4 | 5 |
| MAQ001 | Labial mate | Maquillaje | 4.50 | 18 | 5 |
| MAQ002 | Paleta de sombras | Maquillaje | 8.50 | 8 | 3 |
| MAQ003 | Máscara de pestañas | Maquillaje | 6.50 | 0 | 3 |

Incluye subcategorías coherentes, varios clientes sintéticos y ventas históricas distribuidas en el día/periodos, con detalles, facturas y movimientos consistentes. El stock inicial y los movimientos históricos deben cuadrar con el stock final del seed; no aplicar un descuento de histórico por segunda vez. Incluir al menos un estado bajo y uno agotado. Permite probar venta de stock suficiente/insuficiente, carrito, registro de cliente y reportes desde el arranque. Identificaciones y números de ejemplo son sintéticos para prueba de formato, no identidades validadas ni datos obtenidos de personas reales. No inventar RUC oficial, autorización SRI ni logo oficial externo. No requiere integración con SRI, SMTP ni banco.

## 11. Orden de implementación: ejecutar, no solo planificar

Trabaja incrementalmente en este orden; después de cada bloque ejecuta las comprobaciones disponibles y corrige errores. Prioridad: flujo móvil end-to-end primero; después adaptación PC.

1. **F0 Base:** inspección repo/referencias, inicialización, dependencias, estructura, tokens, SQLite, migraciones/seed, scripts, README mínimo. Prueba arranque y persistencia.
2. **F1 Acceso:** sesiones, tres roles, rutas y navegación móvil, login y menú. Prueba permisos servidor.
3. **F2 Inventario/mercadería:** catálogo, filtros, detalle, alta/edición/recepción, movimientos, alertas. Completar flujos M03–M05.
4. **F3 Ventas/clientes:** carrito, stepper, búsqueda/alta cliente, dinero exacto, API transaccional e idempotencia. Probar stock insuficiente/concurrente y reintentos.
5. **F4 Pago/factura:** métodos simulados, vista previa, generación, descarga/compartir, finalización. Probar PDF y recuperación sin duplicados.
6. **F5 Historial/reportes:** filtros, indicadores, gráficos, exportaciones si viables, dashboard con datos reales. Cerrar los RF prioritarios.
7. **F6 PC:** adaptar composiciones a los 10 PNG de escritorio sin romper móvil; usar mismo estado, componentes y API. Verificar cambio de tamaño.
8. **F7 Validación/entrega:** pruebas funcionales, accesibilidad básica, comparación visual, errores, build, README final, trazabilidad y pendientes.

Si el tiempo/entorno no permite todo, deja una versión arrancable que priorice el flujo vertical login → inventario → carrito → cliente → pago simulado → venta persistida → PDF. Después completar mercadería/alertas/historial/reportes y PC. No entregar diez pantallas bonitas con botones desconectados. No abandonar cambios a mitad de una transacción o migración. Documenta qué fases están terminadas y qué falta; no afirmar que una función funciona sin prueba o inspección. No desplegar ni publicar el proyecto sin autorización.

## 12. Criterios de aceptación y pruebas

Implementar pruebas automatizadas donde sea razonable (unitarias para dinero/estados, integración con DB temporal para seguridad/transacciones, e2e con Playwright). Mantener DB de prueba separada de DB demo. Añadir capturas locales de móvil y PC para revisión visual si el entorno permite navegador; no afirmar comparación pixel-perfect. Las pruebas deben comprobar resultados, no solo que existe un botón.

| ID | Escenario | Resultado esperado |
|---|---|---|
| CP-01 | Login válido de cada rol, incorrecto y logout | sesión y menú correctos; acceso privado denegado tras logout |
| CP-02 | Vendedor/cajero usan URL/API de mercadería, historial o reporte | 403/denegado; sin cambio ni fuga de datos |
| CP-03 | Buscar por código/nombre, combinar filtros y limpiar | resultados reales, foto/código/nombre/precio/stock visibles |
| CP-04 | Gerente recibe 12 unidades, stock 4, mínimo 5 | stock 16, movimiento único, alerta resuelta, lectura independiente |
| CP-05 | Código duplicado, cantidad inválida, categoría incoherente | errores claros; DB intacta |
| CP-06 | Agotado, carrito vacío, cantidad mayor al stock | impedir confirmación; no se modifica stock al agregar |
| CP-07 | Dos confirmaciones simultáneas para última unidad | una prospera, otra conflicto, stock no negativo, sin venta parcial |
| CP-08 | Doble toque/reintento con misma clave | misma venta y factura; descuento único; clave con contenido distinto rechazada |
| CP-09 | Precio cambia entre revisión y confirmación | conflicto y nueva revisión, sin venta automática al nuevo precio |
| CP-10 | Subtotal $11,50 al 15 %, efectivo $20 | IVA $1,73, total $13,23, cambio $6,77 |
| CP-11 | Buscar y registrar cliente, duplicado, retroceder | selección/alta correcta, no duplicar, carrito preservado |
| CP-12 | Generar y descargar factura PDF | PDF válido, datos exactos, numeración única, leyenda demo |
| CP-13 | Fallo PDF tras venta y reintento | venta persiste, PDF recuperable, no repetir stock ni pago |
| CP-14 | Cambiar precio/nombre tras venta | factura histórica no cambia |
| CP-15 | Acceso directo a factura de otro vendedor | denegado salvo gerente, sin fuga de datos |
| CP-16 | Filtrar historial/reportes por fecha y método donde aplique | resultados y agregados coherentes, excluir anuladas de ingresos |
| CP-17 | Reiniciar aplicación | datos comerciales persisten, seed no duplica ni borra |
| CP-18 | Flujo completo a 360/390 y 1440 px, resize | navegación usable, mismo carrito y validaciones, sin overflow global |
| CP-19 | Teclado, foco, labels y errores | controles accesibles, mensajes comprensibles; registrar limitaciones |
| CP-20 | Desconectar servidor durante mutación/reintentar | informar fallo, no éxito falso, recuperar operación sin duplicar |
| CP-21 | Compartir/descargar PDF sin correo configurado | acción disponible según navegador y fallback explícito; sin envío ficticio |

En `docs/TRAZABILIDAD.md`, incluir los RF-01–26 y RNF-01–16 con módulo, evidencia (ruta/archivo/prueba), estado (implementado, parcial, pendiente, no verificado) y notas. Tareas T1–T8 asociadas. En `docs/PRUEBAS.md`, registrar comandos realmente ejecutados, entorno y resultados observados; diferenciar pruebas escritas/no ejecutadas. No inventar resultados de usuarios, SUS, conformidad AA ni rendimiento. Métricas propuestas para evaluación posterior: tasa de finalización, tiempo de tarea, errores, interacciones, ayuda solicitada y SUS.

## 13. Decisiones provisionales y pendientes explícitos

| Decisión | Tratamiento preliminar |
|---|---|
| Repositorio inicial | Asumir proyecto nuevo, inspeccionar antes de crear |
| PDF vs PNG | PDF rige permisos; PNG rige diseño. Registrar contradicciones |
| Arquitectura | React/Express/SQLite local para rapidez; migración a nube posterior |
| RNF-12 / RN-06 | Nube y acceso remoto final no implementados en preliminar |
| Identidad visual | Mantener maquetados, cambios mínimos para accesibilidad/funcionalidad |
| Stock bajo | Mínimo por producto, comparación inclusiva; 0 agotado |
| Fiscalidad | USD, IVA 15 % del PDF, fecha Ecuador; autorización simulada, no validación legal |
| Campos cliente | Cédula de 10 dígitos y nombres obligatorios; demás opcionales; validación oficial pendiente |
| Recuperación de contraseña | Real solo si correo configurado; demo explícita/pendiente |
| Envío factura | Descarga y compartir real según soporte; envío SMTP pendiente si no configurado |
| Pago | Efectivo, tarjeta, transferencia simulados; sin datos bancarios |
| Anulaciones/devoluciones | No implementar acción; estado histórico ilustrativo coherente |
| Reportes extra | Rango adicional y exportación como extensión propuesta |
| Fotos/logo | Recursos autorizados, placeholders o SVG locales; no copiar datos personales |
| Hosting | No requerido para arrancar; no contratar, desplegar ni publicar |

## 14. Definición de terminado para la implementación preliminar

La meta es que el equipo pueda clonar/copiar el repositorio, instalar dependencias, inicializar DB y ejecutar la aplicación siguiendo el README, sin servicios externos obligatorios. Debe poder entrar como gerente, vendedor o cajero; consultar inventario; ingresar mercadería como gerente; ver alertas; hacer una venta completa con cliente y pago simulado; obtener PDF descargable; consultar historial/reportes como gerente; y usar las mismas operaciones desde un navegador móvil o PC. Todas las operaciones principales persisten y respetan los permisos. Si algún elemento queda parcial, reportarlo explícitamente.

Al finalizar tu ejecución, presenta un resumen breve con: (1) funcionalidades construidas, (2) estructura/decisiones técnicas, (3) instrucciones exactas de inicio y credenciales demo, (4) pruebas realmente realizadas y resultados, (5) limitaciones y requisitos pendientes, (6) próximos cambios recomendados. No afirmar que ya está desplegado, certificado o conectado al SRI. No incluir secretos reales.

## 15. Prompt de arranque para el usuario (copiar a Codex)

El archivo `AGENTS.md` contiene la especificación completa y las instrucciones persistentes del proyecto. Usa este mensaje para iniciar el trabajo de Codex una vez abierto el repositorio:

> Implementa la aplicación web MERAKI Comercial siguiendo íntegramente el AGENTS.md de la raíz. Inspecciona el repositorio y las referencias visuales de `referencias/movil/` y `referencias/pc/` (o los ZIP originales si aún no están extraídos), y el PDF de requisitos si está presente. Comienza la implementación directamente, no entregues solamente un plan. Prioriza Mobile First y fidelidad a los maquetados, con React + TypeScript + Vite, Express y SQLite local según la especificación. Construye por fases, primero el flujo comercial móvil completo con persistencia, roles, validación de stock, venta transaccional, clientes y facturación PDF simulada; completa inventario, alertas, historial y reportes, y adapta posteriormente a PC. Ejecuta y corrige las pruebas y el build disponibles. Deja scripts de arranque, datos y cuentas de demostración, README, trazabilidad de requisitos y una lista honesta de pendientes. No dependas de hosting ni servicios externos de pago. No publiques ni realices integraciones fiscales o bancarias reales. Si encuentras ambigüedades, sigue las decisiones provisionales del documento, registra los supuestos y continúa con una implementación ejecutable.

Fin de instrucciones.
