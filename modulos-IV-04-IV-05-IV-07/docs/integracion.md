# Manual de integración de la API

La API conecta las operaciones de caja con los pedidos, permite generar documentos internos y consultar las compras del restaurante.

Las aplicaciones cliente se comunican con el servidor mediante HTTP y JSON.

La URL base del entorno local es:

`http://127.0.0.1:3000/api`

En un despliegue se utiliza el origen HTTPS proporcionado por el administrador, conservando el prefijo `/api`.

## 1. Primera conexión

El portal permite acceder a la documentación interactiva, consultar los modelos de datos y conocer los parámetros y respuestas de cada operación.

El contrato OpenAPI se genera a partir de los controladores del servidor.

| Recurso | Dirección local |
| --- | --- |
| Portal | http://127.0.0.1:3000/ |
| Swagger UI | http://127.0.0.1:3000/docs |
| OpenAPI | http://127.0.0.1:3000/openapi.json |
| Estado del servicio | http://127.0.0.1:3000/health |

La comprobación de salud devuelve HTTP 200 cuando la API puede consultar el esquema de trabajo y HTTP 503 cuando falla dicha comprobación.

### Autenticación

Cada petición de negocio requiere la siguiente cabecera:

```http
Authorization: Bearer <token>
```

En producción, el servicio consulta la identidad mediante el proveedor PM-07 configurado por el administrador y verifica que el usuario y su rol estén activos.

En Swagger, introduzca el token mediante la opción **Authorize**.

En una instalación de desarrollo preparada según el [README](../README.md), utilice el emisor local para obtener un token temporal del usuario de prueba 1.

### Conexión mediante PowerShell

```powershell
$env:COCINA_API_BASE = 'http://127.0.0.1:3000/api'
$env:COCINA_API_TOKEN = (npm.cmd run --silent local:token -- 1).Trim()

Invoke-RestMethod "$env:COCINA_API_BASE/ventas/2/pagos" -Headers @{
    Authorization = "Bearer $env:COCINA_API_TOKEN"
}
```

### Conexión mediante Git Bash, Bash o Zsh

```bash
export COCINA_API_BASE=http://127.0.0.1:3000/api
export COCINA_API_TOKEN="$(npm run --silent local:token -- 1)"

curl --fail-with-body --silent --show-error \
  -H "Authorization: Bearer $COCINA_API_TOKEN" \
  "$COCINA_API_BASE/ventas/2/pagos"
```

El historial del entorno con los datos originales contiene el anticipo registrado en la venta 2.

```json
{
  "datos": [
    {
      "id": 2,
      "folio": "PAG-20261201-0002",
      "ventaId": 2,
      "metodo": "TARJETA",
      "monto": "50.00",
      "referencia": "AUT-552301",
      "estado": "APLICADO",
      "pagadoEn": "2026-12-01 12:15:00.000"
    }
  ]
}
```

## 2. Convenciones de integración

Las rutas de negocio se agregan a la URL base.

Las solicitudes que contienen un cuerpo deben incluir:

```http
Content-Type: application/json
```

Consideraciones generales:

- Los identificadores son enteros positivos.
- Los importes monetarios se representan mediante cadenas decimales en MXN.
- Las fechas de compra utilizan el formato `AAAA-MM-DD`.
- Las marcas de tiempo preservan la fecha y hora local de MySQL.
- Las rutas utilizan el prefijo `/api`, sin versionado en la URL.
- Los cuerpos de las solicitudes deben respetar los campos definidos en OpenAPI.

## 3. Rutas de negocio

### IV-04 — Ventas y pagos

| Método y ruta | Entrada | Respuesta satisfactoria |
| --- | --- | --- |
| `GET /ventas` | `estado`, `pagina`, `limite` opcionales | 200 con ventas, importe pagado y saldo |
| `POST /ventas` | `pedidoId` | 201 con la venta creada o 200 con la existente |
| `GET /ventas/{id}` | ID de venta | 200 con cabecera, partidas y motivo de cancelación |
| `GET /ventas/{id}/pagos` | ID de venta | 200 con el historial de pagos |
| `POST /ventas/{id}/pagos` | `metodo`, `monto`, `referencia` opcional e `Idempotency-Key` | 201 con el pago o 200 en un reintento reconocido |
| `POST /ventas/{id}/cancelacion` | `motivo`; requiere venta pendiente sin pagos registrados ni documentos internos vigentes | 200 con la venta cancelada o la cancelación previa |

### IV-05 — Facturación interna

| Método y ruta | Entrada | Respuesta satisfactoria |
| --- | --- | --- |
| `GET /facturas` | `ventaId`, `pagina`, `limite` opcionales | 200 con facturas internas |
| `POST /facturas` | `ventaId`; requiere venta `PAGADA` y partidas conciliadas | 200 con la factura generada o existente |
| `GET /facturas/{id}` | ID de factura | 200 con el documento y sus partidas |
| `GET /comprobantes` | `ventaId`, `pagina`, `limite` opcionales | 200 con tickets, notas y recibos |
| `POST /comprobantes` | `ventaId`, `tipo`, `pagoId` opcional e `Idempotency-Key` | 200 con el comprobante generado o recuperado |
| `GET /comprobantes/{id}` | ID de comprobante | 200 con el documento y sus partidas |

### IV-07 — Reporte de compras

| Método y ruta | Entrada | Respuesta satisfactoria |
| --- | --- | --- |
| `GET /reportes/compras` | Filtros, orden y paginación | 200 con compras y sumas del filtro completo |
| `GET /reportes/compras/{id}` | ID de compra | 200 con cantidades, costos y recepción por ingrediente |

## 4. Roles y permisos

| Acción | Roles autorizados |
| --- | --- |
| Consultar ventas, pagos, facturas y comprobantes | `ADMIN`, `CAJERO`, `CONSULTA` |
| Crear y cancelar ventas | `ADMIN`, `CAJERO` |
| Registrar pagos | `ADMIN`, `CAJERO` |
| Generar documentos internos | `ADMIN`, `CAJERO` |
| Consultar compras y su detalle | `ADMIN`, `ALMACEN`, `CONSULTA` |

La autorización se verifica en el servidor. Un token válido no garantiza el acceso si el usuario o su rol se encuentran inactivos.

## 5. Ventas y pagos

### Creación de ventas

El pedido debe existir, admitir cobro y contener partidas.

Al crear una venta, el servidor conserva las cantidades y precios originales del pedido.

Para registrar una venta, envíe `POST /ventas`:

```json
{
  "pedidoId": 1
}
```

Conserve el identificador de la respuesta para las operaciones posteriores.

Repetir la solicitud para el mismo pedido recupera la venta existente, evitando registros duplicados.

### Registro de pagos

Los métodos admitidos son:

- `EFECTIVO`
- `TARJETA`
- `TRANSFERENCIA`
- `OTRO`

El monto debe enviarse como una cadena decimal positiva con un máximo de dos decimales.

Ejemplo de solicitud a `POST /ventas/{id}/pagos`:

```json
{
  "metodo": "EFECTIVO",
  "monto": "10.00"
}
```

El saldo disponible se verifica dentro de la transacción.

Un abono aplicado que no cubre el importe total cambia la venta a `PARCIAL`. Cuando se completa el saldo, la venta cambia automáticamente a `PAGADA`.

### Estados de las ventas

| Estado | Descripción |
| --- | --- |
| `PENDIENTE` | Venta pendiente de liquidación, sin abonos aplicados |
| `PARCIAL` | Venta con abonos aplicados y saldo pendiente |
| `PAGADA` | Venta completamente liquidada |
| `CANCELADA` | Venta cancelada |
| `REEMBOLSADA` | Estado de venta reembolsada |

Las ventas canceladas o reembolsadas tienen saldo cobrable cero.

### Idempotencia

Cada operación de pago requiere una llave estable mediante la cabecera:

```http
Idempotency-Key: caja01-pago-000001
```

La llave debe contener entre 8 y 100 caracteres permitidos:

- Letras ASCII.
- Dígitos.
- Punto.
- Guion.
- Guion bajo.
- Dos puntos.

Las llaves distinguen entre mayúsculas y minúsculas.

Ante una interrupción de conexión, conserve el usuario, la venta, la llave y el cuerpo original de la solicitud.

Repetir una operación reconocida devuelve el pago previamente registrado. Reutilizar la llave con datos diferentes produce HTTP 409.

Cada pago diferente requiere una nueva llave.

### Cancelación de ventas

La cancelación se realiza mediante:

```http
POST /api/ventas/{id}/cancelacion
```

Ejemplo de solicitud:

```json
{
  "motivo": "Pedido retirado antes de pagar"
}
```

Para realizar una nueva cancelación deben cumplirse todas las condiciones siguientes:

- La venta debe estar en estado `PENDIENTE`.
- No debe existir ningún pago registrado.
- No deben existir documentos internos vigentes.
- El motivo de cancelación es obligatorio.

**Cualquier pago registrado impide cancelar la venta, independientemente de su estado.**

| Condición | Resultado |
| --- | --- |
| Venta pendiente sin pagos ni documentos internos vigentes | HTTP 200 |
| Venta con pago pendiente | HTTP 409 |
| Venta con pago rechazado | HTTP 409 |
| Venta con pago aplicado | HTTP 409 |
| Venta con documentos internos vigentes | HTTP 409 |
| Venta parcialmente pagada | HTTP 409 |
| Venta pagada | HTTP 409 |
| Venta reembolsada | HTTP 409 |
| Motivo inválido | HTTP 400 |
| Venta inexistente | HTTP 404 |

Repetir una cancelación con el mismo usuario y motivo recupera el resultado anterior mediante HTTP 200.

Una cancelación rechazada no modifica el estado de la venta ni los pagos registrados.

La cancelación de una venta no modifica el estado del pedido original.

## 6. Facturación interna y comprobantes

Los documentos generados son exclusivamente de uso interno.

No tienen validez fiscal ni incluyen integración con SAT, PAC o CFDI.

### Emisión de facturas internas

Para emitir una factura, envíe `POST /facturas` con el identificador de una venta liquidada.

```json
{
  "ventaId": 2
}
```

El identificador anterior es ilustrativo. La venta seleccionada debe cumplir las condiciones de emisión.

Reglas de emisión:

- La venta debe estar en estado `PAGADA`.
- Las partidas deben coincidir con el subtotal registrado.
- Existe una sola factura por venta.
- Las nuevas facturas se generan en estado `EMITIDA`.
- El subtotal almacenado descuenta las rebajas originales de la venta.

Las ventas `PENDIENTE`, `PARCIAL`, `CANCELADA` y `REEMBOLSADA` no pueden facturarse y producen HTTP 409.

Una factura de los datos iniciales en estado `BORRADOR` conserva su estado al recuperarla, siempre que la venta asociada cumpla las condiciones.

### Emisión de comprobantes

Los tipos admitidos son:

- `TICKET`
- `RECIBO`
- `NOTA`

Para documentar un abono, envíe `POST /comprobantes` con una llave de idempotencia independiente:

```json
{
  "ventaId": 2,
  "pagoId": 2,
  "tipo": "RECIBO"
}
```

El pago debe pertenecer a la venta indicada y encontrarse en estado `APLICADO`.

Los comprobantes permiten documentar pagos parciales sin exigir que la venta esté completamente liquidada.

Si se omite `pagoId`, el comprobante ampara el total de la venta.

En un recibo parcial:

- `monto` representa el abono documentado.
- `totalVenta` representa el importe completo de la operación.

Las partidas conservan sus precios históricos y muestran el nombre vigente del platillo.

Repetir el mismo usuario, venta, llave y cuerpo recupera el comprobante previo.

### Consulta e impresión

Consulte los documentos mediante sus identificadores:

```http
GET /api/facturas/{id}
GET /api/comprobantes/{id}
```

Los documentos pueden imprimirse desde la pantalla de facturación interna.

Cada documento incluye la leyenda:

**Comprobante interno sin validez fiscal.**

### Recuperación de operaciones interrumpidas

Al emitir un comprobante desde la aplicación web, la pestaña conserva la venta, el pago, el tipo y la llave de la operación hasta recibir la respuesta.

Si se interrumpe la conexión o se recarga la página, reconecte con el mismo token en esa pestaña y abra Facturación interna para recuperar la intención.

El token permanece únicamente en memoria.

Antes de descartar un reintento, consulte el historial de la venta para comprobar si el documento ya fue emitido.

## 7. Ejemplo de flujo de cobro

El siguiente ejemplo trabaja sobre el pedido 1 de la instancia local de demostración y aplica un abono real de 10.00 MXN en esa instancia.

Conserve la misma intención si necesita reanudar la ejecución.

El programa reutiliza las llaves de idempotencia y comprueba el saldo resultante.

Archivo: [Flujo ejecutable de cobro](ejemplos/cobrar.mjs).

### PowerShell

```powershell
$env:COCINA_INTENCION = 'demo-pedido1-abono01'

node docs/ejemplos/cobrar.mjs
```

### Git Bash, Bash o Zsh

```bash
COCINA_INTENCION=demo-pedido1-abono01 node docs/ejemplos/cobrar.mjs
```

## 8. Paginación

Las listas paginadas utilizan los parámetros `pagina` y `limite`.

| Parámetro | Valor predeterminado | Restricción |
| --- | --- | --- |
| `pagina` | 1 | Entero positivo |
| `limite` | 20 | Máximo de 100 registros |

La respuesta contiene:

- `datos`: registros de la página solicitada.
- `pagina`: número de página.
- `limite`: cantidad máxima de registros.
- `total`: número de registros que cumplen el filtro completo.

Una página superior al último registro devuelve una lista vacía.

El historial de pagos de una venta devuelve todos sus pagos en la propiedad `datos`.

## 9. Consulta de compras y conciliación

### Filtros disponibles

| Parámetro | Descripción |
| --- | --- |
| `desde`, `hasta` | Límites inclusivos de fecha de compra; pueden enviarse por separado |
| `proveedorId` | Identificador numérico del proveedor |
| `estado` | `REGISTRADA`, `RECIBIDA`, `RECIBIDA_PARCIAL` o `CANCELADA` |
| `orden` | `fecha` por omisión, `registrado` o `recibido` |
| `direccion` | `desc` por omisión o `asc`; el ID de compra desempata |
| `pagina`, `limite` | Página y cantidad de resultados |

### Ejemplo de respuesta

La compra 2 del 29 de noviembre de 2026 registra 430.00 MXN en dos partidas.

Se rechazó un kilogramo de cada ingrediente, por lo que el valor aceptado fue de 387.00 MXN.

Los diez clientes de ejemplo consultan esa fecha, el proveedor 2 y el estado `RECIBIDA_PARCIAL`.

La respuesta correspondiente a los datos iniciales es:

```json
{
  "datos": [
    {
      "id": 2,
      "fecha": "2026-11-29",
      "proveedorId": 2,
      "proveedor": "Frutas y Verduras La Huerta",
      "notaFolio": "NOT-882",
      "estado": "RECIBIDA_PARCIAL",
      "registrado": "430.00",
      "recibido": "387.00"
    }
  ],
  "pagina": 1,
  "limite": 20,
  "total": 1,
  "totales": {
    "registrado": "430.00",
    "recibido": "387.00"
  }
}
```

### Interpretación de importes

`registrado` representa el valor capturado de la compra.

`recibido` representa el valor correspondiente a la recepción confirmada de mercancías y permanece en `null` hasta registrar dicha recepción.

La suma de recepciones considera únicamente valores confirmados y devuelve `"0.00"` cuando todavía no existe ninguno.

Un movimiento de dinero al proveedor requiere un registro de pago independiente.

Con los filtros vacíos, las tres compras de los datos iniciales suman:

| Concepto | Importe |
| --- | --- |
| Total registrado | 2650.00 MXN |
| Total recibido | 2067.00 MXN |

## 10. Ejecución en diez lenguajes

Los clientes de ejemplo deben ejecutarse desde la raíz del proyecto después de configurar `COCINA_API_TOKEN`.

La variable `COCINA_API_BASE` selecciona el servidor y, por omisión, utiliza el puerto local 3000.

Cada cliente realiza una solicitud HTTP autenticada y comprueba el estado de la respuesta.

| Cliente | Comando | Dependencia |
| --- | --- | --- |
| [cURL](ejemplos/compras.sh) | `bash docs/ejemplos/compras.sh` | Bash y cURL con `--fail-with-body` |
| [JavaScript](ejemplos/compras.mjs) | `node docs/ejemplos/compras.mjs` | Node del proyecto |
| [TypeScript](ejemplos/compras.mts) | `node --experimental-strip-types docs/ejemplos/compras.mts` | Node 22.12 o superior compatible |
| [Python](ejemplos/compras.py) | `python docs/ejemplos/compras.py` | Python 3 |
| [Java](ejemplos/Compras.java) | `java docs/ejemplos/Compras.java` | JDK 11 o superior |
| [C#](ejemplos/csharp/Program.cs) | `dotnet run --project docs/ejemplos/csharp/Compras.csproj` | SDK de .NET 8 |
| [PHP](ejemplos/compras.php) | `php docs/ejemplos/compras.php` | PHP 8 con ext-curl |
| [Go](ejemplos/compras.go) | `go run docs/ejemplos/compras.go` | Go con biblioteca estándar |
| [Kotlin](ejemplos/compras.kts) | `kotlinc -script docs/ejemplos/compras.kts` | Kotlin/JVM y JDK 11 o superior |
| [Dart](ejemplos/compras.dart) | `dart docs/ejemplos/compras.dart` | Dart SDK |

La integración con otros lenguajes requiere una biblioteca capaz de realizar solicitudes HTTP, incluir cabeceras de autorización y procesar respuestas JSON.

## 11. Errores y trazabilidad

Cada respuesta incluye la cabecera `X-Request-Id`.

El cliente puede proporcionar su propio identificador con un máximo de 64 caracteres entre letras ASCII, dígitos, puntos, guiones y guiones bajos.

La propiedad `solicitudId` permite localizar la operación en los registros del servidor.

La propiedad `mensaje` puede contener una cadena o una lista de mensajes de validación.

Ejemplo de una consulta de compra inexistente:

```json
{
  "codigo": "NO_ENCONTRADO",
  "mensaje": "La compra no existe.",
  "solicitudId": "prueba-compra-404"
}
```

### Códigos de respuesta

| HTTP | Acción del consumidor |
| --- | --- |
| 400 | Corregir los campos, la llave requerida, el JSON o el intervalo de fechas |
| 401 | Obtener un token válido y volver a autenticar |
| 403 | Verificar que el usuario y su rol estén activos y tengan permiso |
| 404 | Comprobar el identificador y la ruta |
| 409 | Consultar el estado, saldo, pagos registrados o documentos asociados |
| 413 | Reducir el cuerpo de la petición al límite configurado de 32 KiB |
| 429 | Esperar el plazo indicado en `Retry-After` |
| 500 | Registrar `solicitudId` y revisar el incidente antes de repetir una escritura |
| 503 | Esperar `Retry-After` y reintentar con la intención y los datos originales |

En un reintento de pago o emisión de comprobante, conserve siempre la llave y el cuerpo originales.

## 12. Consideraciones de seguridad

Los formularios deben solicitar únicamente los campos declarados para cada operación.

El servidor rechaza campos adicionales, importes de factura enviados por el cliente y usuarios o roles agregados al cuerpo de las solicitudes.

Las aplicaciones web deben ejecutarse desde un origen permitido por el administrador.

Las credenciales y configuraciones privadas del servidor no deben incorporarse al código de las aplicaciones cliente.
