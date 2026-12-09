import { BadRequestException, Body, Controller, Get, Header, HttpCode, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { AuthGuard, type RequestConUsuario } from './auth.guard.js';
import { AuthService } from './auth.service.js';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // POST /api/auth/login
  @Post('login')
  async login(@Body() body: { identificador?: string; usuario?: string; correo?: string; password?: string }) {
    const identificador = body.identificador ?? body.correo ?? body.usuario;
    if (!identificador?.trim() || !body.password) {
      throw new BadRequestException('identificador (usuario o correo) y password son obligatorios');
    }

    return this.authService.login(identificador, body.password);
  }

  // POST /api/auth/logout
  @UseGuards(AuthGuard)
  @Post('logout')
  logout(@Req() req: RequestConUsuario) {
    return this.authService.logout(req.token!);
  }

  // GET /api/auth/me
  @UseGuards(AuthGuard)
  @Get('me')
  me(@Req() req: RequestConUsuario) {
    return { usuario: req.usuario };
  }

  // POST /api/auth/introspect: contrato de identidad para servicios internos (p. ej. IV-04/05/07).
  // Requiere credencial servicio-a-servicio; nunca debe exponerse sin HTTPS fuera de localhost.
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('introspect')
  async introspect(
    @Req() req: import('express').Request,
    @Body() body: { token?: string; token_type_hint?: string },
  ) {
    const expected = process.env.PM07_SERVICE_TOKEN ?? '';
    const supplied = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? '')?.[1] ?? '';
    const expectedBuffer = Buffer.from(expected);
    const suppliedBuffer = Buffer.from(supplied);
    if (expectedBuffer.length < 32 || suppliedBuffer.length !== expectedBuffer.length ||
        !timingSafeEqual(suppliedBuffer, expectedBuffer)) {
      throw new UnauthorizedException('Credencial de servicio inválida');
    }

    if (!body.token || body.token_type_hint && body.token_type_hint !== 'access_token') {
      return { active: false, sub: null };
    }

    try {
      const usuario = await this.authService.verificarToken(body.token);
      return { active: true, sub: String(usuario.id), rol: usuario.rol };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        return { active: false, sub: null };
      }
      throw error;
    }
  }
}
