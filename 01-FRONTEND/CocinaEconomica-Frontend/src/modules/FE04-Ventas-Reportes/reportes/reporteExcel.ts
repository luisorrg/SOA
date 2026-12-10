// Plantilla del reporte de ventas y compras en Excel (.xlsx) con formato.
import { fechaISO, ref, type Celda, type Estilo, type Hoja, type LibroExcel, type ValorCelda } from '../../../services/excel';

export type TipoReporte = 'GENERAL' | 'VENTAS' | 'COMPRAS';

export interface VentaReporte {
  folio: string;
  fecha: string;
  cliente: string;
  total: number;
  pagado: number;
  estado: string;
}

export interface CompraReporte {
  folio: string;
  fecha: string;
  proveedor: string;
  estado: string;
  partidas: { ingrediente: string; cantidad: number; unidad: string; precio: number }[];
}

export interface DatosReporte {
  tipo: TipoReporte;
  desde: string;
  hasta: string;
  ventas: VentaReporte[];
  compras: CompraReporte[];
  generadoPor?: string;
}

const TITULOS: Record<TipoReporte, string> = {
  GENERAL: 'Resumen general',
  VENTAS: 'Ventas',
  COMPRAS: 'Compras',
};

const ESTADOS_VENTA: Record<string, string> = {
  PAGADA: 'Pagada',
  PARCIAL: 'Parcial',
  PENDIENTE: 'Pendiente',
  CANCELADA: 'Cancelada',
  REEMBOLSADA: 'Reembolsada',
};

const c = (valor: Celda['valor'], estilo: Estilo, formula?: string): Celda => ({ valor, estilo, formula });
const fecha = (valor: string): Celda => {
  const dia = fechaISO(valor);
  return dia ? c(dia, 'fecha') : c(valor || '—', 'texto');
};
const legible = (valor: string) => {
  const dia = fechaISO(valor);
  return dia ? dia.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' }) : valor;
};

function estiloEstado(estado: string): Estilo {
  const e = estado.toUpperCase();
  if (['PAGADA', 'RECIBIDA'].includes(e)) return 'estadoOk';
  if (['CANCELADA', 'REEMBOLSADA'].includes(e)) return 'estadoMal';
  return 'estadoAviso';
}

const totalCompra = (compra: CompraReporte) =>
  compra.partidas.reduce((suma, p) => suma + p.cantidad * p.precio, 0);
const redondear = (n: number) => Math.round(n * 100) / 100;

// Encabezado común: título, subtítulo con el periodo y una fila vacía.
function encabezado(titulo: string, datos: DatosReporte, columnas: number): { filas: ValorCelda[][]; combinadas: string[] } {
  const generado = new Date().toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });
  const autor = datos.generadoPor ? ` · ${datos.generadoPor}` : '';
  const ultima = ref(0, columnas - 1).replace(/\d+$/, '');

  return {
    filas: [
      [c(`Cocina Económica · ${titulo}`, 'titulo')],
      [c(`Periodo del ${legible(datos.desde)} al ${legible(datos.hasta)} · Generado el ${generado}${autor}`, 'subtitulo')],
      [],
    ],
    combinadas: [`A1:${ultima}1`, `A2:${ultima}2`],
  };
}

function hojaResumen(datos: DatosReporte): Hoja {
  const { filas, combinadas } = encabezado(`Reporte de ventas y compras (${TITULOS[datos.tipo]})`, datos, 4);
  const ventas = datos.ventas;
  const vigentes = datos.compras.filter(compra => compra.estado.toUpperCase() !== 'CANCELADA');
  const vendido = redondear(ventas.reduce((s, v) => s + v.total, 0));
  const cobrado = redondear(ventas.reduce((s, v) => s + v.pagado, 0));
  const comprado = redondear(vigentes.reduce((s, compra) => s + totalCompra(compra), 0));

  filas.push(
    [c('INDICADORES PRINCIPALES', 'seccion')],
    [c('Indicador', 'encabezado'), c('Valor', 'encabezado'), c('Detalle', 'encabezado')],
  );

  const indicadores: [string, number, Estilo, string][] = [];

  if (datos.tipo !== 'COMPRAS') {
    indicadores.push(
      ['Ventas registradas', ventas.length, 'valorEntero', 'Ventas del periodo'],
      ['Importe vendido', vendido, 'valorMoneda', 'Suma del total de las ventas'],
      ['Total cobrado', cobrado, 'valorMoneda', 'Pagos aplicados'],
      ['Saldo pendiente', redondear(Math.max(0, vendido - cobrado)), 'valorMoneda', 'Por cobrar'],
      ['Ticket promedio', ventas.length ? redondear(vendido / ventas.length) : 0, 'valorMoneda', 'Importe vendido / ventas'],
    );
  }

  if (datos.tipo !== 'VENTAS') {
    indicadores.push(
      ['Compras vigentes', vigentes.length, 'valorEntero', 'Sin contar canceladas'],
      ['Importe de compras', comprado, 'valorMoneda', 'Compras vigentes'],
      ['Compras canceladas', datos.compras.length - vigentes.length, 'valorEntero', 'No suman al importe'],
    );
  }

  if (datos.tipo === 'GENERAL') {
    indicadores.push(['Diferencia ventas − compras', redondear(vendido - comprado), 'valorMoneda', 'Importe vendido menos compras']);
  }

  for (const [etiqueta, valor, estilo, detalle] of indicadores) {
    filas.push([c(etiqueta, 'etiqueta'), c(valor, estilo), c(detalle, 'texto')]);
  }

  // Ventas por estado.
  if (datos.tipo !== 'COMPRAS') {
    filas.push([], [c('VENTAS POR ESTADO', 'seccion')], [c('Estado', 'encabezado'), c('Ventas', 'encabezado'), c('Importe', 'encabezado')]);
    for (const [clave, nombre] of Object.entries(ESTADOS_VENTA)) {
      const grupo = ventas.filter(v => v.estado === clave);
      if (!grupo.length) continue;
      filas.push([c(nombre, estiloEstado(clave)), c(grupo.length, 'entero'), c(redondear(grupo.reduce((s, v) => s + v.total, 0)), 'moneda')]);
    }
  }

  // Compras por proveedor (mayor a menor).
  if (datos.tipo !== 'VENTAS') {
    const porProveedor = new Map<string, { compras: number; total: number }>();
    for (const compra of vigentes) {
      const actual = porProveedor.get(compra.proveedor) ?? { compras: 0, total: 0 };
      porProveedor.set(compra.proveedor, { compras: actual.compras + 1, total: actual.total + totalCompra(compra) });
    }

    filas.push([], [c('COMPRAS POR PROVEEDOR', 'seccion')], [c('Proveedor', 'encabezado'), c('Compras', 'encabezado'), c('Importe', 'encabezado'), c('% del total', 'encabezado')]);
    [...porProveedor.entries()]
      .sort((a, b) => b[1].total - a[1].total)
      .forEach(([proveedor, resumen]) => {
        const fila = filas.length;
        filas.push([
          c(proveedor, 'texto'),
          c(resumen.compras, 'entero'),
          c(redondear(resumen.total), 'moneda'),
          c(comprado ? redondear((resumen.total / comprado) * 100) : 0, 'decimal', comprado ? `ROUND(${ref(fila, 2)}/${comprado}*100,2)` : undefined),
        ]);
      });

    if (!porProveedor.size) filas.push([c('Sin compras en el periodo', 'texto')]);
  }

  filas.push([], [c('Importes en pesos mexicanos (MXN). Las compras canceladas no se suman a los importes.', 'nota')]);
  combinadas.push(`A${filas.length}:D${filas.length}`);

  return { nombre: 'Resumen', anchos: [32, 18, 34, 14], filas, combinadas, alturas: { 0: 26 } };
}

function hojaVentas(datos: DatosReporte): Hoja {
  const { filas, combinadas } = encabezado('Ventas del periodo', datos, 7);
  const inicio = filas.length; // fila del encabezado de la tabla (base 0)

  filas.push(['Folio', 'Fecha', 'Cliente', 'Estado', 'Total', 'Cobrado', 'Saldo'].map(t => c(t, 'encabezado')));

  datos.ventas.forEach(venta => {
    const f = filas.length;
    filas.push([
      c(venta.folio, 'texto'),
      fecha(venta.fecha),
      c(venta.cliente, 'texto'),
      c(ESTADOS_VENTA[venta.estado] ?? venta.estado, estiloEstado(venta.estado)),
      c(venta.total, 'moneda'),
      c(venta.pagado, 'moneda'),
      c(redondear(Math.max(0, venta.total - venta.pagado)), 'moneda', `MAX(0,${ref(f, 4)}-${ref(f, 5)})`),
    ]);
  });

  const primera = inicio + 1;
  const ultima = filas.length - 1;
  const hayDatos = ultima >= primera;
  const suma = (col: number, valor: number) =>
    c(redondear(valor), 'totalMoneda', hayDatos ? `SUM(${ref(primera, col)}:${ref(ultima, col)})` : undefined);

  if (!hayDatos) filas.push([c('Sin ventas en el periodo', 'texto')]);

  const vendido = datos.ventas.reduce((s, v) => s + v.total, 0);
  const cobrado = datos.ventas.reduce((s, v) => s + v.pagado, 0);
  filas.push([
    c('TOTAL', 'totalEtiqueta'),
    c(datos.ventas.length, 'totalEntero'),
    c(`${datos.ventas.length} ventas`, 'totalEtiqueta'),
    c('', 'totalEtiqueta'),
    suma(4, vendido),
    suma(5, cobrado),
    suma(6, datos.ventas.reduce((s, v) => s + Math.max(0, v.total - v.pagado), 0)),
  ]);

  return {
    nombre: 'Ventas',
    anchos: [20, 13, 28, 14, 15, 15, 15],
    filas,
    combinadas,
    filasFijas: inicio + 1,
    filtro: hayDatos ? `A${inicio + 1}:G${ultima + 1}` : undefined,
    alturas: { 0: 26, [inicio]: 22 },
  };
}

function hojaCompras(datos: DatosReporte): Hoja {
  const { filas, combinadas } = encabezado('Compras del periodo', datos, 6);
  const inicio = filas.length;

  filas.push(['Folio', 'Fecha', 'Proveedor', 'Estado', 'Partidas', 'Total'].map(t => c(t, 'encabezado')));

  datos.compras.forEach(compra => {
    filas.push([
      c(compra.folio, 'texto'),
      fecha(compra.fecha),
      c(compra.proveedor, 'texto'),
      c(compra.estado, estiloEstado(compra.estado)),
      c(compra.partidas.length, 'entero'),
      c(redondear(totalCompra(compra)), 'moneda'),
    ]);
  });

  const primera = inicio + 1;
  const ultima = filas.length - 1;
  const hayDatos = ultima >= primera;
  if (!hayDatos) filas.push([c('Sin compras en el periodo', 'texto')]);

  const vigentes = datos.compras.filter(compra => compra.estado.toUpperCase() !== 'CANCELADA');
  filas.push([
    c('TOTAL VIGENTE', 'totalEtiqueta'),
    c('', 'totalEtiqueta'),
    c(`${vigentes.length} compras (sin canceladas)`, 'totalEtiqueta'),
    c('', 'totalEtiqueta'),
    c(vigentes.reduce((s, compra) => s + compra.partidas.length, 0), 'totalEntero'),
    c(
      redondear(vigentes.reduce((s, compra) => s + totalCompra(compra), 0)),
      'totalMoneda',
      hayDatos ? `SUMIF(${ref(primera, 3)}:${ref(ultima, 3)},"<>Cancelada",${ref(primera, 5)}:${ref(ultima, 5)})` : undefined,
    ),
  ]);

  return {
    nombre: 'Compras',
    anchos: [14, 13, 32, 14, 11, 16],
    filas,
    combinadas,
    filasFijas: inicio + 1,
    filtro: hayDatos ? `A${inicio + 1}:F${ultima + 1}` : undefined,
    alturas: { 0: 26, [inicio]: 22 },
  };
}

function hojaDetalleCompras(datos: DatosReporte): Hoja {
  const { filas, combinadas } = encabezado('Detalle de compras por ingrediente', datos, 8);
  const inicio = filas.length;

  filas.push(['Folio', 'Fecha', 'Proveedor', 'Ingrediente', 'Cantidad', 'Unidad', 'Costo unitario', 'Importe'].map(t => c(t, 'encabezado')));

  for (const compra of datos.compras) {
    for (const partida of compra.partidas) {
      const f = filas.length;
      filas.push([
        c(compra.folio, 'texto'),
        fecha(compra.fecha),
        c(compra.proveedor, 'texto'),
        c(partida.ingrediente, 'texto'),
        c(partida.cantidad, 'decimal'),
        c(partida.unidad || '—', 'texto'),
        c(partida.precio, 'moneda'),
        c(redondear(partida.cantidad * partida.precio), 'moneda', `ROUND(${ref(f, 4)}*${ref(f, 6)},2)`),
      ]);
    }
  }

  const primera = inicio + 1;
  const ultima = filas.length - 1;
  const hayDatos = ultima >= primera;
  if (!hayDatos) filas.push([c('Sin compras en el periodo', 'texto')]);

  const total = datos.compras.reduce((s, compra) => s + totalCompra(compra), 0);
  filas.push([
    c('TOTAL', 'totalEtiqueta'), c('', 'totalEtiqueta'), c('', 'totalEtiqueta'), c('Incluye compras canceladas', 'totalEtiqueta'),
    c('', 'totalEtiqueta'), c('', 'totalEtiqueta'), c('', 'totalEtiqueta'),
    c(redondear(total), 'totalMoneda', hayDatos ? `SUM(${ref(primera, 7)}:${ref(ultima, 7)})` : undefined),
  ]);

  return {
    nombre: 'Detalle de compras',
    anchos: [14, 13, 28, 28, 12, 10, 15, 15],
    filas,
    combinadas,
    filasFijas: inicio + 1,
    filtro: hayDatos ? `A${inicio + 1}:H${ultima + 1}` : undefined,
    alturas: { 0: 26, [inicio]: 22 },
  };
}

function hojaPorDia(datos: DatosReporte): Hoja {
  const { filas, combinadas } = encabezado('Ventas y compras por día', datos, 4);
  const inicio = filas.length;
  const vigentes = datos.compras.filter(compra => compra.estado.toUpperCase() !== 'CANCELADA');
  const dias = [...new Set([...datos.ventas.map(v => v.fecha), ...vigentes.map(compra => compra.fecha)])].sort();

  filas.push(['Fecha', 'Ventas', 'Compras', 'Diferencia'].map(t => c(t, 'encabezado')));

  for (const dia of dias) {
    const f = filas.length;
    const ventas = datos.ventas.filter(v => v.fecha === dia).reduce((s, v) => s + v.total, 0);
    const compras = vigentes.filter(compra => compra.fecha === dia).reduce((s, compra) => s + totalCompra(compra), 0);
    filas.push([fecha(dia), c(redondear(ventas), 'moneda'), c(redondear(compras), 'moneda'), c(redondear(ventas - compras), 'moneda', `${ref(f, 1)}-${ref(f, 2)}`)]);
  }

  const primera = inicio + 1;
  const ultima = filas.length - 1;
  const hayDatos = ultima >= primera;
  if (!hayDatos) filas.push([c('Sin movimientos en el periodo', 'texto')]);

  const suma = (col: number, valor: number) =>
    c(redondear(valor), 'totalMoneda', hayDatos ? `SUM(${ref(primera, col)}:${ref(ultima, col)})` : undefined);
  const totalVentas = datos.ventas.reduce((s, v) => s + v.total, 0);
  const totalCompras = vigentes.reduce((s, compra) => s + totalCompra(compra), 0);
  filas.push([c('TOTAL', 'totalEtiqueta'), suma(1, totalVentas), suma(2, totalCompras), suma(3, totalVentas - totalCompras)]);

  return { nombre: 'Por día', anchos: [14, 16, 16, 16], filas, combinadas, filasFijas: inicio + 1, alturas: { 0: 26, [inicio]: 22 } };
}

export function libroReporte(datos: DatosReporte): LibroExcel {
  const hojas: Hoja[] = [hojaResumen(datos)];

  if (datos.tipo !== 'COMPRAS') hojas.push(hojaVentas(datos));
  if (datos.tipo !== 'VENTAS') hojas.push(hojaCompras(datos), hojaDetalleCompras(datos));
  if (datos.tipo === 'GENERAL') hojas.push(hojaPorDia(datos));

  return { titulo: `Reporte de ventas y compras ${datos.desde} a ${datos.hasta}`, hojas };
}
