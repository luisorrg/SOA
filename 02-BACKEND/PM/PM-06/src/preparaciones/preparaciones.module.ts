import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { crearPool } from '../database/mysql.provider';
import {
  INVENTARIO_GATEWAY,
  PREPARACIONES_REPOSITORY,
  RECETAS_GATEWAY,
} from './interfaces/external-services.interface';
import { HttpInventarioGateway } from './providers/http-inventario.gateway';
import { HttpRecetasGateway } from './providers/http-recetas.gateway';
import { MemoryPreparacionesRepository } from './providers/memory-preparaciones.repository';
import { MockInventarioGateway, MockRecetasGateway } from './providers/mock-external.providers';
import { MysqlPreparacionesRepository } from './providers/mysql-preparaciones.repository';
import { PreparacionesController } from './preparaciones.controller';
import { PreparacionesService } from './preparaciones.service';

@Module({
  controllers: [PreparacionesController],
  providers: [
    PreparacionesService,
    {
      provide: RECETAS_GATEWAY,
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) =>
        cfg.get('USE_REAL_PM05') === 'true'
          ? new HttpRecetasGateway(cfg.get<string>('PM05_BASE_URL', 'http://localhost:3005/api'))
          : new MockRecetasGateway(),
    },
    {
      provide: INVENTARIO_GATEWAY,
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) =>
        cfg.get('USE_REAL_IV02') === 'true'
          ? new HttpInventarioGateway(cfg.get<string>('IV02_BASE_URL', 'http://localhost:3000/api'))
          : new MockInventarioGateway(),
    },
    {
      provide: PREPARACIONES_REPOSITORY,
      inject: [ConfigService],
      useFactory: async (cfg: ConfigService) => {
        if (cfg.get('USE_REAL_DB') !== 'true') return new MemoryPreparacionesRepository();
        const repo = new MysqlPreparacionesRepository(crearPool(cfg));
        await repo.init();
        return repo;
      },
    },
  ],
})
export class PreparacionesModule {}
