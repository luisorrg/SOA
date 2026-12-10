// Plantilla PDF de los comprobantes internos (ticket, recibo y nota) en formato de rollo de 80 mm.

import { DatosComprobante, dinero, Emisor, fechaLegible, FORMAS_PAGO } from './datos';
import { importeALetra } from './importe-letra';
import { DocumentoPdf, GRIS, PaginaPdf } from './pdf';

const ANCHO = 227; // 80 mm
const MARGEN = 12;
const UTIL = ANCHO - MARGEN * 2;

const TITULOS: Record<DatosComprobante['tipo'], string> = {
  TICKET: 'TICKET DE VENTA',
  RECIBO: 'RECIBO DE PAGO',
  NOTA: 'NOTA DE VENTA',
};

export const LEYENDA_COMPROBANTE = 'Comprobante interno sin validez fiscal. Si requiere factura, solicítela en caja.';

// Dibuja el contenido y devuelve la altura usada (se llama dos veces: para medir y para dibujar).
function dibujar(pagina: PaginaPdf, datos: DatosComprobante, emisor: Emisor): number {
  let y = 22;
  const centrado = (texto: string, tamano = 8, negrita = false) => {
    y += pagina.parrafo(MARGEN, y, UTIL, texto, { tamano, fuente: negrita ? 'negrita' : 'normal', alinear: 'centro' });
  };
  const separador = () => {
    pagina.linea(MARGEN, y, ANCHO - MARGEN, y, GRIS, 0.5, true);
    y += 11;
  };
  const renglon = (izquierda: string, derecha: string, negrita = false, tamano = 8) => {
    pagina.texto(MARGEN, y, izquierda, { tamano, fuente: negrita ? 'negrita' : 'normal' });
    pagina.texto(ANCHO - MARGEN, y, derecha, { tamano, fuente: negrita ? 'negrita' : 'normal', alinear: 'derecha' });
    y += tamano + 4;
  };

  centrado(emisor.nombre, 11, true);
  y += 1;
  centrado(`RFC ${emisor.rfc}`, 7.5);
  centrado(emisor.domicilio, 7.5);
  if (emisor.telefono) {
    centrado(`Tel. ${emisor.telefono}`, 7.5);
  }

  y += 4;
  separador();
  centrado(TITULOS[datos.tipo], 10, true);
  y += 2;
  renglon('Folio', datos.folio, true);
  renglon('Fecha', fechaLegible(datos.fecha));
  renglon('Venta', datos.venta.folio);
  renglon('Cliente', datos.venta.cliente ?? 'Público en general');
  if (datos.emitidoPor) {
    renglon('Atendió', datos.emitidoPor);
  }
  if (datos.estado !== 'EMITIDO') {
    renglon('Estado', datos.estado, true);
  }

  y += 2;
  separador();

  // Partidas: nombre con su importe y, debajo, cantidad por precio unitario.
  pagina.texto(MARGEN, y, 'DESCRIPCIÓN', { tamano: 7, fuente: 'negrita', color: GRIS });
  pagina.texto(ANCHO - MARGEN, y, 'IMPORTE', { tamano: 7, fuente: 'negrita', color: GRIS, alinear: 'derecha' });
  y += 11;

  for (const partida of datos.partidas) {
    const importe = dinero(partida.importe);
    const alto = pagina.parrafo(MARGEN, y, UTIL - 60, partida.nombre, { tamano: 8 });
    pagina.texto(ANCHO - MARGEN, y, importe, { tamano: 8, alinear: 'derecha' });
    y += alto;
    pagina.texto(MARGEN + 6, y, `${partida.cantidad} x ${dinero(partida.precioUnitario)}`, { tamano: 7, color: GRIS });
    y += 11;
  }

  separador();
  renglon('Subtotal', dinero(datos.venta.subtotal));
  if (Number(datos.venta.descuento) > 0) {
    renglon('Descuento', `-${dinero(datos.venta.descuento)}`);
  }
  if (Number(datos.venta.impuestos) > 0) {
    renglon('Impuestos', dinero(datos.venta.impuestos));
  }
  renglon('TOTAL', dinero(datos.venta.total), true, 10);

  // Un recibo de un pago muestra el pago concreto; los demás muestran lo cobrado y el saldo.
  y += 2;
  separador();

  if (datos.pago) {
    const forma = FORMAS_PAGO[datos.pago.metodo] ?? FORMAS_PAGO.OTRO;
    renglon('Pago', datos.pago.folio);
    renglon('Forma de pago', forma.descripcion);
    if (datos.pago.referencia) {
      renglon('Referencia', datos.pago.referencia);
    }
  }

  const saldo = Math.max(0, Number(datos.venta.total) - Number(datos.venta.pagado));
  renglon(datos.pago ? 'Monto recibido' : 'Importe amparado', dinero(datos.monto), true);
  renglon('Pagado a la fecha', dinero(datos.venta.pagado));
  renglon('Saldo pendiente', dinero(saldo), saldo > 0);

  y += 2;
  centrado(`(${importeALetra(datos.monto)})`, 7);

  y += 4;
  separador();
  centrado(LEYENDA_COMPROBANTE, 7);
  y += 4;
  centrado('¡Gracias por su preferencia!', 8.5, true);

  return y + 14;
}

export function comprobantePdf(datos: DatosComprobante, emisor: Emisor): Buffer {
  const altura = dibujar(new PaginaPdf(ANCHO, 5000), datos, emisor);
  const documento = new DocumentoPdf(`${TITULOS[datos.tipo]} ${datos.folio}`);

  dibujar(documento.agregarPagina(ANCHO, Math.max(altura, 300)), datos, emisor);
  return documento.generar();
}
