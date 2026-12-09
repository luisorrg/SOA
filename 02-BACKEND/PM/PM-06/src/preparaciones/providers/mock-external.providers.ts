import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  CalculoReceta,
  Faltante,
  IInventarioGateway,
  IRecetasGateway,
  SolicitudDescuento,
} from '../interfaces/external-services.interface';
import { InsumosInsuficientesException } from '../errors/insumos-insuficientes.exception';

/**
 * Simulador de PM-05 con los MISMOS datos de prueba de BD-01 (prueba_datos.sql):
 * receta 50 (platillo 10, rinde 40) y receta 51 (platillo 11, rinde 30).
 * Cantidad requerida = (cantidad base / rendimiento) x porciones, igual que PM-05.
 */
const RECETAS: Record<number, { nombre: string; rendimiento: number; insumos: { id: number; nombre: string; cantidad: number; unidad: string }[] }> = {
  10: {
    nombre: 'Tacos al pastor',
    rendimiento: 40,
    insumos: [
      { id: 4, nombre: 'Carne de cerdo', cantidad: 1.5, unidad: 'kg' },
      { id: 7, nombre: 'Jitomate', cantidad: 2.0, unidad: 'kg' },
      { id: 8, nombre: 'Cebolla', cantidad: 0.5, unidad: 'kg' },
      { id: 9, nombre: 'Chile guajillo', cantidad: 0.3, unidad: 'kg' },
    ],
  },
  11: {
    nombre: 'Hamburguesa sencilla',
    rendimiento: 30,
    insumos: [
      { id: 5, nombre: 'Carne molida de res', cantidad: 0.25, unidad: 'kg' },
      { id: 1, nombre: 'Tortilla', cantidad: 1, unidad: 'pza' },
      { id: 3, nombre: 'Papa', cantidad: 0.1, unidad: 'kg' },
      { id: 11, nombre: 'Sal', cantidad: 0.02, unidad: 'kg' },
    ],
  },
};
const BEBIDAS = [13, 21]; // RN-15: las bebidas no tienen receta

@Injectable()
export class MockRecetasGateway implements IRecetasGateway {
  async calcular(platilloId: number, porciones: number): Promise<CalculoReceta> {
    if (BEBIDAS.includes(platilloId)) {
      throw new BadRequestException('RN-15: las bebidas de reventa no tienen receta (simulador PM-05)');
    }
    const r = RECETAS[platilloId];
    if (!r) throw new NotFoundException(`El platillo ${platilloId} no tiene receta (simulador PM-05)`);
    const factor = porciones / r.rendimiento;
    return {
      platilloId,
      nombrePlatillo: r.nombre,
      rendimientoBase: r.rendimiento,
      porcionesSolicitadas: porciones,
      factorEscala: factor,
      insumosRequeridos: r.insumos.map((i) => ({
        ingredienteId: i.id,
        nombreIngrediente: i.nombre,
        cantidadRequeridaBase: Number((i.cantidad * factor).toFixed(4)),
        unidadBase: i.unidad,
      })),
    };
  }
}

/** Simulador de IV-02: stock en memoria, todo-o-nada, un mismo origen no se descuenta dos veces. */
@Injectable()
export class MockInventarioGateway implements IInventarioGateway {
  /** Ingredientes de prueba de BD-02/BD-01 (ids reales de prueba_datos.sql). */
  private nombres = new Map<number, string>([
    [1, 'Tortilla'], [3, 'Papa'], [4, 'Carne de cerdo'], [5, 'Carne molida de res'],
    [7, 'Jitomate'], [8, 'Cebolla'], [9, 'Chile guajillo'], [11, 'Sal'],
  ]);
  /** Existencias iniciales: alcanza para 1 lote de 40 tacos (carne 1.5 kg de 2 kg), no para 2. */
  private stock = new Map<number, number>([
    [1, 50], [3, 5], [4, 2], [5, 1], [7, 5], [8, 2], [9, 1], [11, 1],
  ]);
  private aplicadas = new Set<string>();

  async descontar(s: SolicitudDescuento): Promise<void> {
    const origen = `${s.origenTipo}:${s.origenId}`;
    if (this.aplicadas.has(origen)) return; // ya descontado: no vuelve a descontar

    const faltantes: Faltante[] = [];
    for (const it of s.items) {
      const disponible = this.stock.get(it.ingredienteId) ?? 0;
      if (disponible < it.cantidad) {
        faltantes.push({
          ingredienteId: it.ingredienteId,
          ingrediente: this.nombres.get(it.ingredienteId),
          unidad: it.unidad,
          requerido: it.cantidad,
          disponible,
          faltante: Number((it.cantidad - disponible).toFixed(3)),
          vencidoNoUtilizable: 0,
        });
      }
    }
    if (faltantes.length) throw new InsumosInsuficientesException(faltantes);

    for (const it of s.items) {
      const actual = this.stock.get(it.ingredienteId) ?? 0;
      this.stock.set(it.ingredienteId, Number((actual - it.cantidad).toFixed(3)));
    }
    this.aplicadas.add(origen);
  }
}
