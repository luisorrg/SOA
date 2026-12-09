import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Proveedor } from './proveedores.repositorio.js';
import { ProveedoresService } from './proveedores.service.js';

const proveedor: Proveedor = {
  id: 1,
  nombre: 'Abarrotes La Esquina',
  telefono: null,
  direccion: null,
  activo: true,
};

describe('ProveedoresService', () => {
  const repo = {
    crear: vi.fn(),
    listar: vi.fn(),
    obtener: vi.fn(),
    actualizar: vi.fn(),
    cambiarActivo: vi.fn(),
  };
  const idempotencia = { ejecutar: vi.fn(), buscar: vi.fn() };

  let servicio: ProveedoresService;

  beforeEach(() => {
    vi.clearAllMocks();
    servicio = new ProveedoresService(repo as any, idempotencia as any);
  });

  it('crea un proveedor a través de la idempotencia', async () => {
    idempotencia.ejecutar.mockImplementation(async (_llave, _operacion, _cuerpo, trabajo) => ({
      status: 201,
      body: await trabajo({} as any),
      reutilizado: false,
    }));
    repo.crear.mockResolvedValue(proveedor);

    const resultado = await servicio.crear('llave-1', {
      nombre: 'Abarrotes La Esquina',
      telefono: null,
      direccion: null,
    });

    expect(idempotencia.ejecutar).toHaveBeenCalledWith(
      'llave-1',
      'CREAR_PROVEEDOR',
      { nombre: 'Abarrotes La Esquina', telefono: null, direccion: null },
      expect.any(Function),
    );
    expect(resultado.body).toEqual(proveedor);
  });

  it('lista y envuelve la paginación', async () => {
    repo.listar.mockResolvedValue({ datos: [proveedor], total: 1 });

    await expect(servicio.listar({ pagina: 1, limite: 20, desplazamiento: 0 })).resolves.toEqual({
      datos: [proveedor],
      pagina: 1,
      limite: 20,
      total: 1,
    });
  });

  it('devuelve 404 si el proveedor no existe', async () => {
    repo.obtener.mockResolvedValue(null);
    try {
      await servicio.obtener(99);
      expect.unreachable('Debió lanzar 404');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(404);
    }
  });

  it('edita un proveedor existente', async () => {
    repo.actualizar.mockResolvedValue({ ...proveedor, nombre: 'Nuevo nombre' });
    await expect(servicio.editar(1, { nombre: 'Nuevo nombre' })).resolves.toMatchObject({ nombre: 'Nuevo nombre' });
  });

  it('cambia el estado del proveedor', async () => {
    repo.cambiarActivo.mockResolvedValue({ ...proveedor, activo: false });
    await expect(servicio.cambiarEstado(1, false)).resolves.toMatchObject({ activo: false });
  });
});
