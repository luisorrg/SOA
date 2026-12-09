import { Module } from '@nestjs/common';
import { mysqlProvider } from './database/mysql.provider.js';
import { PlatillosRouter } from './platillos/platillos.router.js';
import { SaludController } from './salud/salud.controller.js';

@Module({
  controllers: [PlatillosRouter, SaludController],
  providers: [mysqlProvider],
})
export class AppModule {}
