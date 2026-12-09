import { BadRequestException, Body, Controller, Get, Inject, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { CrearPedidoDto } from './dto/crear-pedido.dto.js';
import { PedidosService } from './pedidos.service.js';

@Controller('api/pedidos')
export class PedidosController {
  constructor(@Inject(PedidosService) private readonly pedidos: PedidosService) {}

  @Post()
  crear(@Body() body: CrearPedidoDto) { return this.pedidos.crear(body); }

  @Get()
  listar(@Query('limite') limite?: string) {
    const n = limite === undefined ? 50 : Number(limite);
    if (!/^\d+$/.test(String(limite ?? '50')) || !Number.isInteger(n) || n < 1 || n > 100) throw new BadRequestException('limite debe ser un entero entre 1 y 100');
    return this.pedidos.listar(n);
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    if (id <= 0) throw new BadRequestException('id debe ser positivo');
    return this.pedidos.obtener(id);
  }
}
