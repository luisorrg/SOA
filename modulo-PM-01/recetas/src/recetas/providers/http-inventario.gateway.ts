import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type {
  IInventarioGateway,
  IngredienteExterno,
} from '../interfaces/external-services.interface';

@Injectable()
export class HttpInventarioGateway implements IInventarioGateway {
  private readonly baseUrl = (
    process.env.IV01_BASE_URL ?? 'http://localhost:3000/api'
  ).replace(/\/$/, '');

  async obtenerIngredientePorId(ingredienteId: number): Promise<IngredienteExterno | null> {
    const url = `${this.baseUrl}/ingredientes/${ingredienteId}`;

    let respuesta: Response;
    try {
      respuesta = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new ServiceUnavailableException(
        `No se pudo conectar con el servicio de Inventario (IV-01) en ${url}. Verifica que esté encendido.`,
      );
    }

    if (respuesta.status === 404) {
      return null;
    }

    if (!respuesta.ok) {
      throw new ServiceUnavailableException(
        `El servicio IV-01 respondió con estado HTTP ${respuesta.status} al consultar el ingrediente ${ingredienteId}.`,
      );
    }

    const data = (await respuesta.json()) as IngredienteExterno;
    return {
      id: Number(data.id),
      nombre: data.nombre,
      unidadBase: data.unidadBase,
      esBebida: Boolean(data.esBebida),
      activo: Boolean(data.activo),
    };
  }
}