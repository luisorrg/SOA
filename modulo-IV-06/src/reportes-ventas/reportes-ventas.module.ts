import { Module } from '@nestjs/common';
import { ReportesVentasController } from './reportes-ventas.controller.js';
import { ReportesVentasService } from './reportes-ventas.service.js';

@Module({
  controllers: [ReportesVentasController],
  providers: [ReportesVentasService],
  exports: [ReportesVentasService],
})
export class ReportesVentasModule {}
