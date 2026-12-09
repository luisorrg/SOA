import { Body, Controller, Get, Param, ParseIntPipe, Post, Res } from '@nestjs/common';
import { Response } from 'express';
import { CreatePreparacionDto } from './dto/create-preparacion.dto';
import { DescontarPreparacionDto } from './dto/descontar-preparacion.dto';
import { PreparacionesService } from './preparaciones.service';

@Controller('preparaciones')
export class PreparacionesController {
  constructor(private readonly service: PreparacionesService) {}

  /** 201 si es nuevo; 200 si la referencia ya existía (no se descontó otra vez). */
  @Post()
  async registrar(@Body() dto: CreatePreparacionDto, @Res({ passthrough: true }) res: Response) {
    const { preparacion, yaRegistrada } = await this.service.registrar(dto);
    res.status(yaRegistrada ? 200 : 201);
    return { ...preparacion, yaRegistrada };
  }

  @Get()
  listar() {
    return this.service.listar();
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.service.obtener(id);
  }

  @Post(':id/descontar')
  descontar(@Param('id', ParseIntPipe) id: number, @Body() dto: DescontarPreparacionDto) {
    return this.service.descontar(id, dto.usuarioId);
  }
}
