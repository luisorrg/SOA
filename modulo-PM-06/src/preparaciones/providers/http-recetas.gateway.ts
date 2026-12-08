import {
  BadGatewayException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CalculoReceta, IRecetasGateway } from '../interfaces/external-services.interface';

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
    return (await res.json()) as CalculoReceta;
  }
}
