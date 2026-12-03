import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService, type UsuarioAutenticado } from './auth.service.js';

export interface RequestConUsuario extends Request {
  usuario?: UsuarioAutenticado;
  token?: string;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestConUsuario>();
    const token = extraerBearerToken(request);

    if (!token) {
      throw new UnauthorizedException('Se requiere token de autenticación');
    }

    request.usuario = await this.authService.verificarToken(token);
    request.token = token;
    return true;
  }
}

export function extraerBearerToken(request: Request): string | null {
  const header = request.headers.authorization;
  if (!header) return null;

  const [tipo, token] = header.split(' ');
  if (tipo !== 'Bearer' || !token) return null;

  return token.trim();
}
