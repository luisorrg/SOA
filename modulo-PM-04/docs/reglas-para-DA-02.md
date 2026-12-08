# PM-04 · Reglas de estados del pedido — propuesta para validar con DA-02

**Responsable:** Karla Verdugo (PM-04) · **Valida:** Jonas Valdez (DA-02) · **Afecta a:** PM-03, PM-06, IV-04, FE-02, BD-01, QA-01

Esta es la propuesta implementada hoy. Todo vive en `src/estados-pedido/dominio/transiciones.ts`,
así que cualquier cambio que se acuerde con el cliente se aplica editando esa tabla.

## Diagrama

```mermaid
stateDiagram-v2
    [*] --> REGISTRADO : PM-03 crea el pedido
    REGISTRADO --> EN_PREPARACION : Cocina / Admin
    EN_PREPARACION --> LISTO : Cocina / Admin
    LISTO --> ENTREGADO : Caja / Admin
    REGISTRADO --> CANCELADO : Caja / Admin + motivo
    EN_PREPARACION --> CANCELADO : Solo Admin + motivo (afecta inventario)
    LISTO --> CANCELADO : Solo Admin + motivo (afecta inventario)
    ENTREGADO --> [*]
    CANCELADO --> [*]
```

## Tabla de transiciones

| Desde | Hacia | Roles | Motivo | Efecto en inventario |
|---|---|---|---|---|
| REGISTRADO | EN_PREPARACION | COCINA, ADMINISTRACION | No | Punto candidato para descontar insumos (PM-06) |
| EN_PREPARACION | LISTO | COCINA, ADMINISTRACION | No | — |
| LISTO | ENTREGADO | CAJA, ADMINISTRACION | No | Punto candidato para generar la venta (IV-04) |
| REGISTRADO | CANCELADO | CAJA, ADMINISTRACION | **Sí** | Ninguno |
| EN_PREPARACION | CANCELADO | ADMINISTRACION | **Sí** | Se avisa (`afectaInventario: true`) |
| LISTO | CANCELADO | ADMINISTRACION | **Sí** | Se avisa (`afectaInventario: true`) |

Cualquier otra combinación se rechaza (`422 TRANSICION_INVALIDA`). ENTREGADO y CANCELADO son finales.

## Decisiones pendientes con el cliente

1. **¿Los estados son estos cinco?** ¿Hace falta algo como "EN_ESPERA" o "PARA_LLEVAR"? ¿El pago es un estado del pedido o solo de la venta (IV-04)? *Propuesta: el pago vive en Ventas.*
2. **¿En qué momento se descuentan los ingredientes?** Al pasar a EN_PREPARACION o al registrar la preparación en PM-06. Define a quién escucha PM-06. *(Tema "Pedidos, preparación y venta" de la hoja Requisitos.)*
3. **Cancelación después de preparar:** ¿se registra como merma, se regresa al inventario o depende del caso? PM-04 solo avisa; la decisión la aplican PM-06/IV-02.
4. **Cancelación después de entregar o cobrar:** hoy no se permite desde aquí. ¿La maneja Ventas (IV-04) como devolución o cancelación de venta?
5. **¿Quién puede cancelar?** Propuesta: Caja antes de preparar; solo Administración después. Confirmar con los actores reales (DA-01).
6. **Roles:** se usan ADMINISTRACION, CAJA y COCINA. Deben coincidir exactamente con los que defina PM-07. ¿Hay "mesero" o "almacén" que intervengan en pedidos?
7. **¿Se puede regresar un estado?** (p. ej. LISTO -> EN_PREPARACION si el platillo salió mal). Hoy no.
8. **¿Debe registrarse en el historial la creación del pedido (`null -> REGISTRADO`)?** Si sí, PM-03 tendría que llamar a este servicio o insertar el primer registro.
