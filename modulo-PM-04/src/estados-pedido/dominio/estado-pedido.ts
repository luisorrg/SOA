/**
 * Estados del ciclo de vida de un pedido.
 *
 * PROPUESTA PM-04 — pendiente de confirmar con DA-02 (ver docs/reglas-para-DA-02.md).
 * Los valores en texto se guardan tal cual en MySQL (columna VARCHAR/ENUM),
 * así que cualquier cambio aquí debe coordinarse con BD-01.
 */
export enum EstadoPedido {
  /** Pedido capturado por PM-03, aún no entra a cocina. */
  REGISTRADO = 'REGISTRADO',
  /** Cocina comenzó a prepararlo (punto candidato para descontar insumos, PM-06). */
  EN_PREPARACION = 'EN_PREPARACION',
  /** Preparado y listo para entregarse al cliente. */
  LISTO = 'LISTO',
  /** Entregado al cliente. A partir de aquí lo toma Ventas (IV-04). Estado final. */
  ENTREGADO = 'ENTREGADO',
  /** Cancelado. Estado final; siempre lleva motivo. */
  CANCELADO = 'CANCELADO',
}

/** Roles que intervienen en los cambios de estado. Deben coincidir con los de PM-07. */
export enum RolUsuario {
  ADMINISTRACION = 'ADMINISTRACION',
  CAJA = 'CAJA',
  COCINA = 'COCINA',
}
