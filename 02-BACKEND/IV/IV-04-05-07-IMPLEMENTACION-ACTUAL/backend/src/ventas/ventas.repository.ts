import { NotFoundException } from '@nestjs/common';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { EstadoVenta, leerCancelacion, saldoCobrable } from './ventas.domain';
import type { DetalleVenta, ListaVentasDto, Pago, PaginaVentas, PartidaVenta, ResumenVenta } from './ventas.dto';

type Fila<T> = T & RowDataPacket;
type VentaLeida = Omit<ResumenVenta, 'saldo'>;

type PartidaPedido = {
  id: number;
  cantidad: number;
  precioUnitario: string;
};

type VentaBloqueada = {
  id: number;
  estado: EstadoVenta;
  total: string;
  observaciones: string | null;
};

// Solo los pagos aplicados forman parte del importe pagado.
const sumaPagos = `
  (
    SELECT COALESCE(SUM(p.monto), 0.00)
    FROM pagos p
    WHERE p.venta_id = v.id AND p.estado = 'APLICADO'
  )
`;

const columnasVenta = `
  v.id, v.folio, v.pedido_id AS pedidoId, v.estado,
  v.cliente_id AS clienteId,
  (SELECT c.nombre FROM clientes c WHERE c.id = v.cliente_id) AS cliente,
  v.usuario_id AS usuarioId,
  (SELECT u.nombre FROM usuarios u WHERE u.id = v.usuario_id) AS cajero,
  v.subtotal, v.descuento, v.impuestos, v.total,
  CAST(v.vendido_en AS CHAR) AS vendidoEn,
  ${sumaPagos} AS pagado
`;

const pagoSelect = `
  SELECT id, folio, venta_id AS ventaId, metodo, monto, referencia,
    estado, CAST(pagado_en AS CHAR) AS pagadoEn
  FROM pagos
`;

function conSaldo(venta: VentaLeida): ResumenVenta {
  return {
    ...venta,
    saldo: saldoCobrable(venta.estado, venta.total, venta.pagado),
  };
}

export async function listarVentas(cn: PoolConnection, { pagina, limite, estado }: ListaVentasDto): Promise<PaginaVentas> {
  const filtro = estado ? ' WHERE v.estado = ?' : '';
  const valores = estado ? [estado] : [];
  const desplazamiento = (pagina - 1) * limite;

  const [[conteo]] = await cn.execute<Fila<{ total: number }>[]>(
    `SELECT COUNT(*) AS total FROM ventas v ${filtro}`,
    valores,
  );

  const [ventas] = await cn.execute<Fila<VentaLeida>[]>(
    `SELECT ${columnasVenta}
    FROM ventas v ${filtro}
    ORDER BY v.vendido_en DESC, v.id DESC
    LIMIT ? OFFSET ?`,
    [...valores, String(limite), String(desplazamiento)],
  );

  return {
    datos: ventas.map(conSaldo),
    pagina,
    limite,
    total: Number(conteo.total),
  };
}

export async function detalleVenta(cn: PoolConnection, id: number): Promise<DetalleVenta> {
  const [[fila]] = await cn.execute<Fila<VentaLeida & { observaciones: string | null }>[]>(
    `SELECT ${columnasVenta}, v.observaciones
    FROM ventas v WHERE v.id = ?`,
    [id],
  );

  if (!fila) {
    throw new NotFoundException('La venta no existe.');
  }

  const { observaciones, ...venta } = fila;

  const [partidas] = await cn.execute<Fila<PartidaVenta>[]>(
    `SELECT vp.id, vp.pedido_partida_id AS pedidoPartidaId,
      vp.platillo_id AS platilloId, p.nombre, vp.cantidad,
      vp.precio_unitario AS precioUnitario, vp.importe
    FROM venta_partidas vp
    INNER JOIN platillos p ON p.id = vp.platillo_id
    WHERE vp.venta_id = ?
    ORDER BY vp.id`,
    [id],
  );

  const motivoCancelacion = venta.estado === 'CANCELADA'
    ? (leerCancelacion(observaciones)?.motivo ?? null)
    : null;

  return {
    ...conSaldo(venta),
    partidas,
    motivoCancelacion,
  };
}

// Bloquea el pedido para coordinar la creación concurrente de ventas.
export async function bloquearPedido(cn: PoolConnection, id: number) {
  const [[pedido]] = await cn.execute<Fila<{ estado: string }>[]>(
    'SELECT estado FROM pedidos WHERE id = ? FOR UPDATE',
    [id],
  );

  if (!pedido) {
    throw new NotFoundException('El pedido no existe.');
  }

  return pedido;
}

export async function ventaDePedido(cn: PoolConnection, pedidoId: number) {
  const [[venta]] = await cn.execute<Fila<{ id: number }>[]>(
    'SELECT id FROM ventas WHERE pedido_id = ? FOR UPDATE',
    [pedidoId],
  );

  return venta;
}

export async function bloquearPartidas(cn: PoolConnection, pedidoId: number): Promise<PartidaPedido[]> {
  const [partidas] = await cn.execute<Fila<PartidaPedido>[]>(
    `SELECT id, cantidad, precio_unitario AS precioUnitario
    FROM pedidos_partidas
    WHERE pedido_id = ?
    ORDER BY id FOR UPDATE`,
    [pedidoId],
  );

  return partidas;
}

export async function guardarVenta(
  cn: PoolConnection,
  pedidoId: number,
  actorId: number,
  folio: string,
  total: string,
  clienteId: number | null = null,
): Promise<number> {
  const [venta] = await cn.execute<ResultSetHeader>(
    `INSERT INTO ventas (folio, pedido_id, cliente_id, usuario_id, subtotal, total)
    VALUES (?, ?, ?, ?, ?, ?)`,
    [folio, pedidoId, clienteId, actorId, total, total],
  );

  // Conserva los precios y cantidades originales del pedido.
  await cn.execute(
    `INSERT INTO venta_partidas (
      venta_id, pedido_partida_id, platillo_id,
      cantidad, precio_unitario, importe
    )
    SELECT ?, id, platillo_id, cantidad, precio_unitario,
      cantidad * precio_unitario
    FROM pedidos_partidas
    WHERE pedido_id = ?
    ORDER BY id`,
    [venta.insertId, pedidoId],
  );

  return venta.insertId;
}

// Serializa los pagos, cancelaciones y documentos de una misma venta.
export async function bloquearVenta(cn: PoolConnection, id: number): Promise<VentaBloqueada> {
  const [[venta]] = await cn.execute<Fila<VentaBloqueada>[]>(
    `SELECT id, estado, total, observaciones
    FROM ventas WHERE id = ? FOR UPDATE`,
    [id],
  );

  if (!venta) {
    throw new NotFoundException('La venta no existe.');
  }

  return venta;
}

export async function historialPagos(cn: PoolConnection, ventaId: number): Promise<Pago[]> {
  const [[venta]] = await cn.execute<RowDataPacket[]>(
    'SELECT id FROM ventas WHERE id = ?',
    [ventaId],
  );

  if (!venta) {
    throw new NotFoundException('La venta no existe.');
  }

  const [pagos] = await cn.execute<Fila<Pago>[]>(
    `${pagoSelect}
    WHERE venta_id = ?
    ORDER BY pagado_en DESC, id DESC`,
    [ventaId],
  );

  return pagos;
}

// Recupera un pago previo mediante su huella de idempotencia.
export async function pagoPorHuella(cn: PoolConnection, ventaId: number, huella: string) {
  const [[registro]] = await cn.execute<Fila<{ id: number; usuarioId: number }>[]>(
    `SELECT id, usuario_id AS usuarioId
    FROM pagos
    WHERE venta_id = ? AND observaciones = ?
    FOR UPDATE`,
    [ventaId, huella],
  );

  return registro;
}

export async function leerPago(cn: PoolConnection, id: number): Promise<Pago> {
  const [[pago]] = await cn.execute<Fila<Pago>[]>(
    `${pagoSelect} WHERE id = ?`,
    [id],
  );

  if (!pago) {
    throw new NotFoundException('El pago no existe.');
  }

  return pago;
}

export async function totalPagado(cn: PoolConnection, id: number): Promise<string> {
  const [[fila]] = await cn.execute<Fila<{ pagado: string }>[]>(
    `SELECT COALESCE(SUM(monto), 0.00) AS pagado
    FROM pagos
    WHERE venta_id = ? AND estado = 'APLICADO'`,
    [id],
  );

  return fila.pagado;
}

export async function guardarPago(
  cn: PoolConnection,
  pago: {
    folio: string;
    ventaId: number;
    actorId: number;
    metodo: string;
    monto: string;
    referencia: string | null;
    huella: string;
  },
  nuevoEstado: EstadoVenta,
): Promise<number> {
  const [registro] = await cn.execute<ResultSetHeader>(
    `INSERT INTO pagos (
      folio, venta_id, usuario_id, metodo, monto, referencia, observaciones
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      pago.folio, pago.ventaId, pago.actorId, pago.metodo,
      pago.monto, pago.referencia, pago.huella,
    ],
  );

  // El registro del pago y la actualización de la venta comparten la transacción.
  await cn.execute(
    'UPDATE ventas SET estado = ? WHERE id = ?',
    [nuevoEstado, pago.ventaId],
  );

  return registro.insertId;
}

// Cualquier pago registrado impide cancelar la venta, sin importar su estado.
export async function tienePagos(cn: PoolConnection, id: number): Promise<boolean> {
  const [[fila]] = await cn.execute<Fila<{ existe: number }>[]>(
    `SELECT EXISTS (
      SELECT 1 FROM pagos WHERE venta_id = ?
    ) AS existe`,
    [id],
  );

  return Boolean(fila.existe);
}

export async function tieneDocumentosVigentes(cn: PoolConnection, id: number): Promise<boolean> {
  const [[fila]] = await cn.execute<Fila<{ existe: number }>[]>(
    `SELECT (
      EXISTS (
        SELECT 1 FROM facturas
        WHERE venta_id = ? AND estado <> 'CANCELADA'
      )
      OR EXISTS (
        SELECT 1 FROM comprobantes
        WHERE venta_id = ? AND estado = 'EMITIDO'
      )
    ) AS existe`,
    [id, id],
  );

  return Boolean(fila.existe);
}

// Conserva la venta y sus partidas para auditoría.
export async function guardarCancelacion(cn: PoolConnection, id: number, observaciones: string): Promise<void> {
  await cn.execute(
    `UPDATE ventas
    SET estado = 'CANCELADA', observaciones = ?
    WHERE id = ?`,
    [observaciones, id],
  );
}
export class ReglaClienteInactivo extends Error {}

// Comprueba que el cliente exista y esté activo antes de ligarlo a una venta.
export async function clienteActivo(cn: PoolConnection, id: number): Promise<void> {
  const [[cliente]] = await cn.execute<Fila<{ activo: number; nombre: string }>[]>(
    'SELECT activo, nombre FROM clientes WHERE id = ?',
    [id],
  );

  if (!cliente) {
    throw new NotFoundException('El cliente no existe.');
  }

  if (Number(cliente.activo) !== 1) {
    throw new ReglaClienteInactivo(`El cliente "${cliente.nombre}" está inactivo.`);
  }
}
