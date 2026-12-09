import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { MYSQL_POOL } from '../database/mysql.provider.js';

const JWT_SECRET_MIN_LENGTH = 32;
// Solo se usa cuando NODE_ENV=test (ver constructor de AuthService).
const SECRETO_SOLO_PRUEBAS = 'dev-secret-cambiar-en-produccion';

export interface UsuarioAutenticado {
  id: number;
  nombre: string;
  usuario: string;
  correo: string;
  rolId: number;
  rol: string;
}

interface JwtPayload {
  sub: number;
  rol: string;
  jti: string;
  iat: number;
  exp: number;
}

@Injectable()
export class AuthService {
  // Almacén en memoria de tokens cerrados (jti -> timestamp de expiración en ms).
  private readonly tokensRevocados = new Map<string, number>();

  constructor(
    @Inject(MYSQL_POOL)
    private readonly db: Pool,
  ) {
    // PM-07: sin JWT_SECRET propio el servidor no arranca (antes se usaba una clave por
    // defecto pública que permitiría falsificar tokens). En pruebas automatizadas
    // (NODE_ENV=test) se conserva el comportamiento anterior.
    if (process.env.NODE_ENV !== 'test') {
      const secreto = process.env.JWT_SECRET ?? '';
      if (secreto.length < JWT_SECRET_MIN_LENGTH) {
        throw new Error(
          `JWT_SECRET no configurado o demasiado corto (mínimo ${JWT_SECRET_MIN_LENGTH} caracteres). ` +
            `Genera uno con: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`,
        );
      }
    }
  }

  private get jwtSecret(): string {
    return process.env.JWT_SECRET || SECRETO_SOLO_PRUEBAS;
  }

  private get jwtTtlSeconds(): number {
    const parsed = Number(process.env.JWT_EXPIRES_IN_SECONDS ?? 28800);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 28800; // 8 horas por defecto
  }

  async login(identificador: string, password: string): Promise<{ token: string; usuario: UsuarioAutenticado }> {
    const limpio = identificador.trim().toLowerCase();

    const [rows] = await this.db.execute<RowDataPacket[]>(
      `SELECT
         u.id,
         u.nombre,
         u.usuario,
         u.correo,
         u.password_hash AS passwordHash,
         u.activo,
         r.id AS rolId,
         r.nombre AS rol,
         r.activo AS rolActivo
       FROM usuarios u
       INNER JOIN roles r ON r.id = u.rol_id
       WHERE LOWER(u.correo) = ? OR LOWER(u.usuario) = ?
       LIMIT 1`,
      [limpio, limpio],
    );

    if (!rows.length) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const row = rows[0];

    if (!row.activo || !row.rolActivo) {
      throw new UnauthorizedException('La cuenta o su rol se encuentra desactivado');
    }

    // Los hashes de demostración o malformados no deben provocar un error 500.
    if (typeof row.passwordHash !== 'string' || !/^\$2[aby]\$\d{2}\$/.test(row.passwordHash)) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const passwordValida = await bcrypt.compare(password, row.passwordHash);
    if (!passwordValida) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    await this.db.execute('UPDATE usuarios SET ultimo_acceso = NOW(3) WHERE id = ?', [row.id]);

    const usuario: UsuarioAutenticado = {
      id: Number(row.id),
      nombre: row.nombre,
      usuario: row.usuario,
      correo: row.correo,
      rolId: Number(row.rolId),
      rol: row.rol,
    };

    const token = this.firmarToken(usuario);
    return { token, usuario };
  }

  logout(token: string): { mensaje: string } {
    const payload = this.decodificarYVerificarFirma(token);
    this.limpiarExpirados();
    this.tokensRevocados.set(payload.jti, payload.exp * 1000);
    return { mensaje: 'Sesión cerrada correctamente' };
  }

  async verificarToken(token: string): Promise<UsuarioAutenticado> {
    const payload = this.decodificarYVerificarFirma(token);
    this.limpiarExpirados();

    if (this.tokensRevocados.has(payload.jti)) {
      throw new UnauthorizedException('La sesión ha sido cerrada');
    }

    // Se consulta el estado actual en BD para que una baja o cambio de rol aplique de inmediato.
    const [rows] = await this.db.execute<RowDataPacket[]>(
      `SELECT
         u.id,
         u.nombre,
         u.usuario,
         u.correo,
         u.activo,
         r.id AS rolId,
         r.nombre AS rol,
         r.activo AS rolActivo
       FROM usuarios u
       INNER JOIN roles r ON r.id = u.rol_id
       WHERE u.id = ?
       LIMIT 1`,
      [payload.sub],
    );

    if (!rows.length || !rows[0].activo || !rows[0].rolActivo) {
      throw new UnauthorizedException('Cuenta inactiva o inexistente');
    }

    const row = rows[0];
    return {
      id: Number(row.id),
      nombre: row.nombre,
      usuario: row.usuario,
      correo: row.correo,
      rolId: Number(row.rolId),
      rol: row.rol,
    };
  }

  private firmarToken(usuario: UsuarioAutenticado): string {
    const ahora = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload: JwtPayload = {
      sub: usuario.id,
      rol: usuario.rol,
      jti: randomUUID(),
      iat: ahora,
      exp: ahora + this.jwtTtlSeconds,
    };
    const body = base64UrlEncode(JSON.stringify(payload));
    const firma = this.firmarHmac(`${header}.${body}`);
    return `${header}.${body}.${firma}`;
  }

  private decodificarYVerificarFirma(token: string): JwtPayload {
    const partes = token.split('.');
    if (partes.length !== 3) {
      throw new UnauthorizedException('Token inválido');
    }

    const [header, body, firma] = partes;
    const firmaEsperada = this.firmarHmac(`${header}.${body}`);

    const bufRecibida = Buffer.from(firma);
    const bufEsperada = Buffer.from(firmaEsperada);
    if (bufRecibida.length !== bufEsperada.length || !timingSafeEqual(bufRecibida, bufEsperada)) {
      throw new UnauthorizedException('Firma de token inválida');
    }

    let payload: JwtPayload;
    try {
      payload = JSON.parse(base64UrlDecode(body)) as JwtPayload;
    } catch {
      throw new UnauthorizedException('Token malformado');
    }

    const ahora = Math.floor(Date.now() / 1000);
    if (!payload.sub || !payload.jti || !payload.exp || payload.exp <= ahora) {
      throw new UnauthorizedException('Token expirado');
    }

    return payload;
  }

  private firmarHmac(data: string): string {
    return createHmac('sha256', this.jwtSecret).update(data).digest('base64url');
  }

  private limpiarExpirados(): void {
    const ahora = Date.now();
    for (const [jti, expMs] of this.tokensRevocados.entries()) {
      if (expMs <= ahora) {
        this.tokensRevocados.delete(jti);
      }
    }
  }
}

function base64UrlEncode(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function base64UrlDecode(value: string): string {
  return Buffer.from(value, 'base64url').toString('utf8');
}
