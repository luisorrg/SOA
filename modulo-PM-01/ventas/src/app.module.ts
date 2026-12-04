import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { mysqlProvider } from './database/mysql.provider.js';
import { UsuariosRouter } from './usuarios/usuarios.router.js';
import { VentasRouter } from './ventas/ventas.router.js';
import { FacturasRouter } from './facturas/facturas.router.js';
import { PlatillosRouter } from './platillos/platillos.router.js';

@Module({
  controllers: [AppController, UsuariosRouter, VentasRouter, FacturasRouter, PlatillosRouter],
  providers: [AppService, mysqlProvider],
})
export class AppModule {}
