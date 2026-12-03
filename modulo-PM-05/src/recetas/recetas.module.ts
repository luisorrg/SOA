import { Module } from '@nestjs/common';
import { Pool } from 'mysql2/promise';
import { MYSQL_POOL, mysqlPoolProvider } from '../database/mysql.provider';
import {
  INVENTARIO_GATEWAY,
  PLATILLOS_GATEWAY,
  RECETAS_REPOSITORY,
} from './interfaces/external-services.interface';
import { HttpInventarioGateway } from './providers/http-inventario.gateway';
import { HttpPlatillosGateway } from './providers/http-platillos.gateway';
import { MemoryRecetasRepository } from './providers/memory-recetas.repository';
import {
  MockInventarioGateway,
  MockPlatillosGateway,
} from './providers/mock-external.providers';
import { MysqlRecetasRepository } from './providers/mysql-recetas.repository';
import { RecetasController } from './recetas.controller';
import { RecetasService } from './recetas.service';

@Module({
  controllers: [RecetasController],
  providers: [
    mysqlPoolProvider,
    RecetasService,
    {
      provide: PLATILLOS_GATEWAY,
      useFactory: () =>
        process.env.USE_REAL_PM01 === 'false'
          ? new MockPlatillosGateway()
          : new HttpPlatillosGateway(),
    },
    {
      provide: INVENTARIO_GATEWAY,
      useFactory: () =>
        process.env.USE_REAL_IV01 === 'false'
          ? new MockInventarioGateway()
          : new HttpInventarioGateway(),
    },
    {
      provide: RECETAS_REPOSITORY,
      inject: [MYSQL_POOL],
      useFactory: (pool: Pool | null) =>
        process.env.USE_REAL_DB === 'true' && pool
          ? new MysqlRecetasRepository(pool)
          : new MemoryRecetasRepository(),
    },
  ],
  exports: [RecetasService],
})
export class RecetasModule {}