import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard.js';

function crearContexto(rol?: string): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({
        usuario: rol ? { id: 1, rol } : undefined,
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard (PM-07)', () => {
  it('permite el acceso cuando no hay roles requeridos', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(crearContexto('CAJERO'))).toBe(true);
  });

  it('permite el acceso cuando el usuario tiene un rol autorizado', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(['ADMIN', 'CAJERO']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(crearContexto('CAJERO'))).toBe(true);
  });

  it('lanza ForbiddenException cuando el rol no está autorizado', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(['ADMIN']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() => guard.canActivate(crearContexto('COCINA'))).toThrow(ForbiddenException);
  });

  it('lanza ForbiddenException cuando no hay usuario autenticado en la petición', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(['ADMIN']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() => guard.canActivate(crearContexto(undefined))).toThrow(ForbiddenException);
  });
});
