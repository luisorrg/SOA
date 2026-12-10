import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Roles } from '../shared/auth';
import { IdParams } from '../shared/params';
import { REGIMENES_FISCALES, USOS_CFDI } from './catalogos-fiscales';
import { ActualizarClienteDto, Cliente, CrearClienteDto, FiltroClientesDto, ListaClientes } from './clientes.dto';
import { ClientesService } from './clientes.service';

// Alta, consulta y edición de clientes con sus datos fiscales para facturar.
@Controller()
@ApiTags('Clientes')
@ApiBearerAuth()
@Roles('ADMIN', 'CAJERO', 'CONSULTA')
export class ClientesController {
  constructor(private readonly clientes: ClientesService) {}

  @Get('catalogos/fiscales')
  @ApiOperation({ summary: 'Catálogos del SAT: regímenes fiscales y usos del CFDI' })
  catalogos() {
    return { regimenesFiscales: REGIMENES_FISCALES, usosCfdi: USOS_CFDI };
  }

  @Get('clientes')
  @ApiOperation({ summary: 'Listar clientes', description: 'Primero los activos, en orden alfabético.' })
  @ApiOkResponse({ type: ListaClientes })
  listar(@Query() filtro: FiltroClientesDto): Promise<ListaClientes> {
    return this.clientes.listar(filtro);
  }

  @Get('clientes/:id')
  @ApiParam({ name: 'id', type: Number, example: 1 })
  @ApiOperation({ summary: 'Consultar un cliente' })
  @ApiOkResponse({ type: Cliente })
  detalle(@Param() recurso: IdParams): Promise<Cliente> {
    return this.clientes.detalle(recurso.id);
  }

  @Post('clientes')
  @HttpCode(201)
  @Roles('ADMIN', 'CAJERO')
  @ApiOperation({
    summary: 'Registrar un cliente',
    description: 'Para poder facturarle, captura RFC, razón social, régimen fiscal y código postal.',
  })
  @ApiCreatedResponse({ type: Cliente })
  crear(@Body() datos: CrearClienteDto): Promise<Cliente> {
    return this.clientes.crear(datos);
  }

  @Patch('clientes/:id')
  @Roles('ADMIN', 'CAJERO')
  @ApiParam({ name: 'id', type: Number, example: 1 })
  @ApiOperation({ summary: 'Editar, activar o desactivar un cliente' })
  @ApiOkResponse({ type: Cliente })
  actualizar(@Param() recurso: IdParams, @Body() cambios: ActualizarClienteDto): Promise<Cliente> {
    return this.clientes.actualizar(recurso.id, cambios);
  }
}
