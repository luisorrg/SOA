import { EstadoPedido as E, RolUsuario as R } from './estado-pedido.js';
import { MotivoRequeridoError, RolNoAutorizadoError, TransicionInvalidaError } from './errores.js';
import { MaquinaEstadosPedido } from './maquina-estados.js';
import { TRANSICIONES } from './transiciones.js';

describe('MaquinaEstadosPedido', () => {
  const maquina = new MaquinaEstadosPedido();

  it('acepta el flujo normal completo', () => {
    expect(() =>
      maquina.validar({ desde: E.REGISTRADO, hacia: E.EN_PREPARACION, rol: R.COCINA }),
    ).not.toThrow();
    expect(() => maquina.validar({ desde: E.EN_PREPARACION, hacia: E.LISTO, rol: R.COCINA })).not.toThrow();
    expect(() => maquina.validar({ desde: E.LISTO, hacia: E.ENTREGADO, rol: R.CAJA })).not.toThrow();
  });

  it.each([
    [E.REGISTRADO, E.LISTO],
    [E.REGISTRADO, E.ENTREGADO],
    [E.EN_PREPARACION, E.REGISTRADO],
    [E.LISTO, E.EN_PREPARACION],
    [E.ENTREGADO, E.CANCELADO],
    [E.CANCELADO, E.REGISTRADO],
    [E.REGISTRADO, E.REGISTRADO],
  ])('rechaza %s -> %s', (desde, hacia) => {
    expect(() => maquina.validar({ desde, hacia, rol: R.ADMINISTRACION, motivo: 'x' })).toThrow(
      TransicionInvalidaError,
    );
  });

  it('los estados finales no tienen salidas', () => {
    expect(maquina.siguientesEstados(E.ENTREGADO)).toHaveLength(0);
    expect(maquina.siguientesEstados(E.CANCELADO)).toHaveLength(0);
  });

  it('todo estado no final puede cancelarse', () => {
    for (const estado of Object.values(E)) {
      if (maquina.esFinal(estado)) continue;
      expect(maquina.buscarRegla(estado, E.CANCELADO)).toBeDefined();
    }
  });

  it('toda cancelación exige motivo', () => {
    for (const r of TRANSICIONES.filter((t) => t.hacia === E.CANCELADO)) {
      expect(r.requiereMotivo).toBe(true);
    }
    expect(() =>
      maquina.validar({ desde: E.REGISTRADO, hacia: E.CANCELADO, rol: R.CAJA, motivo: '   ' }),
    ).toThrow(MotivoRequeridoError);
  });

  it('valida el rol', () => {
    expect(() => maquina.validar({ desde: E.REGISTRADO, hacia: E.EN_PREPARACION, rol: R.CAJA })).toThrow(
      RolNoAutorizadoError,
    );
    expect(() =>
      maquina.validar({ desde: E.EN_PREPARACION, hacia: E.CANCELADO, rol: R.COCINA, motivo: 'x' }),
    ).toThrow(RolNoAutorizadoError);
  });

  it('filtra las acciones disponibles por rol', () => {
    const cocina = maquina.siguientesEstados(E.REGISTRADO, R.COCINA).map((r) => r.hacia);
    const caja = maquina.siguientesEstados(E.REGISTRADO, R.CAJA).map((r) => r.hacia);
    expect(cocina).toEqual([E.EN_PREPARACION]);
    expect(caja).toEqual([E.CANCELADO]);
  });

  it('la tabla no tiene transiciones duplicadas', () => {
    const claves = TRANSICIONES.map((t) => `${t.desde}>${t.hacia}`);
    expect(new Set(claves).size).toBe(claves.length);
  });
});
