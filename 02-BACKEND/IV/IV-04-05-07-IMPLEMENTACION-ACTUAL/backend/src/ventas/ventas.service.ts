import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Database, nextFolio } from '../shared/database';
import { anotarCancelacion, centavos, decimal, estadoTrasPago, huellaDePago, importePedido, leerCancelacion, patronLlavePago, ReglaVentaError } from './ventas.domain';
import type { CrearPagoDto, DetalleVenta, ListaVentasDto, Pago } from './ventas.dto';
import * as repositorio from './ventas.repository';

interface Escritura<T> {
  creado: boolean;
  recurso: T;
}

// Traduce los conflictos del dominio a respuestas HTTP.
function validarRegla<T>(evaluar: () => T): T {
  try {
    return evaluar();
  } catch (error) {
    if (error instanceof ReglaVentaError) {
      throw new ConflictException(error.message);
    }

    throw error;
  }
}

// Normaliza los importes sin utilizar aritmética de punto flotante.
function normalizarMontoPago(importe: string): string {
  try {
    const monto = centavos(importe);

    if (monto <= 0n) {
      throw new BadRequestException('El pago debe ser mayor que cero.');
    }

    return decimal(monto);
  } catch (error) {
    if (error instanceof ReglaVentaError) {
      throw new BadRequestException(error.message);
    }

    throw error;
  }
}

@Injectable()
export class VentasService {
  constructor(private readonly db: Database) {}

  listar(filtros: ListaVentasDto) {
    return this.db.transaction((cn) => repositorio.listarVentas(cn, filtros));
  }

  detalle(id: number) {
    return this.db.transaction((cn) => repositorio.detalleVenta(cn, id));
  }

  historial(ventaId: number) {
    return this.db.transaction(async (cn) => ({
      datos: await repositorio.historialPagos(cn, ventaId),
    }));
  }

  // Genera una venta única a partir de un pedido existente.
  crear(pedidoId: number, actorId: number, clienteId?: number): Promise<Escritura<DetalleVenta>> {
    return this.db.transaction(async (cn) => {
      const pedido = await repositorio.bloquearPedido(cn, pedidoId);
      const previa = await repositorio.ventaDePedido(cn, pedidoId);

      if (previa) {
        return {
          creado: false,
          recurso: await repositorio.detalleVenta(cn, previa.id),
        };
      }

      if (pedido.estado === 'CANCELADO') {
        throw new ConflictException('No se puede cobrar un pedido cancelado.');
      }

      if (clienteId !== undefined) {
        try {
          await repositorio.clienteActivo(cn, clienteId);
        } catch (error) {
          if (error instanceof repositorio.ReglaClienteInactivo) {
            throw new ConflictException(error.message);
          }

          throw error;
        }
      }

      const partidas = await repositorio.bloquearPartidas(cn, pedidoId);
      const total = validarRegla(() => importePedido(partidas));
      const folio = await nextFolio(cn, 'V');
      const id = await repositorio.guardarVenta(cn, pedidoId, actorId, folio, total, clienteId ?? null);

      return {
        creado: true,
        recurso: await repositorio.detalleVenta(cn, id),
      };
    }, 'V');
  }

  // Registra pagos parciales o liquida la venta según el saldo pendiente.
  pagar(ventaId: number, actorId: number, llave: string | undefined, dto: CrearPagoDto): Promise<Escritura<Pago>> {
    if (!llave || !patronLlavePago.test(llave)) {
      throw new BadRequestException(
        'Idempotency-Key requiere de 8 a 100 caracteres: letras, números, punto, guion, dos puntos o guion bajo.',
      );
    }

    const huella = huellaDePago(llave);
    const monto = normalizarMontoPago(dto.monto);
    const referencia = dto.referencia ?? null;

    return this.db.transaction(async (cn) => {
      const venta = await repositorio.bloquearVenta(cn, ventaId);
      const guardado = await repositorio.pagoPorHuella(cn, ventaId, huella);

      // Recupera el pago anterior cuando se repite una solicitud válida.
      if (guardado) {
        const pago = await repositorio.leerPago(cn, guardado.id);

        if (
          guardado.usuarioId !== actorId ||
          pago.metodo !== dto.metodo ||
          pago.monto !== monto ||
          pago.referencia !== referencia
        ) {
          throw new ConflictException('La llave ya identifica otro pago de esta venta.');
        }

        return {
          creado: false,
          recurso: pago,
        };
      }

      const pagado = await repositorio.totalPagado(cn, ventaId);
      const estado = validarRegla(() => estadoTrasPago(venta.estado, venta.total, pagado, monto));
      const folio = await nextFolio(cn, 'PAG');

      const id = await repositorio.guardarPago(
        cn,
        {
          ventaId,
          actorId,
          folio,
          monto,
          metodo: dto.metodo,
          referencia,
          huella,
        },
        estado,
      );

      return {
        creado: true,
        recurso: await repositorio.leerPago(cn, id),
      };
    }, 'PAG');
  }

  // Cancela únicamente ventas pendientes sin pagos ni documentos vigentes.
  cancelar(id: number, actorId: number, motivo: string): Promise<DetalleVenta> {
    return this.db.transaction(async (cn) => {
      const venta = await repositorio.bloquearVenta(cn, id);
      const previa = leerCancelacion(venta.observaciones);

      if (
        venta.estado === 'CANCELADA' &&
        previa?.motivo === motivo &&
        previa.usuarioId === actorId
      ) {
        return repositorio.detalleVenta(cn, id);
      }

      if (venta.estado !== 'PENDIENTE') {
        throw new ConflictException('Solo se permite cancelar una venta pendiente.');
      }

      if (await repositorio.tienePagos(cn, id)) {
        throw new ConflictException('No se puede cancelar una venta con pagos registrados.');
      }

      if (await repositorio.tieneDocumentosVigentes(cn, id)) {
        throw new ConflictException('La venta tiene documentos internos vigentes.');
      }

      // Conserva las observaciones anteriores y los datos de auditoría.
      const nota = validarRegla(() =>
        anotarCancelacion(venta.observaciones, {
          usuarioId: actorId,
          motivo,
          fecha: new Date().toISOString(),
        }),
      );

      await repositorio.guardarCancelacion(cn, id, nota);
      return repositorio.detalleVenta(cn, id);
    });
  }
}