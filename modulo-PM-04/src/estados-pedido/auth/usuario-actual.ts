import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { RolUsuario } from '../dominio/estado-pedido.js';

/**
 * IDENTIDAD PROVISIONAL — reemplazar al integrar el servicio de usuarios de PM-07.
 *
 * Mientras tanto, el usuario se toma de dos encabezados HTTP:
 *   x-usuario-id:  número de usuario
 *   x-usuario-rol: ADMINISTRACION | CAJA | COCINA
 *
 * Al integrar PM-07 solo cambia este archivo: el guard validará el token
 * y dejará `request.usuario` con la misma forma `UsuarioActual`.
 */
export interface UsuarioActual {
  id: number;
  rol: RolUsuario;
}

@Injectable()
export class GuardIdentidadProvisional implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    const id = Number(req.headers['x-usuario-id']);
    const rol = String(req.headers['x-usuario-rol'] ?? '').toUpperCase();

    if (!Number.isInteger(id) || id <= 0 || !Object.values(RolUsuario).includes(rol as RolUsuario)) {
      throw new UnauthorizedException({
        codigo: 'NO_AUTENTICADO',
        mensaje: 'Faltan o son inválidos los encabezados x-usuario-id / x-usuario-rol.',
      });
    }
    req.usuario = { id, rol: rol as RolUsuario } satisfies UsuarioActual;
    return true;
  }
}

export const Usuario = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UsuarioActual => ctx.switchToHttp().getRequest().usuario,
);
