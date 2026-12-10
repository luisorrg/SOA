# Cocina económica

API REST y cliente de demostración para ventas y pagos (IV-04), facturación interna (IV-05) y reporte de compras (IV-07). La API NestJS calcula importes a partir de los registros MySQL. El cliente React se comunica por HTTP y permite imprimir documentos internos.

## Requisitos

- Node.js 22.x desde 22.13, o Node.js 24 o posterior.
- npm con soporte para workspaces.
- MySQL Server 8.0.16 o superior con InnoDB.
- Chrome, Edge o Chromium para las pruebas de navegador.

En Windows, el script de configuración busca MySQL en `Program Files\MySQL\`. En otros sistemas utiliza `mysqld` del PATH. Se puede indicar la ruta exacta mediante `MYSQLD_PATH`.

## Instalación y ejecución

Desde la raíz del proyecto, ejecutar:

```sh
npm ci
npm run local:setup
npm run dev:api
```

En una segunda terminal, desde la misma carpeta:

```sh
npm run dev:web
```

Abra el cliente en http://127.0.0.1:5173, seleccione el control de sesión y pegue un token generado en otra terminal.

```sh
npm run --silent local:token -- 1
```

Los usuarios disponibles en los datos de demostración son:

| Usuario | Rol |
| --- | --- |
| 1 | Administrador |
| 2 | Cajero |
| 4 | Almacén |

El token local caduca en una hora.

En PowerShell, `npm.cmd` ejecuta los mismos comandos si la política de scripts impide ejecutar `npm.ps1`.

Para indicar la ubicación del ejecutable MySQL en PowerShell:

```powershell
$env:MYSQLD_PATH = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe'
```

En Bash:

```sh
export MYSQLD_PATH='/ruta/a/mysqld'
```

## Direcciones locales

| Dirección | Contenido |
| --- | --- |
| http://127.0.0.1:3000/ | Portal de la API |
| http://127.0.0.1:3000/docs | Swagger UI |
| http://127.0.0.1:3000/openapi.json | Especificación OpenAPI |
| http://127.0.0.1:3000/health | Disponibilidad del servicio |
| http://127.0.0.1:3000/api | Prefijo de los recursos de negocio |
| http://127.0.0.1:5173 | Cliente React |

## Base de demostración

`local:setup` inicia una instancia propia ligada a 127.0.0.1:34307, genera credenciales aleatorias bajo `.local/mysql`, crea el esquema `cocina_iv_demo` y prepara el archivo `.env` si no existe.

El usuario de la API tiene permisos sobre las tablas necesarias para su funcionamiento.

Las credenciales, los datos locales, las dependencias instaladas y los archivos compilados están excluidos del repositorio mediante `.gitignore`. La caché de npm se administra fuera del proyecto según su configuración predeterminada.

Antes de la primera instalación puede elegir otro puerto mediante `LOCAL_MYSQL_PORT`. El script detecta puertos ocupados, identifica la instancia por su directorio de datos y protege la configuración existente.

Para detener MySQL:

```sh
npm run local:stop
```

Para iniciar nuevamente MySQL:

```sh
npm run local:start
```

Los datos de demostración se conservan entre sesiones.

En los datos originales:

- El pedido 1 permite generar una venta nueva.
- La venta 2 tiene un abono de $50.00 sobre $110.00.
- El reporte sin filtros contiene tres compras, con $2650.00 registrados y $2067.00 recibidos.

Estos valores corresponden a la demostración antes de realizar operaciones.

## Configurar una instalación propia

En un esquema vacío autorizado, el responsable de datos debe aplicar los nueve archivos SQL de `database/migraciones` en orden numérico, del 010 al 090.

En un entorno de demostración, aplicar posteriormente los datos de prueba 010 a 040 y ejecutar `database/datos_prueba/verificacion.sql`.

Cada consulta de verificación debe devolver cero filas.

Consulte la [documentación de la base de datos](database/README.md).

Copie `.env.example` a `.env`.

En Bash:

```sh
cp .env.example .env
```

En PowerShell:

```powershell
Copy-Item .env.example .env
```

Configure las variables `MYSQL_*`, los orígenes CORS y el contrato de identidad PM-07.

`MYSQL_SSL_CA` acepta un archivo de CA para verificar la conexión TLS con MySQL. La demostración local utiliza la clave pública de su propia instancia mediante `MYSQL_SERVER_PUBLIC_KEY`.

El despliegue de producción debe utilizar HTTPS y autenticación remota.

Las migraciones y los datos de prueba se aplican únicamente al aprovisionar la base de datos.

## Compilación

```sh
npm run build
npm start -w backend
```

Publique el contenido compilado de `web/dist` en un servidor estático y dirija `/api`, `/docs`, `/health` y `/openapi.json` a NestJS.

Durante el desarrollo, Vite realiza este enrutamiento automáticamente.

La variable `COCINA_PROXY_TARGET` permite dirigir Vite a otra dirección de la API.

Para revisar la compilación del frontend:

```sh
npm run preview -w web
```

## Validaciones

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

Para ejecutar las pruebas de integración con una instancia local previamente configurada:

```sh
npm run local:start
npm run test:e2e
```

`test:e2e` crea una base temporal con credenciales propias en la instancia privada, carga las migraciones y los datos de prueba originales, ejecuta pruebas HTTP y de navegador y elimina su base temporal al finalizar correctamente.

Puede indicar un navegador mediante `BROWSER_EXECUTABLE`.

Consulte los [resultados de validación](docs/validacion.md).

## Estructura del proyecto

| Directorio | Responsabilidad |
| --- | --- |
| `backend/src` | Controladores, servicios, repositorios, identidad y portal |
| `backend/test` | Pruebas de dominio, seguridad e integración con MySQL |
| `web/src` | Cliente React y estilos para pantalla e impresión |
| `database` | Esquema unificado, migraciones y datos de prueba |
| `scripts` | Configuración local, generación de tokens y pruebas de integración |
| `docs` | Documentación técnica, ejemplos y contratos |

## Documentación técnica

- [Manual de integración](docs/integracion.md).
- [Arquitectura y contratos](docs/arquitectura.md).
- [Base de datos](database/README.md).
- [Validaciones](docs/validacion.md).
## Clientes y documentos descargables

### Clientes (`/api/clientes`)

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/api/clientes?buscar=&activo=` | Lista paginada (activos primero) |
| GET | `/api/clientes/:id` | Detalle |
| POST | `/api/clientes` | Alta (ADMIN, CAJERO) |
| PATCH | `/api/clientes/:id` | Edición, activar o desactivar (ADMIN, CAJERO) |
| GET | `/api/catalogos/fiscales` | Regímenes fiscales y usos del CFDI del SAT |

Para facturarle a un cliente se necesitan RFC, razón social, régimen fiscal y código postal. La API valida el formato del RFC y que el régimen y el uso del CFDI correspondan a persona física (13 caracteres) o moral (12). Una venta puede registrarse con `clienteId` (opcional).

### Facturas y comprobantes

`POST /api/facturas` acepta `clienteId` y `usoCfdi` opcionales. Sin cliente se factura a público en general (`XAXX010101000`, régimen 616, uso S01, con `InformacionGlobal`). Los datos del receptor se copian a la factura al emitirla.

| Ruta | Descarga |
| --- | --- |
| `GET /api/facturas/:id/pdf` | Representación impresa (carta) |
| `GET /api/facturas/:id/xml` | XML con la estructura del CFDI 4.0 |
| `GET /api/comprobantes/:id/pdf` | Ticket, recibo o nota en rollo de 80 mm |

Las plantillas están en `backend/src/facturacion/plantillas/` y no usan dependencias externas. Son documentos de prueba: no llevan sello digital ni timbre del SAT y se marcan como "sin validez fiscal". Para facturar de verdad se tendría que integrar un PAC.

Los datos del emisor se configuran con las variables `FACTURACION_*` del `.env` (ver `.env.example`).

### Columnas nuevas en la base

La migración `100_bd03_clientes_datos_fiscales.sql` agrega `razon_social`, `regimen_fiscal`, `codigo_postal`, `uso_cfdi` y `actualizado_en` a `clientes`, y `codigo_postal_receptor` a `facturas`. Si la base ya estaba instalada, la API agrega las columnas sola al iniciar (el usuario `cocina_api` tiene permiso ALTER).
