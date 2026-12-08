import { Controller, Get, Query } from '@nestjs/common';
import { FiltroReporteVentasDto } from './dto/filtro-reporte-ventas.dto.js';
import { ReportesVentasService } from './reportes-ventas.service.js';

@Controller('reportes/ventas')
export class ReportesVentasController {
  constructor(private readonly reportesVentasService: ReportesVentasService) {}

  // Agregar aquí los Guards de autenticación y roles cuando se integren.
  @Get()
  generarReporteVentas(@Query() filtros: FiltroReporteVentasDto) {
    return this.reportesVentasService.generarReporteVentas(filtros);
  }
}
