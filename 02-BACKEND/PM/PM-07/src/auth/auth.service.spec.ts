import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import type { Pool } from 'mysql2/promise';
import { AuthService } from './auth.service.js';

describe('AuthService (PM-07)', () => {
  let mockDb: { execute: ReturnType<typeof vi.fn> };
  let authService: AuthService;
  let passwordHash: string;

  beforeAll(async () => {
    passwordHash = await bcrypt.hash('secreto123', 4);
  });

  beforeEach(() => {
    mockDb = {
      execute: vi.fn(),
    };
    authService = new AuthService(mockDb as unknown as Pool);
  });

  it('inicia sesión con credenciales válidas y devuelve token + usuario', async () => {
    mockDb.execute
      .mockResolvedValueOnce([
        [
          {
            id: 1,
            nombre: 'Ana Admin',
            usuario: 'admin',
            correo: 'admin@cocina.local',
            passwordHash,
            activo: 1,
            rolId: 1,
            rol: 'ADMIN',
            rolActivo: 1,
          },
        ],
      ])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    const res = await authService.login('admin@cocina.local', 'secreto123');

    expect(res.token).toBeTruthy();
    expect(res.usuario).toEqual({
      id: 1,
      nombre: 'Ana Admin',
      usuario: 'admin',
      correo: 'admin@cocina.local',
      rolId: 1,
      rol: 'ADMIN',
    });
    expect(mockDb.execute).toHaveBeenCalledTimes(2);
  });

  it('rechaza inicio de sesión si la contraseña es incorrecta', async () => {
    mockDb.execute.mockResolvedValueOnce([
      [
        {
          id: 1,
          nombre: 'Ana Admin',
          usuario: 'admin',
          correo: 'admin@cocina.local',
          passwordHash,
          activo: 1,
          rolId: 1,
          rol: 'ADMIN',
          rolActivo: 1,
        },
      ],
    ]);

    await expect(authService.login('admin', 'otra_clave')).rejects.toThrow(UnauthorizedException);
  });


  it('rechaza hashes de demostración sin lanzar un error interno', async () => {
    mockDb.execute.mockResolvedValueOnce([
      [
        {
          id: 1,
          nombre: 'Propietaria',
          usuario: 'propietaria',
          correo: 'propietaria@cocina.test',
          passwordHash: 'HASH_DEMO_NO_VALIDO',
          activo: 1,
          rolId: 1,
          rol: 'ADMIN',
          rolActivo: 1,
        },
      ],
    ]);

    await expect(authService.login('propietaria', 'cualquier-clave')).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza inicio de sesión de una cuenta desactivada', async () => {
    mockDb.execute.mockResolvedValueOnce([
      [
        {
          id: 2,
          nombre: 'Usuario Baja',
          usuario: 'baja',
          correo: 'baja@cocina.local',
          passwordHash,
          activo: 0,
          rolId: 2,
          rol: 'CAJERO',
          rolActivo: 1,
        },
      ],
    ]);

    await expect(authService.login('baja', 'secreto123')).rejects.toThrow(UnauthorizedException);
  });

  it('verifica un token válido y consulta el estado actual en BD', async () => {
    mockDb.execute
      .mockResolvedValueOnce([
        [
          {
            id: 1,
            nombre: 'Ana Admin',
            usuario: 'admin',
            correo: 'admin@cocina.local',
            passwordHash,
            activo: 1,
            rolId: 1,
            rol: 'ADMIN',
            rolActivo: 1,
          },
        ],
      ])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([
        [
          {
            id: 1,
            nombre: 'Ana Admin',
            usuario: 'admin',
            correo: 'admin@cocina.local',
            activo: 1,
            rolId: 1,
            rol: 'ADMIN',
            rolActivo: 1,
          },
        ],
      ]);

    const { token } = await authService.login('admin', 'secreto123');
    const verificado = await authService.verificarToken(token);

    expect(verificado.id).toBe(1);
    expect(verificado.rol).toBe('ADMIN');
  });

  it('rechaza el token después de cerrar sesión (logout)', async () => {
    mockDb.execute
      .mockResolvedValueOnce([
        [
          {
            id: 1,
            nombre: 'Ana Admin',
            usuario: 'admin',
            correo: 'admin@cocina.local',
            passwordHash,
            activo: 1,
            rolId: 1,
            rol: 'ADMIN',
            rolActivo: 1,
          },
        ],
      ])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    const { token } = await authService.login('admin', 'secreto123');
    authService.logout(token);

    await expect(authService.verificarToken(token)).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza un token válido si la cuenta fue desactivada posteriormente en BD', async () => {
    mockDb.execute
      .mockResolvedValueOnce([
        [
          {
            id: 3,
            nombre: 'Cajero',
            usuario: 'cajero1',
            correo: 'cajero1@cocina.local',
            passwordHash,
            activo: 1,
            rolId: 2,
            rol: 'CAJERO',
            rolActivo: 1,
          },
        ],
      ])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([
        [
          {
            id: 3,
            nombre: 'Cajero',
            usuario: 'cajero1',
            correo: 'cajero1@cocina.local',
            activo: 0,
            rolId: 2,
            rol: 'CAJERO',
            rolActivo: 1,
          },
        ],
      ]);

    const { token } = await authService.login('cajero1', 'secreto123');
    await expect(authService.verificarToken(token)).rejects.toThrow(UnauthorizedException);
  });
});
