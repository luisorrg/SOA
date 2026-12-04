import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { isDateString } from 'class-validator';
import { FORMATO_FECHA, MAX_ID, MenuDto } from './dto/menu.dto.js';
import { MenusService } from './menus.service.js';
import type { EstadoMenu } from './menu.types.js';

function validarId(valor: string): number {
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isInteger(id) || id > MAX_ID) {
    throw new BadRequestException('id debe ser un entero positivo válido');
  }
  return id;
}

@Controller('api/menus')
export class MenusController {
  constructor(@Inject(MenusService) private readonly menus: MenusService) {}

  @Post()
  programar(@Body() body: MenuDto) {
    return this.menus.programar(body);
  }

  @Get()
  listar(@Query('estado') estado?: string) {
    if (estado !== undefined && estado !== 'BORRADOR' && estado !== 'PUBLICADO') {
      throw new BadRequestException('estado debe ser BORRADOR o PUBLICADO');
    }
    return this.menus.listar(estado as EstadoMenu | undefined);
  }

  @Get('fecha/:fecha')
  consultarPorFecha(@Param('fecha') fecha: string) {
    if (!FORMATO_FECHA.test(fecha) || !isDateString(fecha, { strict: true })) {
      throw new BadRequestException('fecha debe ser una fecha válida con formato YYYY-MM-DD');
    }
    return this.menus.consultarPorFecha(fecha);
  }

  @Get(':id')
  obtener(@Param('id') id: string) {
    return this.menus.obtener(validarId(id));
  }

  @Put(':id')
  editar(@Param('id') id: string, @Body() body: MenuDto) {
    return this.menus.editar(validarId(id), body);
  }

  @Patch(':id/publicar')
  @HttpCode(200)
  publicar(@Param('id') id: string) {
    return this.menus.publicar(validarId(id));
  }
}
