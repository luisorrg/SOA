import { Injectable, NotFoundException } from '@nestjs/common';
import { IPreparacionesRepository } from '../interfaces/external-services.interface';
import { Preparacion } from '../interfaces/preparacion.interface';

@Injectable()
export class MemoryPreparacionesRepository implements IPreparacionesRepository {
  private items: Preparacion[] = [];
  private seq = 1;

  async buscarPorReferencia(referencia: string) {
    return this.items.find((p) => p.referencia === referencia) ?? null;
  }
  async buscarPorId(id: number) {
    return this.items.find((p) => p.id === id) ?? null;
  }
  async listar() {
    return [...this.items].reverse();
  }
  async guardar(data: Omit<Preparacion, 'id'>) {
    const p: Preparacion = { id: this.seq++, ...data };
    this.items.push(p);
    return p;
  }
  async marcarDescontada(id: number) {
    const p = await this.buscarPorId(id);
    if (!p) throw new NotFoundException(`Preparación ${id} no existe`);
    p.estado = 'DESCONTADA';
    p.descontadaEn = new Date().toISOString();
    return p;
  }
  async eliminar(id: number) {
    this.items = this.items.filter((p) => p.id !== id);
  }
}
