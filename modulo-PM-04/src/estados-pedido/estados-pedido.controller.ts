import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { GuardIdentidadProvisional, Usuario, type UsuarioActual } from './auth/usuario-actual.js';
import { CambiarEstadoDto, CancelarPedidoDto } from './dto/solicitudes.dto.js';
import { EstadosPedidoService } from './estados-pedido.service.js';
import { FiltroErroresEstadosPedido } from './filtro-errores.js';

@Controller('pedidos')
@UseGuards(GuardIdentidadProvisional)
@UseFilters(FiltroErroresEstadosPedido)
export class EstadosPedidoController {
  constructor(private readonly servicio: EstadosPedidoService) {}

  /** Catálogo de estados y transiciones permitidas. */
  @Get('estados/catalogo')
  catalogo() {
    return this.servicio.catalogo();
  }

  /** Estado actual y acciones que el usuario puede realizar. */
  @Get(':id/estado')
  consultar(@Param('id', ParseIntPipe) id: number, @Usuario() usuario: UsuarioActual) {
    return this.servicio.consultarEstado(id, usuario.rol);
  }

  /** Cambia el estado del pedido (incluida la cancelación). */
  @Patch(':id/estado')
  @HttpCode(200)
  cambiar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CambiarEstadoDto,
    @Usuario() usuario: UsuarioActual,
  ) {
    return this.servicio.cambiarEstado(id, dto.estado, usuario, {
      motivo: dto.motivo,
      claveIdempotencia: dto.claveIdempotencia,
    });
  }

  /** Atajo de cancelación: equivale a PATCH /estado con estado = CANCELADO. */
  @Post(':id/cancelacion')
  @HttpCode(200)
  cancelar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelarPedidoDto,
    @Usuario() usuario: UsuarioActual,
  ) {
    return this.servicio.cancelar(id, usuario, dto.motivo, dto.claveIdempotencia);
  }

  /** Historial completo de cambios de estado, del más antiguo al más reciente. */
  @Get(':id/historial')
  historial(@Param('id', ParseIntPipe) id: number) {
    return this.servicio.historial(id);
  }
}
