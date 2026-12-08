# Pruebas de MERAKI Comercial

Las pruebas se ejecutaron con Node.js 24.22.3 y npm 11.19.1 en Debian Linux. Vitest levanta la API Express en un puerto local efímero y usa una base SQLite temporal por escenario. Playwright crea otra base temporal. Los datos de demostración de uso habitual quedan fuera de las pruebas.

| Comprobación | Resultado observado |
|---|---|
| `npm ci` en un directorio temporal con los manifiestos del proyecto | Instalación desde el lockfile correcta. Vite ejecutable. |
| `npm test` con Vitest 3.2.7 | 20 pruebas aprobadas. Incluye 17 de integración HTTP/SQLite y 3 unitarias de dinero y fecha comercial. |
| `npm run test:e2e` con Playwright 1.65.2 y Chromium 156 | 13 pruebas aprobadas a 360, 390 y 1440 px. La prueba de recepción se ejecutó en escritorio y se omitieron sus dos repeticiones móviles. |
| `npm run db:setup` y `npm run dev` | Con una base temporal, Chromium a 390 px inició sesión vía Vite y mostró el inventario al abrir directamente su ruta. |
| Prueba puntual de catálogo con Chromium y SQLite temporal | Inventario, mercadería y notificaciones sin desbordamiento horizontal a 320, 360, 390, 430, 768, 1024 y 1440 px. Se verificaron seis fotos, alta con WebP, precio con coma y recepción de 12 unidades aplicada una sola vez tras perder la respuesta y reintentar. |
| `npm run typecheck` | Verificación de tipos del proyecto aprobada. |
| `tsc -p tsconfig.server.json --noEmit` | Verificación de tipos del servidor aprobada. |
| `npm run build` y `npm start` | Inicio de sesión desde Chromium, menú y apertura directa de historial y reportes con gráfico a 320, 390, 768, 1024 y 1440 px. Las pantallas comprobadas no tuvieron desbordamiento horizontal ni errores de página. La ruta `/login` devolvió HTTP 200 y `/api/auth/me` sin sesión devolvió HTTP 401. |
| `PRAGMA quick_check` en SQLite | Resultado `ok`. La base demo tenía 3 usuarios, 6 productos, 4 clientes, 9 ventas y 8 facturas. |
| `pdftotext -layout` sobre una factura descargada de la API | El PDF contiene la numeración, la leyenda fiscal de demostración, el cliente, los productos, subtotal $11,50, IVA $1,73, total $13,23 y cambio $6,77. |

## Evidencia automatizada de la API

| Criterios | Escenarios comprobados |
|---|---|
| CP-01 a CP-05 | Sesión y cierre de los tres roles, error de credenciales, restricciones de servidor, búsqueda y filtros combinados con paginación, lecturas de alertas por usuario, recepción que resuelve una alerta y validación de entradas. |
| CP-06 a CP-10 | Carrito vacío o sin existencias, solicitudes concurrentes para la última unidad, confirmación idempotente, conflicto por precio e importes exactos. |
| CP-11 a CP-15 | Alta, búsqueda y cédula única. Factura privada, datos históricos, PDF descargable y recuperación después de un fallo de generación simulado. |
| CP-16 y CP-17 | Filtros por día comercial, estado y pago. Reportes conciliados con ventas completadas y exportaciones PDF/CSV. Persistencia y seed idempotente al volver a abrir SQLite. |
| Integridad adicional | Alta con imagen autenticada y recepción idempotente. Fallo simulado al escribir la factura que comprueba la reversión de venta, existencias, movimientos y alertas. Inicio de sesión a través del proxy de desarrollo. |

## Evidencia en navegador

- En los tres tamaños se comprobaron el acceso por teclado, las credenciales incorrectas, el cierre de sesión, la restricción del reporte por rol, el filtro de inventario, el historial por método, el reporte diario CSV y el flujo de venta hasta la descarga del PDF. El carrito y el cliente se conservaron al retroceder y al cambiar de tamaño.
- A 390 px se simuló la pérdida de respuesta después de registrar la venta. La comprobación recuperó la factura original y la prueba verificó un solo `POST` de confirmación.
- En escritorio se completó una recepción de 12 unidades que dejó 16 en existencias y resolvió la alerta. Se reintentó una descarga de factura tras una respuesta HTTP 503 simulada. Con Web Share ausente se mostró la alternativa de descargar el PDF para adjuntarlo manualmente.
- Se extrajo el texto de las tres facturas descargadas. Cada una mostró la leyenda de demostración y los importes esperados.

## Alcance de la evaluación

Los escenarios automatizados cubren operaciones con datos sintéticos. Playwright genera capturas en `test-results/`. Las capturas seleccionadas de la aplicación en este entorno están en `/workspace/shared/downloads/MERAKI`. La evaluación con usuarios y métricas de usabilidad, la auditoría WCAG completa, los lectores de pantalla y la prueba de credenciales fiscales o correo quedan fuera de esta ejecución.
