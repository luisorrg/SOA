import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PlatillosRouter } from './platillos.router.js';

describe('PlatillosRouter', () => {
  let db: { execute: ReturnType<typeof vi.fn>; getConnection: ReturnType<typeof vi.fn> };
  let conn: {
    execute: ReturnType<typeof vi.fn>;
    beginTransaction: ReturnType<typeof vi.fn>;
    commit: ReturnType<typeof vi.fn>;
    rollback: ReturnType<typeof vi.fn>;
    release: ReturnType<typeof vi.fn>;
  };
  let router: PlatillosRouter;
  const body = { nombre: 'Taco', tipo: 'GUISO' as const, precio: 25 };

  beforeEach(() => {
    conn = {
      execute: vi.fn(),
      beginTransaction: vi.fn(),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    };
    db = { execute: vi.fn(), getConnection: vi.fn().mockResolvedValue(conn) };
    router = new PlatillosRouter(db as never);
  });

  it('crea platillo activo y disponible', async () => {
    db.execute.mockResolvedValueOnce([{ insertId: 8 }]).mockResolvedValueOnce([[{ id: 8, ...body, activo: 1, disponible: 1 }]]);
    await expect(router.crear(body)).resolves.toMatchObject({ id: 8, activo: 1, disponible: 1 });
    expect(db.execute.mock.calls[0][1]).toEqual(['Taco', 'GUISO', 25, null, null, 1]);
  });

  it('puede crear un platillo agotado', async () => {
    db.execute.mockResolvedValueOnce([{ insertId: 8 }]).mockResolvedValueOnce([[{ id: 8, ...body, activo: 1, disponible: 0 }]]);
    await expect(router.crear({ ...body, disponible: false })).resolves.toMatchObject({ disponible: 0 });
    expect(db.execute.mock.calls[0][1][5]).toBe(0);
  });

  it('rechaza disponible que no sea booleano al crear', async () => {
    await expect(router.crear({ ...body, disponible: 'no' as never })).rejects.toBeInstanceOf(BadRequestException);
    expect(db.execute).not.toHaveBeenCalled();
  });

  it.each([[19.99], [45.99], [0.07], [25.1], [99.95]])(
    'acepta el precio válido %s con dos decimales',
    async (precio) => {
      db.execute.mockResolvedValueOnce([{ insertId: 9 }]).mockResolvedValueOnce([[{ id: 9, ...body, precio, activo: 1, disponible: 1 }]]);
      await expect(router.crear({ ...body, precio })).resolves.toMatchObject({ precio });
      expect(db.execute.mock.calls[0][1][2]).toBe(precio);
    },
  );

  it.each([[19.999], [0.001], [10.555]])('rechaza el precio %s con más de dos decimales', async (precio) => {
    await expect(router.crear({ ...body, precio })).rejects.toBeInstanceOf(BadRequestException);
    expect(db.execute).not.toHaveBeenCalled();
  });

  it('rechaza un precio que excede DECIMAL(10,2)', async () => {
    await expect(router.crear({ ...body, precio: 100_000_000 })).rejects.toBeInstanceOf(BadRequestException);
    expect(db.execute).not.toHaveBeenCalled();
  });

  it.each([0, -1])('rechaza precio %s', async (precio) => {
    await expect(router.crear({ ...body, precio })).rejects.toBeInstanceOf(BadRequestException);
    expect(db.execute).not.toHaveBeenCalled();
  });

  it.each(['', '   '])('rechaza nombre vacío', async (nombre) => {
    await expect(router.crear({ ...body, nombre })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza tipo fuera del enum', async () => {
    await expect(router.crear({ ...body, tipo: 'POSTRE' as never })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('solo permite ingrediente en bebida', async () => {
    await expect(router.crear({ ...body, ingrediente_id: 2 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('traduce nombre duplicado a conflicto', async () => {
    db.execute.mockRejectedValueOnce({ code: 'ER_DUP_ENTRY' });
    await expect(router.crear(body)).rejects.toBeInstanceOf(ConflictException);
  });

  it('traduce ingrediente inexistente a error de solicitud', async () => {
    db.execute.mockRejectedValueOnce({ code: 'ER_NO_REFERENCED_ROW_2' });
    await expect(router.crear({ nombre: 'Agua', tipo: 'BEBIDA', precio: 10, ingrediente_id: 9 }))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('edita datos sin modificar estado activo ni precios históricos', async () => {
    db.execute.mockResolvedValueOnce([{ affectedRows: 1 }]).mockResolvedValueOnce([[{ id: 8, nombre: 'Taco nuevo', precio: 30, activo: 1 }]]);
    await expect(router.editar(8, { ...body, nombre: 'Taco nuevo', precio: 30 }))
      .resolves.toMatchObject({ nombre: 'Taco nuevo', activo: 1 });
    const sql = db.execute.mock.calls[0][0] as string;
    expect(sql).not.toMatch(/pedidos_partidas/i);
    expect(sql.slice(sql.indexOf('SET'), sql.indexOf('WHERE'))).not.toMatch(/activo/i);
    expect(db.execute.mock.calls[0][1][5]).toBeNull();
  });

  it('permite editar precio y disponibilidad en la misma petición', async () => {
    db.execute.mockResolvedValueOnce([{ affectedRows: 1 }]).mockResolvedValueOnce([[{ id: 8, ...body, precio: 19.99, disponible: 0, activo: 1 }]]);
    await expect(router.editar(8, { ...body, precio: 19.99, disponible: false }))
      .resolves.toMatchObject({ precio: 19.99, disponible: 0 });
    expect(db.execute.mock.calls[0][1][5]).toBe(0);
  });

  it('no permite editar un platillo desactivado', async () => {
    db.execute.mockResolvedValueOnce([{ affectedRows: 0 }]).mockResolvedValueOnce([[{ activo: 0 }]]);
    await expect(router.editar(8, body)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('lista solo activos por defecto y permite solicitar inactivos', async () => {
    db.execute.mockResolvedValueOnce([[]]);
    await router.listar();
    expect(db.execute.mock.calls[0][1]).toEqual([1]);
    db.execute.mockResolvedValueOnce([[]]);
    await router.listar(undefined, undefined, 'false');
    expect(db.execute.mock.calls[1][1]).toEqual([0]);
  });

  it('valida filtros booleanos', async () => {
    await expect(router.listar(undefined, 'tal_vez')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('soloVendibles exige activo = 1 y disponible = 1', async () => {
    db.execute.mockResolvedValueOnce([[]]);
    await router.listar(undefined, undefined, undefined, 'true');
    const sql = db.execute.mock.calls[0][0] as string;
    expect(sql).toContain('disponible = ?');
    expect(sql).toContain('activo = ?');
    expect(db.execute.mock.calls[0][1]).toEqual([1, 1]);
  });

  it('rechaza soloVendibles incompatible con disponible=false o activo=false', async () => {
    await expect(router.listar(undefined, 'false', undefined, 'true'))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(router.listar(undefined, undefined, 'false', 'true'))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(db.execute).not.toHaveBeenCalled();
  });

  it('consulta por id incluyendo inactivos y responde 404 si no existe', async () => {
    db.execute.mockResolvedValueOnce([[]]);
    await expect(router.obtener(99)).rejects.toBeInstanceOf(NotFoundException);

    db.execute.mockResolvedValueOnce([[{ id: 8, activo: 0, disponible: 0 }]]);
    await expect(router.obtener(8)).resolves.toMatchObject({ id: 8, activo: 0 });
    const sql = db.execute.mock.calls[1][0] as string;
    expect(sql.slice(sql.indexOf('WHERE'))).not.toMatch(/activo/i);
  });

  it('solo cambia disponibilidad para activo', async () => {
    db.execute.mockResolvedValueOnce([{ affectedRows: 1 }]).mockResolvedValueOnce([[{ id: 8, disponible: 0 }]]);
    await expect(router.cambiarDisponibilidad(8, { disponible: false })).resolves.toMatchObject({ disponible: 0 });
    expect(db.execute.mock.calls[0][0]).toContain('WHERE id = ? AND activo = 1');
  });

  it('acepta disponibilidad igual a la actual aunque MySQL reporte cero cambios', async () => {
    db.execute.mockResolvedValueOnce([{ affectedRows: 0 }]).mockResolvedValueOnce([[{ id: 8, activo: 1 }]])
      .mockResolvedValueOnce([[{ id: 8, disponible: 1 }]]);
    await expect(router.cambiarDisponibilidad(8, { disponible: true })).resolves.toMatchObject({ disponible: 1 });
  });

  it('rechaza una disponibilidad que no sea boolean', async () => {
    await expect(router.cambiarDisponibilidad(8, { disponible: 'false' as never })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('desactiva lógicamente sin borrar el registro', async () => {
    db.execute.mockResolvedValueOnce([{ affectedRows: 1 }]).mockResolvedValueOnce([[{ id: 8, activo: 0, disponible: 0 }]]);
    await expect(router.desactivar(8)).resolves.toMatchObject({ activo: 0, disponible: 0 });
    expect(db.execute.mock.calls[0][0]).toContain('SET activo = 0, disponible = 0');
    expect(db.execute.mock.calls[0][0]).not.toMatch(/DELETE/i);
  });

  it('responde 404 al desactivar un ID inexistente', async () => {
    db.execute.mockResolvedValueOnce([{ affectedRows: 0 }]).mockResolvedValueOnce([[]]);
    await expect(router.desactivar(999)).rejects.toBeInstanceOf(NotFoundException);
  });

  describe('reactivación', () => {
    it('reactiva un platillo desactivado y lo deja disponible', async () => {
      db.execute
        .mockResolvedValueOnce([[{ id: 8, activo: 0 }]])
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([[{ id: 8, activo: 1, disponible: 1 }]]);
      await expect(router.reactivar(8, {})).resolves.toMatchObject({ activo: 1, disponible: 1 });
      expect(db.execute.mock.calls[1][1]).toEqual([1, 8]);
    });

    it('reactiva como agotado si se pide disponible=false', async () => {
      db.execute
        .mockResolvedValueOnce([[{ id: 8, activo: 0 }]])
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([[{ id: 8, activo: 1, disponible: 0 }]]);
      await expect(router.reactivar(8, { disponible: false })).resolves.toMatchObject({ disponible: 0 });
      expect(db.execute.mock.calls[1][1]).toEqual([0, 8]);
    });

    it('no escribe si el platillo ya está activo', async () => {
      db.execute
        .mockResolvedValueOnce([[{ id: 8, activo: 1 }]])
        .mockResolvedValueOnce([[{ id: 8, activo: 1, disponible: 1 }]]);
      await expect(router.reactivar(8, {})).resolves.toMatchObject({ activo: 1 });
      expect(db.execute).toHaveBeenCalledTimes(2);
    });

    it('responde 404 al reactivar un ID inexistente', async () => {
      db.execute.mockResolvedValueOnce([[]]);
      await expect(router.reactivar(999, {})).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rechaza una disponibilidad que no sea boolean', async () => {
      await expect(router.reactivar(8, { disponible: 'sí' as never })).rejects.toBeInstanceOf(BadRequestException);
      expect(db.execute).not.toHaveBeenCalled();
    });
  });

  describe('componentes de combo', () => {
    const combo = { id: 8, tipo: 'COMBO', activo: 1 };

    it('lista los componentes con su cantidad', async () => {
      const filas = [{ platillo_id: 2, nombre: 'Taco', tipo: 'GUISO', precio: 25, cantidad: 2 }];
      db.execute.mockResolvedValueOnce([[combo]]).mockResolvedValueOnce([filas]);
      await expect(router.listarComponentes(8)).resolves.toEqual(filas);
    });

    it('rechaza componentes de un platillo que no es combo', async () => {
      db.execute.mockResolvedValueOnce([[{ id: 8, tipo: 'GUISO', activo: 1 }]]);
      await expect(router.listarComponentes(8)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('responde 404 si el platillo no existe', async () => {
      db.execute.mockResolvedValueOnce([[]]);
      await expect(router.listarComponentes(99)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('reemplaza los componentes de un combo en una transacción', async () => {
      db.execute
        .mockResolvedValueOnce([[combo]])
        .mockResolvedValueOnce([[
          { id: 2, tipo: 'GUISO', activo: 1 },
          { id: 3, tipo: 'BEBIDA', activo: 1 },
        ]])
        .mockResolvedValueOnce([[combo]])
        .mockResolvedValueOnce([[
          { platillo_id: 2, nombre: 'Taco', cantidad: 2 },
          { platillo_id: 3, nombre: 'Agua', cantidad: 1 },
        ]]);

      await expect(
        router.reemplazarComponentes(8, {
          componentes: [{ platilloId: 2, cantidad: 2 }, { platilloId: 3 }],
        }),
      ).resolves.toHaveLength(2);

      expect(conn.execute.mock.calls[0]).toEqual(['DELETE FROM combo_componentes WHERE combo_id = ?', [8]]);
      expect(conn.execute.mock.calls[1][1]).toEqual([8, 2, 2]);
      expect(conn.execute.mock.calls[2][1]).toEqual([8, 3, 1]);
      expect(conn.commit).toHaveBeenCalled();
      expect(conn.release).toHaveBeenCalled();
    });

    it('permite vaciar los componentes', async () => {
      db.execute
        .mockResolvedValueOnce([[combo]])
        .mockResolvedValueOnce([[combo]])
        .mockResolvedValueOnce([[]]);

      await expect(router.reemplazarComponentes(8, { componentes: [] })).resolves.toEqual([]);
      expect(conn.execute).toHaveBeenCalledTimes(1);
      expect(conn.commit).toHaveBeenCalled();
    });

    it('revierte la transacción si falla una inserción', async () => {
      db.execute.mockResolvedValueOnce([[combo]]).mockResolvedValueOnce([[{ id: 2, tipo: 'GUISO', activo: 1 }]]);
      conn.execute.mockResolvedValueOnce([{}]).mockRejectedValueOnce({ code: 'ER_NO_REFERENCED_ROW_2' });

      await expect(
        router.reemplazarComponentes(8, { componentes: [{ platilloId: 2 }] }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(conn.rollback).toHaveBeenCalled();
      expect(conn.release).toHaveBeenCalled();
    });

    it('no permite que un combo se contenga a sí mismo', async () => {
      db.execute.mockResolvedValueOnce([[combo]]);
      await expect(
        router.reemplazarComponentes(8, { componentes: [{ platilloId: 8 }] }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(db.getConnection).not.toHaveBeenCalled();
    });

    it('no permite platillos repetidos', async () => {
      db.execute.mockResolvedValueOnce([[combo]]);
      await expect(
        router.reemplazarComponentes(8, {
          componentes: [{ platilloId: 2 }, { platilloId: 2 }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rechaza componentes inexistentes', async () => {
      db.execute.mockResolvedValueOnce([[combo]]).mockResolvedValueOnce([[]]);
      await expect(
        router.reemplazarComponentes(8, { componentes: [{ platilloId: 99 }] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rechaza componentes desactivados', async () => {
      db.execute.mockResolvedValueOnce([[combo]]).mockResolvedValueOnce([[{ id: 2, tipo: 'GUISO', activo: 0 }]]);
      await expect(
        router.reemplazarComponentes(8, { componentes: [{ platilloId: 2 }] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rechaza anidar un combo dentro de otro', async () => {
      db.execute.mockResolvedValueOnce([[combo]]).mockResolvedValueOnce([[{ id: 2, tipo: 'COMBO', activo: 1 }]]);
      await expect(
        router.reemplazarComponentes(8, { componentes: [{ platilloId: 2 }] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('no permite editar los componentes de un combo desactivado', async () => {
      db.execute.mockResolvedValueOnce([[{ ...combo, activo: 0 }]]);
      await expect(
        router.reemplazarComponentes(8, { componentes: [{ platilloId: 2 }] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rechaza un body sin arreglo de componentes', async () => {
      db.execute.mockResolvedValueOnce([[combo]]);
      await expect(
        router.reemplazarComponentes(8, {}),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rechaza cantidades no enteras o menores a uno', async () => {
      db.execute.mockResolvedValueOnce([[combo]]);
      await expect(
        router.reemplazarComponentes(8, { componentes: [{ platilloId: 2, cantidad: 0 }] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
