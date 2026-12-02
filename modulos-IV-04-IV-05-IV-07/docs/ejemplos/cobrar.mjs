const base = (process.env.COCINA_API_BASE || 'http://127.0.0.1:3000/api').replace(/\/$/, '');
const token = process.env.COCINA_API_TOKEN;
const intencion = process.env.COCINA_INTENCION;
if (!token || !/^[A-Za-z0-9._:-]{8,80}$/.test(intencion || '')) {
  throw new Error('Define COCINA_API_TOKEN y una COCINA_INTENCION estable de 8 a 80 caracteres.');
}

async function solicitar(ruta, body, llave) {
  const headers = new Headers({ Authorization: 'Bearer ' + token });
  if (body) headers.set('Content-Type', 'application/json');
  if (llave) headers.set('Idempotency-Key', llave);
  const opciones = { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined };
  for (let intento = 0; intento < 3; intento++) {
    let respuesta;
    try {
      respuesta = await fetch(base + ruta, { ...opciones, signal: AbortSignal.timeout(10000) });
    } catch (error) {
      if (intento === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * (intento + 1)));
      continue;
    }
    const texto = await respuesta.text();
    if (respuesta.ok) return JSON.parse(texto);
    if (![429, 503].includes(respuesta.status) || intento === 2) {
      throw new Error('HTTP ' + respuesta.status + ' ' + texto);
    }
    const espera = Number(respuesta.headers.get('Retry-After') ?? 3);
    await new Promise((resolve) => setTimeout(resolve, Math.max(1, espera) * 1000));
  }
}

const venta = await solicitar('/ventas', { pedidoId: 1 });
const pago = await solicitar('/ventas/' + venta.id + '/pagos', { metodo: 'EFECTIVO', monto: '10.00' }, intencion + '-pago');
const recibo = await solicitar('/comprobantes', { ventaId: venta.id, pagoId: pago.id, tipo: 'RECIBO' }, intencion + '-recibo');
const factura = await solicitar('/facturas', { ventaId: venta.id });
const actual = await solicitar('/ventas/' + venta.id);
console.log(JSON.stringify({ venta: actual.folio, pago: pago.folio, recibo: recibo.folio, factura: factura.folio, saldo: actual.saldo }, null, 2));
