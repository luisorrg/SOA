import { EstadoPedido, RolUsuario } from './estado-pedido.js';
import { MotivoRequeridoError, RolNoAutorizadoError, TransicionInvalidaError } from './errores.js';
import { ESTADOS_FINALES, ReglaTransicion, TRANSICIONES } from './transiciones.js';

/**
 * Lógica pura de la máquina de estados: sin base de datos ni HTTP,
 * para poder probarla de forma aislada.
 */
export class MaquinaEstadosPedido {
  constructor(private readonly reglas: readonly ReglaTransicion[] = TRANSICIONES) {}

  buscarRegla(desde: EstadoPedido, hacia: EstadoPedido): ReglaTransicion | undefined {
    return this.reglas.find((r) => r.desde === desde && r.hacia === hacia);
  }

  /** Estados a los que se puede pasar desde `desde`; si se indica rol, filtra por permiso. */
  siguientesEstados(desde: EstadoPedido, rol?: RolUsuario): ReglaTransicion[] {
    return this.reglas.filter((r) => r.desde === desde && (!rol || r.roles.includes(rol)));
  }

  esFinal(estado: EstadoPedido): boolean {
    return ESTADOS_FINALES.includes(estado);
  }

  /**
   * Valida una transición completa. Devuelve la regla aplicada o lanza el error de negocio.
   * Orden de validación: existencia de la transición -> rol -> motivo.
   */
  validar(params: {
    desde: EstadoPedido;
    hacia: EstadoPedido;
    rol: RolUsuario;
    motivo?: string | null;
  }): ReglaTransicion {
    const { desde, hacia, rol, motivo } = params;
    const regla = this.buscarRegla(desde, hacia);
    if (!regla) {
      throw new TransicionInvalidaError(
        desde,
        hacia,
        this.siguientesEstados(desde).map((r) => r.hacia),
      );
    }
    if (!regla.roles.includes(rol)) {
      throw new RolNoAutorizadoError(rol, desde, hacia, regla.roles);
    }
    if (regla.requiereMotivo && !motivo?.trim()) {
      throw new MotivoRequeridoError(hacia);
    }
    return regla;
  }
}
