# Decisiones de la entrega preliminar

| Tema | Decisión y alcance |
| --- | --- |
| Fuentes | El PDF indicado en la estructura inicial no llegó con los adjuntos. Se aplicó la línea base de RF, RNF, reglas y permisos de `AGENTS.md`. Se inspeccionaron los 20 PNG de móvil y PC para el diseño. |
| Discrepancias de rol | Los maquetados muestran mercadería, historial y reportes en perfiles sin permiso administrativo. Se aplicó la matriz funcional del Markdown en navegación, rutas y API. Gerencia tiene vista global. Venta y caja acceden a sus propias operaciones en el panel y a sus propios comprobantes. |
| Diseño | Se mantuvieron la paleta MERAKI, la navegación inferior en móvil, la barra lateral en escritorio y el flujo de tres pasos. Se usaron componentes HTML interactivos, etiquetas accesibles, tipografía Manrope local y fotografías generadas para el catálogo ficticio. |
| Arquitectura | React/Vite y Express del mismo origen. Se eligió `node:sqlite` de Node 24 para evitar un binario SQLite adicional. La base local se migra al abrirse y mantiene productos, fotos, movimientos, sesiones, ventas y facturas entre reinicios. |
| Dinero y fiscalidad | Precios base en centavos, IVA de 15 % redondeado una vez por venta, USD y día comercial de Ecuador. Los pagos con efectivo, tarjeta o transferencia y la emisión fiscal son simulaciones con leyenda visible. |
| Alertas y stock | Mínimo inclusivo por producto. El stock 0 se clasifica como agotado. Los indicadores de existencias bajas excluyen agotados. Las alertas tienen lectura por usuario y se resuelven al cambiar el estado de existencias. |
| Clientes | Se exige identificación de diez dígitos y nombres. Teléfono, correo y dirección son opcionales. La comprobación es de formato. |
| Recuperación y envío | La pantalla explica que el restablecimiento por correo está pendiente. La factura admite descarga y archivo compartido mediante el navegador. El envío SMTP queda pendiente. |
| Historial y reportes | Los reportes incluyen hoy, semana, mes y rango de hasta 366 días, con descarga CSV y PDF. La venta demo anulada aparece en historial y se excluye de ingresos y unidades. La acción de anular o devolver se reserva para una etapa con reglas definidas. |
| Datos y alojamiento | Los datos de demostración son ficticios. Esta entrega usa SQLite en disco en el entorno donde se ejecuta. La base administrada en nube y el acceso remoto de producción quedan pendientes. |
