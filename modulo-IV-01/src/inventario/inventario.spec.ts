import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { IngredientesRouter } from './ingredientes.router.js';
import { ExistenciasRouter } from './existencias.router.js';
import { LotesRouter } from './lotes.router.js';
import { diasPorVencer, lotesCalculadosSql } from './lotes.sql.js';

// Pool falso: cada execute() devuelve [rows, fields] como mysql2.
function poolCon(...respuestas: unknown[]) {
  const execute = vi.fn();
  for (const r of respuestas) execute.mockResolvedValueOnce([r, []]);
  return { execute, query: execute } as any;
}

describe('Ingredientes', () => {
  it('rechaza un ingrediente sin nombre', async () => {
    const router = new IngredientesRouter(poolCon());
    await expect(router.crear({ unidadBase: 'kg' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza una unidad base que no es kg, l o pza', async () => {
    const router = new IngredientesRouter(poolCon());
    await expect(router.crear({ nombre: 'Harina', unidadBase: 'g' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza existencia mínima negativa', async () => {
    const router = new IngredientesRouter(poolCon());
    await expect(
      router.crear({ nombre: 'Harina', unidadBase: 'kg', existenciaMinima: -1 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('devuelve 409 si el nombre ya existe', async () => {
    const db = poolCon();
    db.execute.mockRejectedValueOnce({ code: 'ER_DUP_ENTRY' });
    const router = new IngredientesRouter(db);
    await expect(router.crear({ nombre: 'Sal', unidadBase: 'kg' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('crea el ingrediente y lo devuelve con banderas booleanas', async () => {
    const db = poolCon({ insertId: 19 }, [
      { id: 19, nombre: 'Harina', unidadBase: 'kg', controlaCaducidad: 1, existenciaMinima: 2, esBebida: 0, activo: 1 },
    ]);
    const router = new IngredientesRouter(db);
    const r = await router.crear({ nombre: ' Harina ', unidadBase: 'kg', controlaCaducidad: true, existenciaMinima: 2 });
    expect(db.execute.mock.calls[0][1]).toEqual(['Harina', 'kg', 1, 2, 0]);
    expect(r).toMatchObject({ id: 19, controlaCaducidad: true, esBebida: false, activo: true });
  });

  it('no permite cambiar la unidad base si ya hay lotes en otra unidad', async () => {
    const router = new IngredientesRouter(poolCon([{ n: 2 }]));
    await expect(router.editar(4, { unidadBase: 'pza' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('desactivar un ingrediente inexistente da 404', async () => {
    const router = new IngredientesRouter(poolCon({ affectedRows: 0 }));
    await expect(router.cambiarEstado(999, { activo: false })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('cambiarEstado exige un booleano', async () => {
    const router = new IngredientesRouter(poolCon());
    await expect(router.cambiarEstado(1, {} as any)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('Existencias', () => {
  const fila = (extra: object) => ({
    ingredienteId: 13, ingrediente: 'Queso amarillo', unidad: 'kg', activo: 1, controlaCaducidad: 1, esBebida: 0,
    existenciaMinima: 1, utilizable: 1.2, porVencer: 1.2, vencido: 0.5, lotesUtilizables: 1, lotesVencidos: 1,
    proximaCaducidad: '2026-12-01', ...extra,
  });

  it('separa lo vencido del saldo utilizable y marca bajoMinimo', async () => {
    const router = new ExistenciasRouter(poolCon([fila({ utilizable: 0.8, porVencer: 0.8 })]));
    const [e] = await router.listar();
    expect(e).toMatchObject({ utilizable: 0.8, vencido: 0.5, totalFisico: 1.3, bajoMinimo: true });
  });

  it('no marca bajoMinimo cuando el utilizable alcanza el mínimo', async () => {
    const router = new ExistenciasRouter(poolCon([fila({})]));
    const [e] = await router.listar();
    expect(e.bajoMinimo).toBe(false);
  });

  it('sin existencia mínima nunca marca bajoMinimo', async () => {
    const router = new ExistenciasRouter(poolCon([fila({ existenciaMinima: null, utilizable: 0 })]));
    const [e] = await router.listar();
    expect(e.bajoMinimo).toBe(false);
  });

  it('filtra bajoMinimo y conVencidos', async () => {
    const filas = [fila({}), fila({ ingredienteId: 2, utilizable: 0 }), fila({ ingredienteId: 3, lotesVencidos: 0 })];
    const r1 = await new ExistenciasRouter(poolCon(filas)).listar(undefined, 'true');
    expect(r1.map((e) => e.ingredienteId)).toEqual([2]);
    const r2 = await new ExistenciasRouter(poolCon(filas)).listar(undefined, undefined, 'true');
    expect(r2.map((e) => e.ingredienteId)).toEqual([13, 2]);
  });

  it('valida banderas booleanas de la consulta', async () => {
    await expect(new ExistenciasRouter(poolCon()).listar('si')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('404 si el ingrediente no existe', async () => {
    await expect(new ExistenciasRouter(poolCon([])).porIngrediente(77)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('el detalle incluye los lotes con utilizable como booleano', async () => {
    const lote = { id: 7, estado: 'VENCIDO', utilizable: 0 };
    const r = await new ExistenciasRouter(poolCon([fila({})], [lote])).porIngrediente(13);
    expect(r.lotes).toEqual([{ id: 7, estado: 'VENCIDO', utilizable: false }]);
  });
});

describe('Lotes', () => {
  it('rechaza un estado desconocido', async () => {
    await expect(new LotesRouter(poolCon()).listar(undefined, 'ROTO')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza ingredienteId inválido', async () => {
    await expect(new LotesRouter(poolCon()).listar('abc')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('por defecto excluye los lotes agotados', async () => {
    const db = poolCon([]);
    await new LotesRouter(db).listar();
    expect(db.execute.mock.calls[0][0]).toContain(`<> 'AGOTADO'`);
  });

  it('filtra por estado calculado', async () => {
    const db = poolCon([]);
    await new LotesRouter(db).listar(undefined, 'vencido');
    expect(db.execute.mock.calls[0][1]).toEqual(['VENCIDO']);
  });

  it('404 si el lote no existe', async () => {
    await expect(new LotesRouter(poolCon([])).obtener(5)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('Regla de caducidad', () => {
  afterEach(() => delete process.env.DIAS_POR_VENCER);

  it('usa 3 días por defecto y respeta DIAS_POR_VENCER', () => {
    expect(diasPorVencer()).toBe(3);
    process.env.DIAS_POR_VENCER = '5';
    expect(diasPorVencer()).toBe(5);
    expect(lotesCalculadosSql()).toContain('INTERVAL 5 DAY');
  });

  it('ignora valores inválidos en DIAS_POR_VENCER', () => {
    process.env.DIAS_POR_VENCER = '1; DROP TABLE lotes';
    expect(diasPorVencer()).toBe(3);
  });
});
