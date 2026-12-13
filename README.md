# MERAKI Comercial

Aplicación interna de inventario, ventas y facturación para la entrega preliminar de Ingeniería de Usabilidad. La misma aplicación se adapta a teléfono y escritorio. El catálogo, los clientes, las ventas, las alertas y las sesiones se guardan en SQLite.

## Arranque local

Requiere Node.js 24.12 o posterior dentro de la serie 24 y npm. La implementación se verificó con Node 24.22.3 y npm 11.19.1. Desde la raíz del repositorio:

```sh
npm ci
npm run db:setup
npm run dev
```

Abre `http://127.0.0.1:5173/login` en el equipo donde ejecutaste los comandos. Vite sirve la interfaz y usa un proxy del mismo origen para la API. Express escucha por defecto en el puerto 3000.

| Rol | Correo de demostración |
| --- | --- |
| Gerente | `gerente@meraki.test` |
| Vendedor | `vendedor@meraki.test` |
| Cajero | `cajero@meraki.test` |

La contraseña de las tres cuentas demo es `MerakiDemo2026!`. La opción **Recordar sesión** mantiene la sesión hasta 7 días. La sesión normal expira en 8 horas y su cookie se descarta al cerrar el navegador.

El comando `npm run db:setup` crea las tablas y los datos iniciales. Puedes repetirlo sin duplicar las ventas ni reemplazar los datos guardados. Para empezar con otro catálogo demo sin perder el actual, elige una ruta de base nueva:

```sh
MERAKI_DB=server/data/segunda-demo.sqlite npm run db:setup
MERAKI_DB=server/data/segunda-demo.sqlite npm run dev
```

Para eliminar los datos de una demo, detén la aplicación, respalda el archivo SQLite junto con sus archivos auxiliares `-wal` y `-shm` si existen, y retira esa base de la ruta configurada antes de ejecutar nuevamente la inicialización.

## Compilar y ejecutar

```sh
npm run build
npm start
```

La compilación se sirve en `http://127.0.0.1:3000/login` desde el equipo que ejecuta la aplicación. Puedes copiar `.env.example` a `.env` para cambiar los puertos o la ruta de SQLite. Por defecto ambos servidores escuchan solo en el equipo local. Para evaluar el build desde un teléfono en la misma red de confianza, usa `HOST=0.0.0.0 MERAKI_DEMO=1 npm start`, abre `http://IP-DEL-EQUIPO:3000/login` en el teléfono y permite ese puerto en el cortafuegos local si hace falta. Usa datos ficticios y evita reenviar el puerto a Internet.

## Recorrido demo

1. Entra como gerente y revisa **Inventario** y **Notificaciones**. Recibe 12 unidades de *Pulsera de perlas* desde **Mercadería** para verificar la actualización de 4 a 16 y la resolución de la alerta.
2. Abre **Nueva venta**. Añade 2 unidades de *Aretes de corazón* y 1 de *Labial mate*.
3. Busca el cliente demo con la cédula `0000000101` o registra un cliente con una identificación de prueba de diez dígitos.
4. En **Pago y factura**, elige efectivo, ingresa $20,00 y confirma la recepción. El subtotal es $11,50, el IVA es $1,73, el total es $13,23 y el cambio es $6,77. Genera y descarga el comprobante.
5. Consulta esa transacción en **Historial** y sus importes en **Reportes**. Las cuentas vendedor y cajero pueden registrar ventas y acceder a sus comprobantes. Los ajustes de mercadería y los agregados globales requieren el rol gerente.

## Android

Consulta [la guía de Android](README_MOVIL.md) para instalar o compilar la demo autónoma de usabilidad y consultar la configuración de la variante conectada.

## Verificación

```sh
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
```

Si ya tienes Chromium, usa `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/ruta/a/chromium npm run test:e2e`. La suite de navegador compila y arranca la aplicación con una SQLite temporal. Consulta los resultados en [Pruebas](docs/PRUEBAS.md).

## Alcance de la entrega

- React 19, TypeScript 5.9 y Vite 7 para la interfaz. Express 5 y el módulo `node:sqlite` de Node 24 para la API y la base. PDFKit genera los comprobantes y los reportes PDF. Recharts dibuja el gráfico de ventas.
- Los tres métodos de pago y la autorización fiscal son simulaciones. El IVA se calcula al 15 % según la especificación académica y las fechas comerciales usan `America/Guayaquil`.
- Los comprobantes se descargan o se comparten mediante el menú nativo del navegador cuando este admite archivos. La recuperación de contraseña por correo, el envío SMTP y el almacenamiento en nube quedan pendientes.
- Los maquetados originales se conservan como referencias locales en `referencias/movil` y `referencias/pc` del entorno de implementación. Consulta [Decisiones](docs/DECISIONES.md) y [Trazabilidad](docs/TRAZABILIDAD.md) para el alcance y las fuentes.
