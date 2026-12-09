import { Module } from '@nestjs/common';
import { AuthController } from './auth/auth.controller.js'; // PM-07
import { AuthGuard } from './auth/auth.guard.js'; // PM-07
import { AuthService } from './auth/auth.service.js'; // PM-07
import { RolesGuard } from './auth/roles.guard.js'; // PM-07
import { mysqlProvider } from './database/mysql.provider.js';
import { RolesRouter } from './roles/roles.router.js'; // PM-07 · perfiles
import { UsuariosRouter } from './usuarios/usuarios.router.js';
import { VentasRouter } from './ventas/ventas.router.js';
import { FacturasRouter } from './facturas/facturas.router.js';

@Module({
  controllers: [AuthController, UsuariosRouter, RolesRouter, VentasRouter, FacturasRouter], // PM-07
  providers: [mysqlProvider, AuthService, AuthGuard, RolesGuard], // PM-07
})
export class AppModule {}
