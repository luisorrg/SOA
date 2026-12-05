import { Injectable } from '@nestjs/common';
import type { IRecetasRepository } from '../interfaces/external-services.interface';
import type { Receta } from '../interfaces/receta.interface';

@Injectable()
export class MemoryRecetasRepository implements IRecetasRepository {
  private recetas: Receta[] = [];
  private secuenciaId = 1;

  async guardar(
    datos: Omit<Receta, 'id' | 'version' | 'creadoEn' | 'actualizadoEn'>,
  ): Promise<Receta> {
    const ahora = new Date();
    const existente = this.recetas.find((r) => r.platilloId === datos.platilloId);

    if (existente) {
      existente.rendimientoPorciones = datos.rendimientoPorciones;
      existente.ingredientes = datos.ingredientes;
      existente.version += 1;
      existente.actualizadoEn = ahora;
      return existente;
    }

    const nueva: Receta = {
      id: this.secuenciaId++,
      platilloId: datos.platilloId,
      nombrePlatillo: datos.nombrePlatillo,
      version: 1,
      rendimientoPorciones: datos.rendimientoPorciones,
      ingredientes: datos.ingredientes,
      creadoEn: ahora,
      actualizadoEn: ahora,
    };
    this.recetas.push(nueva);
    return nueva;
  }

  async buscarPorId(recetaId: number): Promise<Receta | null> {
    return this.recetas.find((r) => r.id === recetaId) ?? null;
  }

  async buscarPorPlatilloId(platilloId: number): Promise<Receta | null> {
    return this.recetas.find((r) => r.platilloId === platilloId) ?? null;
  }

  async listarTodas(): Promise<Receta[]> {
    return this.recetas;
  }
}