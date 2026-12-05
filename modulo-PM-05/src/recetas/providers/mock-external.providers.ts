import { Injectable } from '@nestjs/common';
import type {
  IInventarioGateway,
  IPlatillosGateway,
  IngredienteExterno,
  PlatilloExterno,
} from '../interfaces/external-services.interface';

@Injectable()
export class MockPlatillosGateway implements IPlatillosGateway {
  private readonly platillosSimulados: PlatilloExterno[] = [
    { id: 1, nombre: 'Guisado de Res con Papas', tipo: 'GUISO', precio: 85, esBebida: false, activo: true },
    { id: 2, nombre: 'Enchiladas Verdes', tipo: 'INDIVIDUAL', precio: 75, esBebida: false, activo: true },
    { id: 3, nombre: 'Agua de Horchata 1L', tipo: 'BEBIDA', precio: 30, esBebida: true, activo: true },
    { id: 4, nombre: 'Platillo Descontinuado', tipo: 'GUISO', precio: 60, esBebida: false, activo: false },
  ];

  async obtenerPlatilloPorId(platilloId: number): Promise<PlatilloExterno | null> {
    return this.platillosSimulados.find((p) => p.id === platilloId) ?? null;
  }
}

@Injectable()
export class MockInventarioGateway implements IInventarioGateway {
  private readonly ingredientesSimulados: IngredienteExterno[] = [
    { id: 1, nombre: 'Carne de Res', unidadBase: 'kg', esBebida: false, activo: true },
    { id: 2, nombre: 'Tortilla de Maíz', unidadBase: 'kg', esBebida: false, activo: true },
    { id: 3, nombre: 'Aceite Vegetal', unidadBase: 'l', esBebida: false, activo: true },
    { id: 4, nombre: 'Huevo Blanco', unidadBase: 'pza', esBebida: false, activo: true },
  ];

  async obtenerIngredientePorId(ingredienteId: number): Promise<IngredienteExterno | null> {
    return this.ingredientesSimulados.find((i) => i.id === ingredienteId) ?? null;
  }
}