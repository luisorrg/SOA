import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CreateRecetaDto } from './dto/create-receta.dto';
import { RecetasService } from './recetas.service';

@Controller('recetas')
export class RecetasController {
  constructor(private readonly recetasService: RecetasService) {}

  // POST /api/recetas
  @Post()
  async crearReceta(@Body() createRecetaDto: CreateRecetaDto) {
    return this.recetasService.registrarReceta(createRecetaDto);
  }

  // GET /api/recetas
  @Get()
  async listarRecetas() {
    return this.recetasService.listarRecetas();
  }

  // GET /api/recetas/platillo/:platilloId
  @Get('platillo/:platilloId')
  async obtenerPorPlatillo(@Param('platilloId', ParseIntPipe) platilloId: number) {
    return this.recetasService.obtenerRecetaPorPlatillo(platilloId);
  }

  // GET /api/recetas/platillo/:platilloId/calcular?porciones=5
  @Get('platillo/:platilloId/calcular')
  async calcularPorPlatillo(
    @Param('platilloId', ParseIntPipe) platilloId: number,
    @Query('porciones', ParseIntPipe) porciones: number,
  ) {
    return this.recetasService.calcularPorPlatillo(platilloId, porciones);
  }

  // GET /api/recetas/:id/calculo?porciones=5 (Contrato directo para PM-06 -> IV-02)
  @Get(':id/calculo')
  async calcularPorReceta(
    @Param('id', ParseIntPipe) id: number,
    @Query('porciones', ParseIntPipe) porciones: number,
  ) {
    return this.recetasService.calcularPorRecetaId(id, porciones);
  }
}