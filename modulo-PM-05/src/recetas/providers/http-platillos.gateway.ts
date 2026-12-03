import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type {
  IPlatillosGateway,
  PlatilloExterno,
  TipoPlatilloExterno,
} from '../interfaces/external-services.interface';

interface PlatilloBc03Response {
  id: number | string;
  nombre: string;
  tipo: TipoPlatilloExterno;
  precio: number | string;
  activo: number | boolean;
  disponible?: number | boolean;
}

@Injectable()
export class HttpPlatillosGateway implements IPlatillosGateway {
  private readonly baseUrl = (
    process.env.PM01_BASE_URL ?? 'http://localhost:3000/api'
  ).replace(/\/$/, '');

  async obtenerPlatilloPorId(platilloId: number): Promise<PlatilloExterno | null> {
    const url = `${this.baseUrl}/platillos/${platilloId}`;

    let respuesta: Response;
    try {
      respuesta = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new ServiceUnavailableException(
        `No se pudo conectar con el servicio de Platillos (PM-01 / BC-03) en ${url}. Verifica que esté encendido.`,
      );
    }

    if (respuesta.status === 404) {
      return null;
    }

    if (!respuesta.ok) {
      throw new ServiceUnavailableException(
        `El servicio PM-01 respondió con estado HTTP ${respuesta.status} al consultar el platillo ${platilloId}.`,
      );
    }

    const data = (await respuesta.json()) as PlatilloBc03Response;
    return {
      id: Number(data.id),
      nombre: data.nombre,
      tipo: data.tipo,
      precio: Number(data.precio),
      esBebida: data.tipo === 'BEBIDA',
      activo: Boolean(Number(data.activo)),
    };
  }
}