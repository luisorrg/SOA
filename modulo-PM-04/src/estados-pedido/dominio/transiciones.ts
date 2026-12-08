import { EstadoPedido, RolUsuario } from './estado-pedido.js';

/**
 * Regla de una transición permitida.
 * Si una pareja (desde -> hacia) no aparece en TRANSICIONES, la transición es inválida.
 */
export interface ReglaTransicion {
  desde: EstadoPedido;
  hacia: EstadoPedido;
  /** Roles autorizados para ejecutarla. */
  roles: readonly RolUsuario[];
  /** Si la transición exige capturar un motivo (siempre en cancelaciones). */
  requiereMotivo: boolean;
  /**
   * Marca cancelaciones posteriores al descuento de insumos: el evento emitido
   * avisa a PM-06 / IV-02 para que decidan si se registra merma o se revierte.
   */
  afectaInventario?: boolean;
  descripcion: string;
}

const { ADMINISTRACION, CAJA, COCINA } = RolUsuario;
const E = EstadoPedido;

/**
 * TABLA ÚNICA DE REGLAS — PROPUESTA PENDIENTE DE APROBACIÓN DE DA-02.
 * Para ajustar el flujo tras la reunión con el cliente basta con editar esta lista;
 * el servicio, la API y las pruebas se apoyan en ella.
 */
export const TRANSICIONES: readonly ReglaTransicion[] = [
  // Flujo normal
  {
    desde: E.REGISTRADO,
    hacia: E.EN_PREPARACION,
    roles: [COCINA, ADMINISTRACION],
    requiereMotivo: false,
    descripcion: 'Cocina toma el pedido',
  },
  {
    desde: E.EN_PREPARACION,
    hacia: E.LISTO,
    roles: [COCINA, ADMINISTRACION],
    requiereMotivo: false,
    descripcion: 'Cocina termina la preparación',
  },
  {
    desde: E.LISTO,
    hacia: E.ENTREGADO,
    roles: [CAJA, ADMINISTRACION],
    requiereMotivo: false,
    descripcion: 'Se entrega al cliente',
  },

  // Cancelaciones
  {
    desde: E.REGISTRADO,
    hacia: E.CANCELADO,
    roles: [CAJA, ADMINISTRACION],
    requiereMotivo: true,
    descripcion: 'Cancelación antes de preparar (sin efecto en inventario)',
  },
  {
    desde: E.EN_PREPARACION,
    hacia: E.CANCELADO,
    roles: [ADMINISTRACION],
    requiereMotivo: true,
    afectaInventario: true,
    descripcion: 'Cancelación durante la preparación (solo administración)',
  },
  {
    desde: E.LISTO,
    hacia: E.CANCELADO,
    roles: [ADMINISTRACION],
    requiereMotivo: true,
    afectaInventario: true,
    descripcion: 'Cancelación con el platillo ya preparado (solo administración)',
  },
];

export const ESTADOS_FINALES: readonly EstadoPedido[] = [E.ENTREGADO, E.CANCELADO];
