import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Roles } from '../shared/auth';
import { IdParams } from '../shared/params';
import { CompraDetallada, FiltroCompras, ReporteCompras } from './compras.dto';
import { ComprasService } from './compras.service';

// Expone las operaciones de consulta del módulo de compras.
@ApiTags('Reporte de compras')
@ApiBearerAuth()
@Roles('ADMIN', 'ALMACEN', 'CONSULTA')
@Controller('reportes/compras')
export class ComprasController {
  constructor(private readonly compras: ComprasService) {}

  // Consulta las compras paginadas y los totales del conjunto filtrado.
  @Get()
  @ApiOperation({
    summary: 'Consultar compras y sumar importes del filtro completo',
    description: 'Importes en MXN. El importe recibido corresponde al valor aceptado en recepción. Los totales incluyen todas las páginas.',
  })
  @ApiOkResponse({ type: ReporteCompras })
  consultar(@Query() filtro: FiltroCompras): Promise<ReporteCompras> {
    return this.compras.consultar(filtro);
  }

  // Recupera una compra específica junto con sus partidas de recepción.
  @Get(':id')
  @ApiOperation({ summary: 'Consultar la compra y sus partidas de recepción' })
  @ApiParam({ name: 'id', type: Number, example: 2 })
  @ApiOkResponse({ type: CompraDetallada })
  detalle(@Param() recurso: IdParams): Promise<CompraDetallada> {
    return this.compras.detalle(recurso.id);
  }
}