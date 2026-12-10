import {
  BadGatewayException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CalculoReceta, IRecetasGateway } from '../interfaces/external-services.interface';

/**
 * PM-05 responde { rendimientoPorcionesBase, insumos: [{ ingredienteId, nombreIngrediente, cantidad, unidad }] }
 * (cantidad ya en unidad base). Se traduce al contrato interno de PM-06 (CalculoReceta);
 * también se acepta la forma antigua con insumosRequeridos.
 */
export function aCalculoReceta(data: any): CalculoReceta {
  const rendimientoBase = Number(data?.rendimientoBase ?? data?.rendimientoPorcionesBase ?? 1) || 1;
  const porcionesSolicitadas = Number(data?.porcionesSolicitadas ?? 0);
  const lista: any[] = Array.isArray(data?.insumosRequeridos)
    ? data.insumosRequeridos
    : Array.isArray(data?.insumos)
      ? data.insumos
      : [];
  return {
    platilloId: Number(data?.platilloId),
    nombrePlatillo: String(data?.nombrePlatillo ?? `Platillo #${data?.platilloId}`),
    rendimientoBase,
    porcionesSolicitadas,
    factorEscala: Number(data?.factorEscala ?? porcionesSolicitadas / rendimientoBase),
    insumosRequeridos: lista.map((i) => ({
      ingredienteId: Number(i.ingredienteId),
      nombreIngrediente: String(i.nombreIngrediente ?? `Ingrediente #${i.ingredienteId}`),
      cantidadRequeridaBase: Number(i.cantidadRequeridaBase ?? i.cantidad ?? 0),
      unidadBase: String(i.unidadBase ?? i.unidad ?? ''),
    })),
  };
}

@Injectable()
export class HttpRecetasGateway implements IRecetasGateway {
  constructor(private readonly baseUrl: string) {}

  async calcular(platilloId: number, porciones: number): Promise<CalculoReceta> {
    const url = `${this.baseUrl}/recetas/platillo/${platilloId}/calcular?porciones=${porciones}`;
    let res: Response;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    } catch {
      throw new ServiceUnavailableException('PM-05 (Recetas) no responde');
    }
    if (res.status === 404) {
      throw new NotFoundException(`El platillo ${platilloId} no tiene receta registrada en PM-05`);
    }
    if (!res.ok) throw new BadGatewayException(`PM-05 respondió ${res.status}`);
    return aCalculoReceta(await res.json());
  }
}
