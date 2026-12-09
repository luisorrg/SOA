# IV-05 · Facturación

- **Área:** Backend · Inventario y ventas
- **Responsable:** Luis Manuel Solis Arenas

API NestJS para emitir una factura interna desde una venta pagada y consultar sus comprobantes asociados. Los documentos emitidos son de uso interno y carecen de validez fiscal.

## Integración

Requiere Node.js 22.13 o posterior de la rama 22, o Node.js 24 o posterior, y MySQL 8.0.16 o posterior. El servicio se ejecuta por separado y utiliza el esquema compartido de BD-03. IV-04 registra las ventas, las partidas y los pagos que consume IV-05.

1. Prepare el esquema compartido hasta la migración `090_bd03_ventas_pagos_facturacion.sql`.
2. Aplique en ese esquema las [migraciones de IV-05](database/migraciones) en orden numérico. La migración 110 completa las descripciones faltantes con el nombre que figura en el catálogo al migrar.
3. Configure `.env` a partir de `.env.example`. Para el despliegue, configure la introspección de PM-07 mediante HTTPS y su credencial de servicio.
4. Instale las dependencias, compile e inicie la API.

```sh
npm ci
npm test
npm run build
npm start
```

La cuenta MySQL de la API requiere `SELECT` en `roles`, `usuarios`, `ventas`, `venta_partidas`, `pagos` y `platillos`; `SELECT, INSERT` en `comprobantes`, `documento_descripciones` y `factura_cancelaciones`; y `SELECT, INSERT, UPDATE` en `facturas`. Consulte la documentación interactiva en `/docs` y el contrato en `/openapi.json`.

## Flujo de facturación y consulta

| Operación | Solicitud | Resultado |
| --- | --- | --- |
| Emitir una factura | `POST /api/facturas` con `{"ventaId":1}` | Emite una factura si la venta está pagada y sus partidas coinciden con el subtotal. Si existe un borrador, conserva su folio al emitirlo. |
| Consultar la factura de una venta | `GET /api/facturas?ventaId=1` | Devuelve la factura vinculada. Con su ID, `GET /api/facturas/{id}` devuelve las partidas. |
| Emitir un comprobante | `POST /api/comprobantes` con `{"ventaId":1,"tipo":"TICKET"}` y encabezado `Idempotency-Key` | Emite un ticket, recibo o nota. Con `pagoId`, ampara ese pago aplicado de la misma venta. |
| Consultar comprobantes de una venta | `GET /api/comprobantes?ventaId=1` | Devuelve los comprobantes asociados. `GET /api/comprobantes/{id}` devuelve el detalle por ID. |
| Cancelar una factura interna | `POST /api/facturas/{id}/cancelacion` con `{"motivo":"Error de captura"}` | Conserva la factura y registra el motivo, el usuario y la fecha de cancelación. |

Las consultas requieren un token Bearer de `ADMIN`, `CAJERO` o `CONSULTA`. La emisión y la cancelación requieren `ADMIN` o `CAJERO`.

Hay una sola factura por venta. Si se repite la emisión, la API devuelve la factura existente. Para reintentar un comprobante, envíe el mismo cuerpo y la misma `Idempotency-Key` con el mismo usuario. Si se reutiliza esa clave para cambiar el tipo o el pago de la misma venta, la API responde HTTP 409. La factura y los comprobantes conservan el vínculo por `ventaId`.
