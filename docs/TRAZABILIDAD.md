# Trazabilidad de MERAKI Comercial

La línea base de esta entrega es el Markdown adjunto. Los módulos M01–M10 y las tareas T1–T8 mantienen su numeración. Los resultados observados están en [Pruebas](PRUEBAS.md).

## Requisitos funcionales

| ID | Módulo | Estado | Evidencia o nota |
| --- | --- | --- | --- |
| RF-01 | M01 | Implementado | `auth.ts`, pantalla de acceso y cierre en `app.tsx`, CP-01. |
| RF-02 | M01 | Implementado | Credenciales con hash scrypt, validación y límites de intentos en `auth.ts`, CP-01. |
| RF-03 | Transversal | Implementado | Sesión y roles en `auth.ts`, permisos en API y navegación, CP-02 y CP-15. |
| RF-04 | M02 | Implementado | Menú y accesos por rol en `app.tsx` y `overview.tsx`, CP-01. |
| RF-05 | M03 | Implementado | `/inventario`, productos paginados desde `inventory.ts`, CP-03. |
| RF-06 | M03 | Implementado | Búsqueda por nombre y código en catálogo, CP-03. |
| RF-07 | M03 | Implementado | Filtros de categoría, subcategoría, precio y stock, CP-03. |
| RF-08 | M03 | Implementado | Foto local, código, nombre, precio, stock y detalle en `Inventory.tsx`. |
| RF-09 | M04 | Implementado | Alta con precio, stock inicial y foto en `Merchandise.tsx` e `inventory.ts`, CP-05. |
| RF-10 | M04 | Implementado | Edición de metadatos independiente de movimientos, CP-14. |
| RF-11 | M04 | Implementado | Recepción con movimiento y recálculo transaccional, CP-04. |
| RF-12 | M05 | Implementado | Alerta persistente por transición del producto, CP-04. |
| RF-13 | M06 | Implementado | Asistente y confirmación de venta en `features/sales` y `commercial-sales.ts`, CP-06–10. |
| RF-14 | M06 | Implementado | Selección de producto y cantidad en el carrito, CP-18. |
| RF-15 | M06 | Implementado | Cambio de cantidad, retiro y descarte explícito, CP-18. |
| RF-16 | M06 | Implementado | Validación al seleccionar y al confirmar en SQLite, CP-06–09. |
| RF-17 | M06, M08 | Implementado | Cálculo en centavos con IVA al 15 % y cambio, CP-10. |
| RF-18 | M07 | Implementado | Búsqueda y selección por identificación, CP-11. |
| RF-19 | M07 | Implementado | Alta con unicidad de identificación, CP-11. |
| RF-20 | M06, M08 | Implementado | Pago simulado, confirmación del operador e idempotencia, CP-08 y CP-20. |
| RF-21 | M06, M04 | Implementado | Venta, movimientos y alertas en transacción, CP-07 y CP-08. |
| RF-22 | M08 | Implementado | PDF con snapshots y numeración persistente en `commercial-pdf.ts`, CP-12–14. |
| RF-23 | M08 | Parcial | Descarga y compartir archivo donde sea compatible. El envío SMTP queda pendiente, CP-21. |
| RF-24 | M09 | Implementado | Historial gerencial con filtros, detalle y paginación, CP-02 y CP-16. |
| RF-25 | M10 | Implementado | Agregados por periodo, existencias actuales, CSV y PDF, CP-16. |
| RF-26 | M05 | Implementado | Filtros y lecturas individuales en `Alerts.tsx`, CP-04. |

## Requisitos no funcionales

| ID | Estado | Evidencia o nota |
| --- | --- | --- |
| RNF-01 | Parcial | Los flujos siguen los maquetados. Queda pendiente evaluar facilidad de uso con participantes. |
| RNF-02 | Implementado | CSS responsive y componentes que cambian de disposición según ancho, CP-18. |
| RNF-03 | Implementado | Flujo comprobado en Chromium con tamaños de móvil y escritorio, CP-18. |
| RNF-04 | Implementado | Paleta violeta, verde agua y alertas en `styles/base.css`, compuestos desde las referencias. |
| RNF-05 | Implementado | Acciones principales visibles, iconos con nombre y etiquetas en formularios. |
| RNF-06 | Implementado | Navegación por rol y asistente productos → cliente → pago y factura. |
| RNF-07 | Implementado | Hash scrypt, sesiones persistidas, cookies HttpOnly y control de origen, CP-01. |
| RNF-08 | Implementado | API protegida, recursos de factura por propietario y permisos de gerente, CP-02 y CP-15. |
| RNF-09 | Implementado | Consultas al actualizar operaciones y revalidación de precio y stock en confirmación. |
| RNF-10 | Implementado | Transacciones, claves únicas, restricciones SQL y dinero entero, CP-07–10 y CP-17. |
| RNF-11 | No verificado | Índices y paginación. Queda pendiente una evaluación de carga con un volumen representativo. |
| RNF-12 | Pendiente | SQLite persistente en disco local del entorno. |
| RNF-13 | Implementado | Mensajes en español y estados distinguibles con texto en `http.ts` y el cliente. |
| RNF-14 | Implementado | Estados de carga, error, reintento, vacío y confirmación, CP-13 y CP-20. |
| RNF-15 | Parcial | Tipografía local y foco visible, comprobaciones básicas de teclado, CP-19. Queda pendiente la auditoría completa de accesibilidad. |
| RNF-16 | Implementado | Stock concurrente, revisión, pago confirmado y reintentos idempotentes, CP-06–10 y CP-20. |

## Tareas CTT de referencia

| Tarea | Pantallas | Escenarios |
| --- | --- | --- |
| T1 Iniciar sesión | M01, M02 | CP-01, CP-02 |
| T2 Consultar stock | M03 | CP-03 |
| T3 Registrar mercadería | M04 | CP-04, CP-05 |
| T4 Consultar alertas | M05 | CP-04 |
| T5 Registrar venta | M06 | CP-06–10, CP-18, CP-20 |
| T6 Buscar o registrar cliente | M07 | CP-11 |
| T7 Emitir y compartir factura | M08 | CP-12–15, CP-21 |
| T8 Consultar reportes de ventas | M09, M10 | CP-02, CP-16 |
