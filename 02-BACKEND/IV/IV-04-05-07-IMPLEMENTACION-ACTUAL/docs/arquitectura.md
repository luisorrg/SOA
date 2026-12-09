# Arquitectura y contratos de integración

## Componentes

El sistema utiliza una arquitectura modular con separación de responsabilidades entre presentación, lógica de negocio, dominio y acceso a datos.

El cliente React se comunica con una API REST mediante HTTP y JSON, utilizando el prefijo `/api`, sin versionado en las rutas.

NestJS aloja tres módulos independientes dentro de un despliegue común:

- IV-04: Ventas y pagos.
- IV-05: Facturación interna.
- IV-07: Reporte de compras.

### Responsabilidades

| Componente | Responsabilidad |
| --- | --- |
| Controllers | Gestionar solicitudes HTTP, delegar operaciones y documentar el contrato OpenAPI. |
| Services | Aplicar reglas de negocio y coordinar las operaciones del módulo. |
| Repositories | Ejecutar consultas SQL y gestionar la persistencia de datos. |
| DTOs | Definir los contratos de entrada y salida, así como las restricciones de validación. |
| Domain | Centralizar las reglas y operaciones propias del dominio. |
| Modules | Organizar componentes y configurar sus dependencias. |
| Tests | Verificar reglas de negocio, contratos HTTP e integración con MySQL. |
| Scripts | Automatizar y coordinar procesos de desarrollo y pruebas. |
| Frontend | Gestionar la presentación y la interacción con el usuario. |

Cada módulo conserva sus responsabilidades dentro de su estructura correspondiente.

Los controladores no ejecutan consultas SQL ni implementan reglas financieras. Los repositorios no gestionan solicitudes HTTP y el frontend no sustituye las validaciones del servidor.

## Acceso a datos

Se utiliza `mysql2/promise` para acceder directamente a las tablas del esquema unificado.

Esta dependencia permite:

- Ejecutar consultas con parámetros enlazados.
- Conservar los valores DECIMAL como cadenas.
- Mantener una conexión durante cada transacción.
- Administrar conexiones mediante un pool compartido.
- Gestionar bloqueos y operaciones transaccionales.

La API arranca contra un esquema existente.

El aprovisionamiento utiliza las migraciones originales mediante una herramienta independiente.

Las estructuras y migraciones de la base de datos compartida deben conservarse sin modificaciones que no hayan sido acordadas con los responsables correspondientes.

## Límites y acuerdos de integración

| Dependencia | Qué consume o entrega la API | Acuerdo pendiente |
| --- | --- | --- |
| PM-03 / PM-04 y BD-01 | Lee el pedido y sus partidas al crear una venta. El pedido y su historial permanecen bajo control de PM. | Coordinar los escritores de partidas con el bloqueo del pedido y ratificar los estados cobrables. La demo acepta pedidos existentes con partidas, excepto CANCELADO. |
| IV-02 / IV-03 y BD-02 | Consulta compras, proveedores, ingredientes y cantidades aceptadas o rechazadas. | Definir el contrato de integración INT-06 y confirmar el evento de descuento de bebidas. La versión actual no publica eventos de inventario. La clave compartida de S6 pertenece a BD-02. |
| BD-03 | Gestiona ventas, pagos, facturas y comprobantes conforme al esquema compartido. | Coordinar los escritores de las tablas financieras y la generación de folios. |
| PM-07 / DA-02 | Valida el token y comprueba que el usuario y su rol permanezcan activos. | Ratificar introspección, ciclo de sesión, matriz de permisos y credenciales de servicio. |
| FE-04 | Consume OpenAPI, errores con identificador de solicitud, importes decimales y listados paginados. | Las pantallas entregadas funcionan como cliente de integración. |

### Integración con inventario

La integración INT-06 correspondiente a IV-02 permanece pendiente de definición.

No se implementan descuentos de inventario, publicación de eventos ni modificaciones de existencias hasta contar con un contrato acordado entre los módulos involucrados.

## Identidad y autenticación

En modo `pm07`, la API envía una petición HTTPS POST a `PM07_INTROSPECTION_URL`.

Utiliza la credencial de servicio `PM07_SERVICE_TOKEN` mediante Authorization Bearer y un cuerpo URL-encoded con los siguientes campos:

- `token`
- `token_type_hint=access_token`

El contrato propuesto acepta una respuesta JSON como la siguiente:

```json
{
  "active": true,
  "sub": "2"
}