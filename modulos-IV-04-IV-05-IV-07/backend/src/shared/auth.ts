import { CanActivate, createParamDecorator, ExecutionContext, ForbiddenException, Inject, Injectable, ServiceUnavailableException, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import jwt from 'jsonwebtoken';
import { RowDataPacket } from 'mysql2/promise';
import { CONFIG, Config } from './config';
import { Database } from './database';

const access = Symbol('roles');
const isPublic = Symbol('public');

// Decoradores para definir permisos y rutas de acceso público.
export const Roles = (...roles: string[]) => SetMetadata(access, roles);
export const Public = () => SetMetadata(isPublic, true);

interface ActorRequest extends Request {
  actorId: number;
}

export const ActorId = createParamDecorator(
  (_value: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<ActorRequest>().actorId,
);

type Identity = { active?: boolean; sub?: unknown };

// Valida la identidad mediante tokens locales o el proveedor PM-07.
@Injectable()
export class IdentityProvider {
  constructor(@Inject(CONFIG) private readonly config: Config) {}

  async identify(token: string): Promise<number> {
    let identity: Identity;

    if (this.config.local) {
      try {
        const claims = jwt.verify(token, this.config.secret!, {
          algorithms: ['HS256'],
          issuer: 'cocina-local',
          audience: 'cocina-iv',
          maxAge: '1h',
        });

        if (typeof claims === 'string' || !claims.exp) {
          throw new Error();
        }

        identity = { active: true, sub: claims.sub };
      } catch {
        throw new UnauthorizedException('Token local inválido o vencido');
      }
    } else {
      if (!this.config.endpoint) {
        throw new ServiceUnavailableException('Validación PM-07 pendiente de configurar');
      }

      let response: Response;

      try {
        response = await fetch(this.config.endpoint, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(3000),
          headers: {
            Authorization: 'Bearer ' + this.config.serviceToken,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({ token, token_type_hint: 'access_token' }),
        });

        if (!response.ok) {
          throw new Error();
        }

        identity = (await response.json()) as Identity;
      } catch {
        throw new ServiceUnavailableException('Servicio de identidad temporalmente indisponible');
      }
    }

    // Comprueba que la identidad esté activa y tenga un identificador válido.
    if (
      !identity ||
      identity.active !== true ||
      (typeof identity.sub !== 'string' && typeof identity.sub !== 'number') ||
      !/^[1-9]\d{0,9}$/.test(String(identity.sub)) ||
      Number(identity.sub) > 4294967295
    ) {
      throw new UnauthorizedException('Identidad inactiva o inválida');
    }

    return Number(identity.sub);
  }
}

// Controla el acceso a las rutas según la identidad y los roles autorizados.
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly identity: IdentityProvider,
    private readonly db: Database,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];

    if (this.reflector.getAllAndOverride<boolean>(isPublic, targets)) {
      return true;
    }

    const req = ctx.switchToHttp().getRequest<ActorRequest>();
    const token = /^Bearer ([^\s,]{1,8192})$/i.exec(req.headers.authorization ?? '')?.[1];

    if (!token) {
      throw new UnauthorizedException('Se requiere un token Bearer');
    }

    const user = await this.identity.identify(token);

    // Consulta el rol vigente del usuario directamente en MySQL.
    const [rows] = await this.db.read((cn) =>
      cn.execute<RowDataPacket[]>(
        `SELECT r.nombre AS rol
        FROM usuarios u
        JOIN roles r ON r.id = u.rol_id
        WHERE u.id = ? AND u.activo = 1 AND r.activo = 1`,
        [user],
      ),
    );

    if (!rows[0]) {
      throw new ForbiddenException('La cuenta o el rol está inactivo');
    }

    const roles = this.reflector.getAllAndOverride<string[]>(access, targets);

    if (!roles?.includes(rows[0].rol)) {
      throw new ForbiddenException('Permiso insuficiente');
    }

    req.actorId = user;
    return true;
  }
}