import { HttpException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { IdempotenciaService } from '../comun/idempotencia.service.js';
import type { LockService } from '../comun/locks.js';
import type { Iv02Client } from '../iv02/iv02.client.js';
import type { UnidadCatalogo } from '../comun/unidades.js';
import { ComprasRepositorio } from './compras.repositorio.js';
import { ComprasService } from './compras.service.js';
import type { CompraDetalle, IngredienteFila, PartidaFila } from './compras.tipos.js';
import type { FiltrosCompras, LineaRecepcion, NuevaCompra, RecepcionCompra } from './compras.validacion.js';

async function errorDe(promesa: Promise<unknown>): Promise<HttpException> {
  try {
    await promesa;
  } catch (error) {
    if (error instanceof HttpException) return error;
    throw error;
  }
  throw new Error('Se esperaba una HttpException.');
}

const compra: NuevaCompra = {
  proveedorId: 2,
  fecha: '2026-12-04',
  notaFolio: 'NOT-1001',
  usuarioId: 1,
  partidas: [
    { ingredienteId: 10, cantidad: 5, unidad: 'l', costoUnitario: 48 },
    { ingredienteId: 13, cantidad: 2, unidad: 'kg', costoUnitario: 150 },
  ],
};

const partidaAceite: PartidaFila = {
  id: 9,
  ingredienteId: 10,
  ingrediente: 'Aceite',
  unidad: 'l',
  cantidad: '5.000',
  costoUnitario: '48.00',
  controlaCaducidad: false,
};

const partidaQueso: PartidaFila = {
  id: 10,
  ingredienteId: 13,
  ingrediente: 'Queso',
  unidad: 'kg',
  cantidad: '2.000',
  costoUnitario: '150.00',
  controlaCaducidad: true,
};

const detalleBase: CompraDetalle = {
  id: 4,
  proveedorId: 2,
  proveedor: 'Frutas y Verduras La Huerta',
  fecha: '2026-12-04',
  notaFolio: 'NOT-1001',
  estado: 'REGISTRADA',
  total: '540.00',
  totalRecibido: null,
  recibidaEn: null,
  registradoPor: 1,
  registradoPorNombre: 'Admin',
  recibidoPor: null,
  recibidoPorNombre: null,
  partidas: [
    {
      id: 9,
      ingredienteId: 10,
      ingrediente: 'Aceite',
      unidad: 'l',
      cantidad: '5.000',
      costoUnitario: '48.00',
      cantidadAceptada: null,
      cantidadRechazada: null,
      motivoRechazo: null,
      controlaCaducidad: false,
    },
    {
      id: 10,
      ingredienteId: 13,
      ingrediente: 'Queso',
      unidad: 'kg',
      cantidad: '2.000',
      costoUnitario: '150.00',
      cantidadAceptada: null,
      cantidadRechazada: null,
      motivoRechazo: null,
      controlaCaducidad: true,
    },
  ],
  lotes: [],
};

const detalleRecibido: CompraDetalle = {
  ...detalleBase,
  estado: 'RECIBIDA',
  totalRecibido: '540.00',
  recibidaEn: '2026-12-04 10:00:00.000',
  recibidoPor: 1,
  recibidoPorNombre: 'Admin',
};

const unidades = new Map<string, UnidadCatalogo>([
  ['kg', { clave: 'kg', unidadBase: 'kg', factorABase: 1 }],
  ['l', { clave: 'l', unidadBase: 'l', factorABase: 1 }],
]);

const ingredientes = new Map<number, IngredienteFila>([
  [10, { id: 10, nombre: 'Aceite', unidadBase: 'l', activo: true, controlaCaducidad: false }],
  [13, { id: 13, nombre: 'Queso', unidadBase: 'kg', activo: true, controlaCaducidad: true }],
]);

const filtros: FiltrosCompras = {
  pagina: 1,
  limite: 20,
  desplazamiento: 0,
  orden: 'fecha',
  direccion: 'desc',
};

function linea(overrides: Partial<LineaRecepcion> = {}): LineaRecepcion {
  return {
    partidaId: 9,
    cantidadAceptada: 5,
    cantidadRechazada: 0,
    motivoRechazo: null,
    fechaCaducidad: null,
    codigoLote: null,
    ...overrides,
  };
}

function recepcionTotal(): RecepcionCompra {
  return {
    usuarioId: 1,
    lineas: [
      linea(),
      linea({ partidaId: 10, cantidadAceptada: 2, fechaCaducidad: '2026-12-18' }),
    ],
  };
}

function recepcionParcial(): RecepcionCompra {
  return {
    usuarioId: 1,
    lineas: [
      linea(),
      linea({
        partidaId: 10,
        cantidadAceptada: 1.8,
        cantidadRechazada: 0.2,
        motivoRechazo: '2 piezas magulladas',
        fechaCaducidad: '2026-12-18',
      }),
    ],
  };
}

function crearMocks() {
  const repo = {
    obtenerProveedor: vi.fn(),
    obtenerUsuario: vi.fn(),
    obtenerIngredientes: vi.fn(),
    cargarUnidades: vi.fn(),
    crear: vi.fn(),
    listar: vi.fn(),
    detallePorId: vi.fn(),
    obtenerEstadoPorId: vi.fn(),
    obtenerUsuarioPorId: vi.fn(),
    contarLotesPorId: vi.fn(),
    cancelar: vi.fn(),
    partidasParaRecepcion: vi.fn(),
    bloquear: vi.fn(),
    actualizarRecepcion: vi.fn(),
  };

  const idem = {
    ejecutar: vi.fn(
      async (
        _llave: string,
        _operacion: string,
        _cuerpo: unknown,
        trabajo: (conn: never) => Promise<unknown>,
      ) => ({ status: 201, body: await trabajo({} as never), reutilizado: false }),
    ),
    buscar: vi.fn(async () => null),
  };

  const iv02 = { registrarEntradas: vi.fn(async () => undefined) };
  const locks = {
    conLockDeRecepcion: vi.fn(async (_compraId: number, fn: () => Promise<unknown>) => fn()),
  };

  const service = new ComprasService(
    repo as unknown as ComprasRepositorio,
    idem as unknown as IdempotenciaService,
    iv02 as unknown as Iv02Client,
    locks as unknown as LockService,
  );

  return { repo, idem, iv02, locks, service };
}

function prepararCreacion(repo: ReturnType<typeof crearMocks>['repo']): void {
  repo.obtenerProveedor.mockResolvedValue({ id: 2, nombre: 'Frutas y Verduras La Huerta', activo: true });
  repo.obtenerUsuario.mockResolvedValue({ id: 1, nombre: 'Admin', activo: true });
  repo.obtenerIngredientes.mockResolvedValue(ingredientes);
  repo.cargarUnidades.mockResolvedValue(unidades);
  repo.crear.mockResolvedValue(detalleBase);
}

function prepararRecepcion(repo: ReturnType<typeof crearMocks>['repo'], detalle = detalleRecibido): void {
  repo.obtenerEstadoPorId.mockResolvedValue({ id: 4, estado: 'REGISTRADA' });
  repo.obtenerUsuarioPorId.mockResolvedValue({ id: 1, nombre: 'Admin', activo: true });
  repo.partidasParaRecepcion.mockResolvedValue([partidaAceite, partidaQueso]);
  repo.bloquear.mockResolvedValue({ id: 4, estado: 'REGISTRADA' });
  repo.actualizarRecepcion.mockResolvedValue(detalle);
}

describe('ComprasService.crear', () => {
  it('crea una compra idempotente con contexto válido', async () => {
    const { repo, service } = crearMocks();
    prepararCreacion(repo);

    const resultado = await service.crear('llave-1', compra);

    expect(resultado.status).toBe(201);
    expect(resultado.body).toEqual(detalleBase);
    expect(repo.crear).toHaveBeenCalledOnce();
  });

  it('rechaza un proveedor inexistente antes de insertar', async () => {
    const { repo, service } = crearMocks();
    prepararCreacion(repo);
    repo.obtenerProveedor.mockResolvedValue(null);

    const error = await errorDe(service.crear('llave-1', compra));

    expect(error.getResponse()).toMatchObject({ codigo: 'PROVEEDOR_NO_EXISTE' });
    expect(repo.crear).not.toHaveBeenCalled();
  });
});

describe('ComprasService.listar y obtener', () => {
  it('lista con paginación', async () => {
    const { repo, service } = crearMocks();
    repo.listar.mockResolvedValue({ datos: [{ id: 4 }], total: 1 });

    const resultado = await service.listar(filtros);

    expect(resultado).toMatchObject({ pagina: 1, limite: 20, total: 1 });
  });

  it('devuelve 404 si la compra no existe', async () => {
    const { repo, service } = crearMocks();
    repo.detallePorId.mockResolvedValue(null);

    const error = await errorDe(service.obtener(99));

    expect(error.getStatus()).toBe(404);
    expect(error.getResponse()).toMatchObject({ codigo: 'COMPRA_NO_ENCONTRADA' });
  });
});

describe('ComprasService.cancelar', () => {
  it('cancela una compra REGISTRADA sin lotes', async () => {
    const { repo, service } = crearMocks();
    repo.obtenerEstadoPorId.mockResolvedValue({ id: 4, estado: 'REGISTRADA' });
    repo.obtenerUsuarioPorId.mockResolvedValue({ id: 1, nombre: 'Admin', activo: true });
    repo.contarLotesPorId.mockResolvedValue(0);
    repo.cancelar.mockResolvedValue({ ...detalleBase, estado: 'CANCELADA' });

    const resultado = await service.cancelar(4, { usuarioId: 1 });

    expect(resultado.estado).toBe('CANCELADA');
    expect(repo.cancelar).toHaveBeenCalledWith(4);
  });
});

describe('ComprasService.recibir', () => {
  it('recibe completo y actualiza con estado RECIBIDA', async () => {
    const { repo, idem, iv02, service } = crearMocks();
    prepararRecepcion(repo);

    const resultado = await service.recibir(4, 'recepcion-compra-4', recepcionTotal());

    expect(resultado.body.estado).toBe('RECIBIDA');
    expect(iv02.registrarEntradas).toHaveBeenCalledOnce();
    expect(repo.actualizarRecepcion).toHaveBeenCalledWith(
      expect.anything(),
      4,
      expect.any(Array),
      1,
      'RECIBIDA',
    );
    expect(idem.buscar).toHaveBeenCalledWith('recepcion-compra-4', 'RECEPCION_COMPRA', recepcionTotal());
  });

  it('recibe parcial y actualiza con estado RECIBIDA_PARCIAL', async () => {
    const { repo, service } = crearMocks();
    prepararRecepcion(repo, { ...detalleRecibido, estado: 'RECIBIDA_PARCIAL', totalRecibido: '522.00' });

    await service.recibir(4, 'recepcion-compra-4', recepcionParcial());

    expect(repo.actualizarRecepcion).toHaveBeenCalledWith(
      expect.anything(),
      4,
      expect.any(Array),
      1,
      'RECIBIDA_PARCIAL',
    );
  });

  it('devuelve el replay sin volver a llamar a IV-02', async () => {
    const { repo, idem, iv02, service } = crearMocks();
    prepararRecepcion(repo);
    idem.buscar.mockResolvedValue({ status: 201, body: detalleRecibido, reutilizado: true });

    const resultado = await service.recibir(4, 'recepcion-compra-4', recepcionTotal());

    expect(resultado.reutilizado).toBe(true);
    expect(resultado.body).toEqual(detalleRecibido);
    expect(iv02.registrarEntradas).not.toHaveBeenCalled();
  });

  it('rechaza una compra ya recibida', async () => {
    const { repo, iv02, service } = crearMocks();
    prepararRecepcion(repo);
    repo.obtenerEstadoPorId.mockResolvedValue({ id: 4, estado: 'RECIBIDA' });

    const error = await errorDe(service.recibir(4, 'recepcion-compra-4', recepcionTotal()));

    expect(error.getResponse()).toMatchObject({ codigo: 'COMPRA_YA_RECIBIDA' });
    expect(iv02.registrarEntradas).not.toHaveBeenCalled();
  });

  it('rechaza una compra cancelada', async () => {
    const { repo, iv02, service } = crearMocks();
    prepararRecepcion(repo);
    repo.obtenerEstadoPorId.mockResolvedValue({ id: 4, estado: 'CANCELADA' });

    const error = await errorDe(service.recibir(4, 'recepcion-compra-4', recepcionTotal()));

    expect(error.getResponse()).toMatchObject({ codigo: 'COMPRA_NO_RECIBIBLE' });
    expect(iv02.registrarEntradas).not.toHaveBeenCalled();
  });

  it('rechaza líneas incompletas antes de llamar a IV-02', async () => {
    const { repo, iv02, service } = crearMocks();
    prepararRecepcion(repo);

    const error = await errorDe(
      service.recibir(4, 'recepcion-compra-4', { usuarioId: 1, lineas: [linea()] }),
    );

    expect(error.getResponse()).toMatchObject({ codigo: 'PARTIDAS_INCOMPLETAS' });
    expect(iv02.registrarEntradas).not.toHaveBeenCalled();
  });

  it('propaga el error de IV-02 sin tocar la compra', async () => {
    const { repo, iv02, service } = crearMocks();
    prepararRecepcion(repo);
    iv02.registrarEntradas.mockRejectedValue(
      new HttpException({ codigo: 'IV02_NO_DISPONIBLE', message: 'sin conexión' }, 502),
    );

    const error = await errorDe(service.recibir(4, 'recepcion-compra-4', recepcionTotal()));

    expect(error.getStatus()).toBe(502);
    expect(repo.actualizarRecepcion).not.toHaveBeenCalled();
  });

  it('si la compra cambió de estado tras IV-02, no actualiza', async () => {
    const { repo, service } = crearMocks();
    prepararRecepcion(repo);
    repo.bloquear.mockResolvedValue({ id: 4, estado: 'RECIBIDA' });

    const error = await errorDe(service.recibir(4, 'recepcion-compra-4', recepcionTotal()));

    expect(error.getResponse()).toMatchObject({ codigo: 'COMPRA_YA_RECIBIDA' });
    expect(repo.actualizarRecepcion).not.toHaveBeenCalled();
  });
});
