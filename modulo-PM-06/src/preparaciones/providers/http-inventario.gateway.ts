import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { IInventarioGateway, SolicitudDescuento } from '../interfaces/external-services.interface';
import { InsumosInsuficientesException } from '../errors/insumos-insuficientes.exception';

/**
 * Conector real hacia IV-02 (Anael Castillo): POST {IV02_BASE_URL}/consumos
 *  - Header obligatorio: Idempotency-Key
 *  - Body: { usuarioId, origenTipo, origenId, insumos:[{ingredienteId,cantidad,unidad}] }
 *  - 201 (o 200 con Idempotency-Replayed) = descontado
 *  - 409 STOCK_INSUFICIENTE  = faltante (no se descontó nada)
 *  - 409 CONSUMO_DUPLICADO   = ese origen ya se había descontado (se trata como éxito)
 */
@Injectable()
export class HttpInventarioGateway implements IInventarioGateway {
  constructor(private readonly baseUrl: string) {}

  async descontar(s: SolicitudDescuento): Promise<void> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/consumos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': s.idempotencyKey },
        body: JSON.stringify({
          usuarioId: s.usuarioId,
          origenTipo: s.origenTipo,
          origenId: s.origenId,
          insumos: s.items,
        }),
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new ServiceUnavailableException('IV-02 (Inventario) no responde');
    }
    if (res.ok) return;

    const body: any = await res.json().catch(() => ({}));
    if (res.status === 409 && body?.codigo === 'STOCK_INSUFICIENTE') {
      throw new InsumosInsuficientesException(body.faltantes ?? [], body.message);
    }
    if (res.status === 409 && body?.codigo === 'CONSUMO_DUPLICADO') return;

    const detalle = Array.isArray(body?.message) ? body.message.join('; ') : body?.message ?? `HTTP ${res.status}`;
    throw new BadGatewayException(
      `IV-02 rechazó la solicitud (${res.status}${body?.codigo ? ' ' + body.codigo : ''}): ${detalle}`,
    );
  }
}
