// Plantillas de la factura: XML con la estructura del CFDI 4.0 y su representación impresa en PDF.
// Son documentos de prueba del proyecto escolar: no llevan sello digital ni timbre del SAT.

import { descripcionRegimen, descripcionUso, RFC_PUBLICO_GENERAL } from '../../clientes/catalogos-fiscales';
import { DatosFactura, dinero, Emisor, fechaCfdi, fechaLegible, formaPagoPrincipal, repartir } from './datos';
import { importeALetra } from './importe-letra';
import { BLANCO, Color, DocumentoPdf, dividirTexto, GRIS, NEGRO, PaginaPdf } from './pdf';

export const LEYENDA_SIN_VALIDEZ =
  'Documento de prueba generado por el sistema Cocina Económica. No es un CFDI timbrado ante el SAT y no tiene validez fiscal.';

const CLAVE_PROD_SERV = '90101501'; // Restaurantes
const CLAVE_UNIDAD = 'E48'; // Unidad de servicio
const TASA_IVA = '0.160000';

const ACENTO: Color = [0.72, 0.38, 0.22];
const SUAVE: Color = [0.97, 0.95, 0.92];
const BORDE: Color = [0.82, 0.78, 0.72];

interface Concepto {
  descripcion: string;
  cantidad: number;
  valorUnitario: string;
  importe: string;
  descuento: string;
  base: string;
  iva: string;
}

// Desglosa el descuento y el IVA de la venta en cada concepto.
function conceptos(datos: DatosFactura): Concepto[] {
  const importes = datos.partidas.map((partida) => Number(partida.importe).toFixed(2));
  const descuentos = repartir(datos.venta.descuento, importes);
  const ivas = repartir(datos.venta.impuestos, importes);

  return datos.partidas.map((partida, indice) => ({
    descripcion: partida.nombre,
    cantidad: Number(partida.cantidad),
    valorUnitario: Number(partida.precioUnitario).toFixed(2),
    importe: importes[indice],
    descuento: descuentos[indice],
    base: (Number(importes[indice]) - Number(descuentos[indice])).toFixed(2),
    iva: ivas[indice],
  }));
}

const serieFolio = (folio: string) => {
  const [serie, ...resto] = folio.split('-');
  return { serie, folio: resto.join('') };
};

const xml = (valor: string | number) =>
  String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const atributos = (pares: Record<string, string | number | null | undefined>) =>
  Object.entries(pares)
    .filter(([, valor]) => valor !== null && valor !== undefined && valor !== '')
    .map(([nombre, valor]) => `${nombre}="${xml(valor as string | number)}"`)
    .join(' ');

export function facturaXml(datos: DatosFactura, emisor: Emisor): string {
  const lista = conceptos(datos);
  const conIva = Number(datos.venta.impuestos) > 0;
  const descuento = Number(datos.venta.descuento) > 0 ? Number(datos.venta.descuento).toFixed(2) : null;
  const { serie, folio } = serieFolio(datos.folio);
  const forma = formaPagoPrincipal(datos.pagos);
  const publico = datos.receptor.rfc === RFC_PUBLICO_GENERAL;
  const fecha = fechaCfdi(datos.fecha);
  const sangria = '    ';

  const partes: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<!-- ${LEYENDA_SIN_VALIDEZ} -->`,
    '<cfdi:Comprobante ' + atributos({
      'xmlns:cfdi': 'http://www.sat.gob.mx/cfd/4',
      'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance',
      'xsi:schemaLocation': 'http://www.sat.gob.mx/cfd/4 http://www.sat.gob.mx/sitio_internet/cfd/4/cfdv40.xsd',
      Version: '4.0',
      Serie: serie,
      Folio: folio,
      Fecha: fecha,
      FormaPago: forma.clave,
      SubTotal: Number(datos.venta.subtotal).toFixed(2),
      Descuento: descuento,
      Moneda: 'MXN',
      Total: Number(datos.total).toFixed(2),
      TipoDeComprobante: 'I',
      Exportacion: '01',
      MetodoPago: 'PUE',
      LugarExpedicion: emisor.lugarExpedicion,
      NoCertificado: '00000000000000000000',
      Sello: 'SIN-SELLO-DOCUMENTO-DE-PRUEBA',
      Certificado: 'SIN-CERTIFICADO-DOCUMENTO-DE-PRUEBA',
    }) + '>',
  ];

  // Las facturas a público en general llevan el periodo de la operación (factura global).
  if (publico) {
    partes.push(`  <cfdi:InformacionGlobal ${atributos({ Periodicidad: '01', Meses: fecha.slice(5, 7), 'Año': fecha.slice(0, 4) })}/>`);
  }

  partes.push(
    `  <cfdi:Emisor ${atributos({ Rfc: emisor.rfc, Nombre: emisor.nombre, RegimenFiscal: emisor.regimenFiscal })}/>`,
    `  <cfdi:Receptor ${atributos({
      Rfc: datos.receptor.rfc,
      Nombre: datos.receptor.nombre,
      DomicilioFiscalReceptor: datos.receptor.codigoPostal,
      RegimenFiscalReceptor: datos.receptor.regimenFiscal,
      UsoCFDI: datos.receptor.usoCfdi,
    })}/>`,
    '  <cfdi:Conceptos>',
  );

  for (const concepto of lista) {
    const cabecera = atributos({
      ClaveProdServ: CLAVE_PROD_SERV,
      Cantidad: concepto.cantidad,
      ClaveUnidad: CLAVE_UNIDAD,
      Unidad: 'Servicio',
      Descripcion: concepto.descripcion,
      ValorUnitario: concepto.valorUnitario,
      Importe: concepto.importe,
      Descuento: Number(concepto.descuento) > 0 ? concepto.descuento : null,
      ObjetoImp: conIva ? '02' : '01',
    });

    if (!conIva) {
      partes.push(`${sangria}<cfdi:Concepto ${cabecera}/>`);
      continue;
    }

    partes.push(
      `${sangria}<cfdi:Concepto ${cabecera}>`,
      `${sangria}  <cfdi:Impuestos>`,
      `${sangria}    <cfdi:Traslados>`,
      `${sangria}      <cfdi:Traslado ${atributos({ Base: concepto.base, Impuesto: '002', TipoFactor: 'Tasa', TasaOCuota: TASA_IVA, Importe: concepto.iva })}/>`,
      `${sangria}    </cfdi:Traslados>`,
      `${sangria}  </cfdi:Impuestos>`,
      `${sangria}</cfdi:Concepto>`,
    );
  }

  partes.push('  </cfdi:Conceptos>');

  if (conIva) {
    const base = lista.reduce((suma, concepto) => suma + Number(concepto.base), 0).toFixed(2);
    const iva = Number(datos.venta.impuestos).toFixed(2);

    partes.push(
      `  <cfdi:Impuestos TotalImpuestosTrasladados="${iva}">`,
      '    <cfdi:Traslados>',
      `      <cfdi:Traslado ${atributos({ Base: base, Impuesto: '002', TipoFactor: 'Tasa', TasaOCuota: TASA_IVA, Importe: iva })}/>`,
      '    </cfdi:Traslados>',
      '  </cfdi:Impuestos>',
    );
  }

  // La addenda identifica el documento como prueba y lo liga a la venta del sistema.
  partes.push(
    '  <cfdi:Addenda>',
    `    <CocinaEconomica ${atributos({ Venta: datos.venta.folio, Estado: datos.estado, Leyenda: LEYENDA_SIN_VALIDEZ })}/>`,
    '  </cfdi:Addenda>',
    '</cfdi:Comprobante>',
    '',
  );

  return partes.join('\n');
}

// ---------------------------------------------------------------------------
// Representación impresa (PDF tamaño carta)
// ---------------------------------------------------------------------------

const MARGEN = 40;
const ANCHO = 612 - MARGEN * 2;

function etiquetaValor(pagina: PaginaPdf, x: number, y: number, etiqueta: string, valor: string, ancho: number): number {
  pagina.texto(x, y, etiqueta.toUpperCase(), { tamano: 6.5, fuente: 'negrita', color: GRIS });
  return 9 + pagina.parrafo(x, y + 9, ancho, valor || '—', { tamano: 8.5 });
}

function marcaDeAgua(pagina: PaginaPdf): void {
  pagina.textoGirado(95, 690, 'SIN VALIDEZ FISCAL', 35, 50, [0.94, 0.92, 0.89]);
}

function encabezado(pagina: PaginaPdf, datos: DatosFactura, emisor: Emisor): number {
  marcaDeAgua(pagina);
  pagina.rectangulo(0, 0, 612, 6, ACENTO);

  pagina.texto(MARGEN, 46, emisor.nombre, { tamano: 15, fuente: 'negrita' });
  let y = 62;

  for (const renglon of [
    `RFC: ${emisor.rfc}`,
    `Régimen fiscal: ${descripcionRegimen(emisor.regimenFiscal)}`,
    `Lugar de expedición (C.P.): ${emisor.lugarExpedicion}`,
    emisor.domicilio,
    emisor.telefono ? `Tel. ${emisor.telefono}` : '',
  ].filter(Boolean)) {
    y += pagina.parrafo(MARGEN, y, 300, renglon, { tamano: 8, color: GRIS });
  }

  // Recuadro con el tipo de documento, folio y fecha.
  const xCaja = 612 - MARGEN - 200;
  pagina.rectangulo(xCaja, 30, 200, 92, SUAVE, BORDE);
  pagina.texto(xCaja + 100, 50, 'FACTURA', { tamano: 15, fuente: 'negrita', color: ACENTO, alinear: 'centro' });
  pagina.texto(xCaja + 100, 62, 'CFDI 4.0 · Tipo I - Ingreso', { tamano: 7.5, color: GRIS, alinear: 'centro' });

  const filas: [string, string][] = [
    ['Serie y folio', datos.folio],
    ['Fecha de emisión', fechaLegible(datos.fecha)],
    ['Folio fiscal (UUID)', datos.uuidFiscal ?? 'Sin timbrar'],
  ];

  filas.forEach(([etiqueta, valor], indice) => {
    const fila = 78 + indice * 13;
    pagina.texto(xCaja + 10, fila, etiqueta, { tamano: 7, color: GRIS });
    pagina.texto(xCaja + 190, fila, valor, { tamano: 7.5, fuente: 'negrita', alinear: 'derecha' });
  });

  y = Math.max(y, 122) + 12;

  // Aviso de documento de prueba.
  pagina.rectangulo(MARGEN, y, ANCHO, 18, [0.99, 0.93, 0.9], [0.9, 0.6, 0.5]);
  pagina.texto(306, y + 12, 'DOCUMENTO DE PRUEBA · SIN VALIDEZ FISCAL · NO TIMBRADO ANTE EL SAT', {
    tamano: 7.5,
    fuente: 'negrita',
    color: [0.65, 0.25, 0.15],
    alinear: 'centro',
  });

  return y + 30;
}

function bloquesReceptorYPago(pagina: PaginaPdf, y: number, datos: DatosFactura): number {
  const mitad = (ANCHO - 12) / 2;
  const forma = formaPagoPrincipal(datos.pagos);
  const alto = 112;

  pagina.rectangulo(MARGEN, y, mitad, alto, undefined, BORDE);
  pagina.rectangulo(MARGEN + mitad + 12, y, mitad, alto, undefined, BORDE);
  pagina.texto(MARGEN + 10, y + 14, 'RECEPTOR', { tamano: 8, fuente: 'negrita', color: ACENTO });
  pagina.texto(MARGEN + mitad + 22, y + 14, 'DATOS DEL PAGO', { tamano: 8, fuente: 'negrita', color: ACENTO });

  const columna = (mitad - 30) / 2;
  let yi = y + 26;
  yi += etiquetaValor(pagina, MARGEN + 10, yi, 'Nombre o razón social', datos.receptor.nombre, mitad - 20) + 3;
  etiquetaValor(pagina, MARGEN + 10, yi, 'RFC', datos.receptor.rfc, columna);
  etiquetaValor(pagina, MARGEN + 20 + columna, yi, 'C.P. domicilio fiscal', datos.receptor.codigoPostal, columna);
  yi += 22;
  etiquetaValor(pagina, MARGEN + 10, yi, 'Régimen fiscal', descripcionRegimen(datos.receptor.regimenFiscal), columna);
  etiquetaValor(pagina, MARGEN + 20 + columna, yi, 'Uso del CFDI', descripcionUso(datos.receptor.usoCfdi), columna);

  const x = MARGEN + mitad + 22;
  let yd = y + 26;
  etiquetaValor(pagina, x, yd, 'Forma de pago', `${forma.clave} - ${forma.descripcion}`, columna);
  etiquetaValor(pagina, x + columna + 10, yd, 'Método de pago', 'PUE - Pago en una sola exhibición', columna);
  yd += 31;
  etiquetaValor(pagina, x, yd, 'Moneda', 'MXN - Peso mexicano', columna);
  etiquetaValor(pagina, x + columna + 10, yd, 'Exportación', '01 - No aplica', columna);
  yd += 22;
  etiquetaValor(pagina, x, yd, 'Venta relacionada', datos.venta.folio, columna);
  etiquetaValor(pagina, x + columna + 10, yd, 'Estado', datos.estado, columna);

  return y + alto + 16;
}

// Columnas de la tabla de conceptos: x de inicio, ancho y alineación.
const COLUMNAS = [
  { titulo: 'Clave SAT', ancho: 52, alinear: 'izquierda' },
  { titulo: 'Cant.', ancho: 32, alinear: 'derecha' },
  { titulo: 'Unidad', ancho: 54, alinear: 'izquierda' },
  { titulo: 'Descripción', ancho: 182, alinear: 'izquierda' },
  { titulo: 'P. unitario', ancho: 62, alinear: 'derecha' },
  { titulo: 'Descuento', ancho: 58, alinear: 'derecha' },
  { titulo: 'Importe', ancho: 92, alinear: 'derecha' },
] as const;

function cabeceraTabla(pagina: PaginaPdf, y: number): number {
  pagina.rectangulo(MARGEN, y, ANCHO, 18, NEGRO);
  let x = MARGEN;

  for (const columna of COLUMNAS) {
    const xt = columna.alinear === 'derecha' ? x + columna.ancho - 6 : x + 6;
    pagina.texto(xt, y + 12, columna.titulo, { tamano: 7, fuente: 'negrita', color: BLANCO, alinear: columna.alinear });
    x += columna.ancho;
  }

  return y + 18;
}

function filaConcepto(pagina: PaginaPdf, y: number, concepto: Concepto, sombreada: boolean): number {
  const anchoDescripcion = COLUMNAS[3].ancho - 12;
  const valores = [
    CLAVE_PROD_SERV,
    String(concepto.cantidad),
    `${CLAVE_UNIDAD} Servicio`,
    concepto.descripcion,
    dinero(concepto.valorUnitario),
    Number(concepto.descuento) > 0 ? dinero(concepto.descuento) : '—',
    dinero(concepto.importe),
  ];

  // La altura depende de cuántos renglones ocupa la descripción.
  const altoDescripcion = dividirTexto(concepto.descripcion, anchoDescripcion, 8).length * 8 * 1.3;
  const alto = Math.max(18, altoDescripcion + 8);

  if (sombreada) {
    pagina.rectangulo(MARGEN, y, ANCHO, alto, SUAVE);
  }

  let x = MARGEN;

  COLUMNAS.forEach((columna, indice) => {
    if (indice === 3) {
      pagina.parrafo(x + 6, y + 12, anchoDescripcion, valores[indice], { tamano: 8 });
    } else {
      const xt = columna.alinear === 'derecha' ? x + columna.ancho - 6 : x + 6;
      pagina.texto(xt, y + 12, valores[indice], { tamano: 8, alinear: columna.alinear, fuente: indice === 6 ? 'negrita' : 'normal' });
    }

    x += columna.ancho;
  });

  pagina.linea(MARGEN, y + alto, MARGEN + ANCHO, y + alto, BORDE, 0.4);
  return y + alto;
}

function totales(pagina: PaginaPdf, y: number, datos: DatosFactura): number {
  const xCaja = 612 - MARGEN - 200;
  const filas: [string, string][] = [
    ['Subtotal', dinero(datos.venta.subtotal)],
    ['Descuento', dinero(datos.venta.descuento)],
    ['IVA trasladado (16%)', dinero(datos.venta.impuestos)],
  ];

  filas.forEach(([etiqueta, valor], indice) => {
    const fila = y + 14 + indice * 15;
    pagina.texto(xCaja + 6, fila, etiqueta, { tamano: 8.5, color: GRIS });
    pagina.texto(xCaja + 194, fila, valor, { tamano: 8.5, alinear: 'derecha' });
  });

  const yTotal = y + 14 + filas.length * 15 - 4;
  pagina.rectangulo(xCaja, yTotal, 200, 22, ACENTO);
  pagina.texto(xCaja + 8, yTotal + 15, 'TOTAL', { tamano: 10, fuente: 'negrita', color: BLANCO });
  pagina.texto(xCaja + 192, yTotal + 15, dinero(datos.total), { tamano: 11, fuente: 'negrita', color: BLANCO, alinear: 'derecha' });

  // Importe con letra a la izquierda de los totales.
  pagina.texto(MARGEN, y + 14, 'IMPORTE CON LETRA', { tamano: 6.5, fuente: 'negrita', color: GRIS });
  pagina.parrafo(MARGEN, y + 26, ANCHO - 220, importeALetra(datos.total), { tamano: 9, fuente: 'negrita' });

  if (datos.pagos.length) {
    const resumen = datos.pagos.map((pago) => `${pago.folio} (${pago.metodo.toLowerCase()} ${dinero(pago.monto)})`).join(', ');
    pagina.texto(MARGEN, y + 52, 'PAGOS APLICADOS', { tamano: 6.5, fuente: 'negrita', color: GRIS });
    pagina.parrafo(MARGEN, y + 62, ANCHO - 220, resumen, { tamano: 8 });
  }

  return yTotal + 40;
}

function pie(pagina: PaginaPdf, datos: DatosFactura, numero: number, total: number): void {
  const y = 792 - 112;
  pagina.linea(MARGEN, y, MARGEN + ANCHO, y, BORDE, 0.6);

  pagina.texto(MARGEN, y + 14, 'SELLO DIGITAL DEL EMISOR', { tamano: 6.5, fuente: 'negrita', color: GRIS });
  pagina.texto(MARGEN, y + 24, 'No aplica: documento de prueba sin sello digital.', { tamano: 7.5 });
  pagina.texto(MARGEN, y + 38, 'SELLO DEL SAT / CERTIFICADO', { tamano: 6.5, fuente: 'negrita', color: GRIS });
  pagina.texto(MARGEN, y + 48, 'No aplica: el documento no fue timbrado por un PAC.', { tamano: 7.5 });

  pagina.parrafo(MARGEN, y + 64, ANCHO, `${LEYENDA_SIN_VALIDEZ} Este documento es una representación impresa de un CFDI de ejemplo.`, {
    tamano: 7,
    color: GRIS,
  });

  const emitio = datos.emitidoPor ? `Emitió: ${datos.emitidoPor} · ` : '';
  pagina.texto(MARGEN, 792 - 22, `${emitio}${datos.folio}`, { tamano: 7, color: GRIS });
  pagina.texto(MARGEN + ANCHO, 792 - 22, `Página ${numero} de ${total}`, { tamano: 7, color: GRIS, alinear: 'derecha' });
}

export function facturaPdf(datos: DatosFactura, emisor: Emisor): Buffer {
  const documento = new DocumentoPdf(`Factura ${datos.folio}`);
  const paginas: PaginaPdf[] = [];
  const limite = 792 - 130;

  let pagina = documento.agregarPagina();
  paginas.push(pagina);
  let y = encabezado(pagina, datos, emisor);
  y = bloquesReceptorYPago(pagina, y, datos);
  y = cabeceraTabla(pagina, y);

  conceptos(datos).forEach((concepto, indice) => {
    if (y > limite - 30) {
      pagina = documento.agregarPagina();
      paginas.push(pagina);
      marcaDeAgua(pagina);
      pagina.rectangulo(0, 0, 612, 6, ACENTO);
      pagina.texto(MARGEN, 40, `${emisor.nombre} · Factura ${datos.folio} (continuación)`, { tamano: 9, fuente: 'negrita' });
      y = cabeceraTabla(pagina, 52);
    }

    y = filaConcepto(pagina, y, concepto, indice % 2 === 1);
  });

  // Los totales necesitan unos 110 puntos; si no caben, van en una página nueva.
  if (y + 110 > limite) {
    pagina = documento.agregarPagina();
    paginas.push(pagina);
    marcaDeAgua(pagina);
    pagina.rectangulo(0, 0, 612, 6, ACENTO);
    y = 52;
  }

  totales(pagina, y + 6, datos);
  paginas.forEach((actual, indice) => pie(actual, datos, indice + 1, paginas.length));

  return documento.generar();
}
