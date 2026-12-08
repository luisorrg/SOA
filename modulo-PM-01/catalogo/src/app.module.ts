import { Module } from '@nestjs/common';
import { mysqlProvider } from './database/mysql.provider.js';
import { PlatillosRouter } from './platillos/platillos.router.js';

@Module({
  controllers: [PlatillosRouter],
  providers: [mysqlProvider],
})
export class AppModule {}
