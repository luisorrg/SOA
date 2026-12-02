import {
  asignarFefo,
  cabeEnTresDecimales,
  convertirCantidad,
  esFechaISO,
  estadoCalculado,
  esUtilizable,
  folioOrigen,
  sumarDias,
  type UnidadCatalogo,
} from './reglas.js';

const catalogo = new Map<string, UnidadCatalogo>([
  ['kg', { clave: 'kg', unidadBase: 'kg', factorABase: 1 }],
  ['g', { clave: 'g', unidadBase: 'kg', factorABase: 0.001 }],
  ['l', { clave: 'l', unidadBase: 'l', factorABase: 1 }],
  ['ml', { clave: 'ml', unidadBase: 'l', factorABase: 0.001 }],
]);

describe('estadoCalculado (regla de caducidad)', () => {
  const hoy = '2026-12-01';

  it('sin saldo es AGOTADO aunque esté vencido', () => {
    expect(estadoCalculado('2026-11-01', 0, hoy, 3)).toBe('AGOTADO');
  });
  it('sin fecha de caducidad siempre es UTILIZABLE', () => {
    expect(estadoCalculado(null, 5000, hoy, 3)).toBe('UTILIZABLE');
  });
  it('el día de la fecha todavía sirve (POR_VENCER)', () => {
    expect(estadoCalculado('2026-12-01', 1200, hoy, 3)).toBe('POR_VENCER');
  });
  it('un día antes de hoy ya está VENCIDO', () => {
    expect(estadoCalculado('2026-11-30', 500, hoy, 3)).toBe('VENCIDO');
  });
  it('dentro de la ventana de días es POR_VENCER y fuera es UTILIZABLE', () => {
    expect(estadoCalculado('2026-12-04', 500, hoy, 3)).toBe('POR_VENCER');
    expect(estadoCalculado('2026-12-05', 500, hoy, 3)).toBe('UTILIZABLE');
  });
  it('solo UTILIZABLE y POR_VENCER se pueden consumir', () => {
    expect(esUtilizable('UTILIZABLE')).toBe(true);
    expect(esUtilizable('POR_VENCER')).toBe(true);
    expect(esUtilizable('VENCIDO')).toBe(false);
    expect(esUtilizable('AGOTADO')).toBe(false);
  });
});

describe('fechas', () => {
  it('suma días cruzando mes y año', () => {
    expect(sumarDias('2026-12-30', 3)).toBe('2027-01-02');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('rechaza fechas que no existen', () => {
    expect(esFechaISO('2026-02-30')).toBe(false);
    expect(esFechaISO('2026-2-3')).toBe(false);
    expect(esFechaISO('2026-12-01')).toBe(true);
  });
});

describe('cantidades', () => {
  it('acepta hasta 3 decimales', () => {
    expect(cabeEnTresDecimales(0.15)).toBe(true);
    expect(cabeEnTresDecimales(1.2345)).toBe(false);
  });
  it('convierte gramos a kilos', () => {
    expect(convertirCantidad(150, 'g', 'kg', catalogo)).toEqual({ cantidadMil: 150, factor: 0.001 });
  });
  it('sin unidad asume la unidad base', () => {
    expect(convertirCantidad(1.5, null, 'kg', catalogo)).toEqual({ cantidadMil: 1500, factor: 1 });
  });
  it('rechaza unidades de otra magnitud', () => {
    const r = convertirCantidad(1, 'ml', 'kg', catalogo);
    expect('error' in r).toBe(true);
  });
  it('rechaza unidades desconocidas', () => {
    expect('error' in convertirCantidad(1, 'galon', 'l', catalogo)).toBe(true);
  });
  it('rechaza lo que no cabe en 3 decimales de la unidad base', () => {
    // 0.5 g = 0.0005 kg
    expect('error' in convertirCantidad(0.5, 'g', 'kg', catalogo)).toBe(true);
  });
});

describe('asignarFefo', () => {
  const lotes = [
    { id: 1, saldoMil: 500 },
    { id: 2, saldoMil: 8000 },
  ];

  it('toma todo del primer lote y completa con el siguiente', () => {
    const r = asignarFefo(lotes, 700);
    expect(r.asignaciones).toEqual([
      { loteId: 1, cantidadMil: 500 },
      { loteId: 2, cantidadMil: 200 },
    ]);
    expect(r.faltanteMil).toBe(0);
  });
  it('si alcanza con el primer lote no toca el segundo', () => {
    expect(asignarFefo(lotes, 300).asignaciones).toEqual([{ loteId: 1, cantidadMil: 300 }]);
  });
  it('reporta el faltante cuando no alcanza', () => {
    const r = asignarFefo(lotes, 9000);
    expect(r.faltanteMil).toBe(500);
  });
  it('ignora lotes sin saldo', () => {
    expect(asignarFefo([{ id: 9, saldoMil: 0 }, ...lotes], 100).asignaciones).toEqual([{ loteId: 1, cantidadMil: 100 }]);
  });
});

describe('folioOrigen', () => {
  it('arma PREFIJO-YYYYMMDD-NNNN', () => {
    expect(folioOrigen('M', '2026-12-01', 3)).toBe('M-20261201-0003');
  });
});
