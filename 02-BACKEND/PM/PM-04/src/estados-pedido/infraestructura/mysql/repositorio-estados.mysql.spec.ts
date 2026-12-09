import { EstadoPedido as E, RolUsuario as R } from '../../dominio/estado-pedido.js';
import { normalizarRol } from '../../auth/usuario-actual.js';
import { RepositorioEstadosPedidoMysql, estadoDesdeBd, estadoHaciaBd } from './repositorio-estados.mysql.js';

describe('RepositorioEstadosPedidoMysql', () => {
  const filaHistorial = {
    id: 7,
    pedido_id: 1,
    estado_anterior: 'PENDIENTE',
    estado_nuevo: 'EN_PREPARACION',
    motivo: null,
    usuario_id: 3,
    fecha: new Date('2026-12-01T12:00:00Z'),
    cambios: '{"rolUsuario":"COCINA","claveIdempotencia":"clave-123"}',
  };

  it('traduce PENDIENTE de la base al estado REGISTRADO del dominio y viceversa', () => {
    expect(estadoDesdeBd('PENDIENTE')).toBe(E.REGISTRADO);
    expect(estadoDesdeBd('LISTO')).toBe(E.LISTO);
    expect(estadoHaciaBd(E.REGISTRADO)).toBe('PENDIENTE');
    expect(estadoHaciaBd(E.CANCELADO)).toBe('CANCELADO');
  });

  it('acepta los roles de PM-07', () => {
    expect(normalizarRol('ADMIN')).toBe(R.ADMINISTRACION);
    expect(normalizarRol('cajero')).toBe(R.CAJA);
    expect(normalizarRol('COCINA')).toBe(R.COCINA);
    expect(normalizarRol('CONSULTA')).toBeNull();
  });

  it('lee el pedido con su estado traducido', async () => {
    const db = { execute: vi.fn().mockResolvedValue([[{ id: 1, estado: 'PENDIENTE', actualizado_en: new Date() }]]) };
    const repo = new RepositorioEstadosPedidoMysql(db as never);
    await expect(repo.obtenerPedido(1)).resolves.toMatchObject({ id: 1, estado: E.REGISTRADO });
  });

  it('registra la transición y el historial en una sola transacción', async () => {
    const conn = {
      beginTransaction: vi.fn(),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
      execute: vi
        .fn()
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([{ insertId: 7 }])
        .mockResolvedValueOnce([[filaHistorial]]),
    };
    const db = { getConnection: vi.fn().mockResolvedValue(conn) };
    const repo = new RepositorioEstadosPedidoMysql(db as never);

    const registro = await repo.registrarTransicion({
      pedidoId: 1,
      estadoAnterior: E.REGISTRADO,
      estadoNuevo: E.EN_PREPARACION,
      motivo: null,
      usuarioId: 3,
      rolUsuario: R.COCINA,
      claveIdempotencia: 'clave-123',
    });

    expect(conn.execute.mock.calls[0][1]).toEqual(['EN_PREPARACION', 1, 'PENDIENTE']);
    expect(conn.execute.mock.calls[1][1][1]).toBe('PENDIENTE');
    expect(conn.commit).toHaveBeenCalled();
    expect(conn.release).toHaveBeenCalled();
    expect(registro).toMatchObject({
      id: 7,
      estadoAnterior: E.REGISTRADO,
      estadoNuevo: E.EN_PREPARACION,
      rolUsuario: R.COCINA,
      claveIdempotencia: 'clave-123',
    });
  });

  it('devuelve null y no escribe historial si otro usuario cambió el estado antes', async () => {
    const conn = {
      beginTransaction: vi.fn(),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
      execute: vi.fn().mockResolvedValueOnce([{ affectedRows: 0 }]),
    };
    const db = { getConnection: vi.fn().mockResolvedValue(conn) };
    const repo = new RepositorioEstadosPedidoMysql(db as never);

    await expect(
      repo.registrarTransicion({
        pedidoId: 1,
        estadoAnterior: E.REGISTRADO,
        estadoNuevo: E.EN_PREPARACION,
        motivo: null,
        usuarioId: 3,
        rolUsuario: R.COCINA,
        claveIdempotencia: null,
      }),
    ).resolves.toBeNull();
    expect(conn.execute).toHaveBeenCalledTimes(1);
    expect(conn.rollback).toHaveBeenCalled();
  });

  it('encuentra un reintento por su clave de idempotencia', async () => {
    const db = { execute: vi.fn().mockResolvedValue([[filaHistorial]]) };
    const repo = new RepositorioEstadosPedidoMysql(db as never);
    await expect(repo.buscarPorClaveIdempotencia(1, 'clave-123')).resolves.toMatchObject({ id: 7 });
    expect(db.execute.mock.calls[0][1]).toEqual([1, 'clave-123']);
  });
});
