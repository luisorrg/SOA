import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { RolUsuario } from '../dominio/estado-pedido.js';

/**
 * IDENTIDAD PROVISIONAL — el frontend envía el usuario de su sesión PM-07 en dos encabezados:
 *   x-usuario-id:  número de usuario (debe existir en `usuarios`: es FK del historial)
 *   x-usuario-rol: rol de PM-07 (ADMIN, CAJERO, COCINA) o el de PM-04
 *                  (ADMINISTRACION, CAJA, COCINA).
 */
export interface UsuarioActual {
  id: number;
  rol: RolUsuario;
}

/** Traduce los roles de PM-07 (migración 010) a los roles de PM-04. */
const ROLES_PM07: Record<string, RolUsuario> = {
  ADMIN: RolUsuario.ADMINISTRACION,
  CAJERO: RolUsuario.CAJA,
};

export function normalizarRol(valor: string): RolUsuario | null {
  const rol = valor.trim().toUpperCase();
  if ((Object.values(RolUsuario) as string[]).includes(rol)) return rol as RolUsuario;
  return ROLES_PM07[rol] ?? null;
}

@Injectable()
export class GuardIdentidadProvisional implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    const id = Number(req.headers['x-usuario-id']);
    const rol = normalizarRol(String(req.headers['x-usuario-rol'] ?? ''));

    if (!Number.isInteger(id) || id <= 0 || !rol) {
      throw new UnauthorizedException({
        codigo: 'NO_AUTENTICADO',
        mensaje:
          'Faltan o son inválidos los encabezados x-usuario-id / x-usuario-rol (roles: ADMIN, CAJERO, COCINA).',
      });
    }
    req.usuario = { id, rol } satisfies UsuarioActual;
    return true;
  }
}

export const Usuario = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UsuarioActual => ctx.switchToHttp().getRequest().usuario,
);
