import { BadRequestException, Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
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
}
