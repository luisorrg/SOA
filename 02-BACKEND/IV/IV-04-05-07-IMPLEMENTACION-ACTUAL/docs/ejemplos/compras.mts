interface Reporte {
  total: number;
  totales: { registrado: string; recibido: string };
}
const token = process.env.COCINA_API_TOKEN;
if (!token) throw new Error('Define COCINA_API_TOKEN');
const base = process.env.COCINA_API_BASE || 'http://127.0.0.1:3000/api';
const url = new URL(base.replace(/\/$/, '') + '/reportes/compras');
url.search = new URLSearchParams({
  desde: '2026-11-29', hasta: '2026-11-29', proveedorId: '2', estado: 'RECIBIDA_PARCIAL',
}).toString();
const respuesta = await fetch(url, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(10000) });
if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status + ' ' + await respuesta.text());
const reporte: Reporte = await respuesta.json();
console.log(reporte.total, reporte.totales.registrado, reporte.totales.recibido);
