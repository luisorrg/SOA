import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { validarCoherenciaFiscal } from '../src/clientes/clientes.service';
import type { ClienteFiscal } from '../src/facturacion/documentos.repository';
import { receptorDeFactura } from '../src/facturacion/facturacion.service';
import { comprobantePdf } from '../src/facturacion/plantillas/comprobante.plantilla';
import { DatosFactura, emisorDesdeEntorno, fechaCfdi, repartir } from '../src/facturacion/plantillas/datos';
import { facturaPdf, facturaXml } from '../src/facturacion/plantillas/factura.plantilla';
import { importeALetra } from '../src/facturacion/plantillas/importe-letra';

const emisor = emisorDesdeEntorno({});

const venta = {
  folio: 'V-20261209-0001',
  subtotal: '110.00',
  descuento: '0.00',
  impuestos: '0.00',
  total: '110.00',
  pagado: '110.00',
  vendidoEn: '2026-12-09 17:10:00.000',
  cliente: 'Carlos Hernández',
};

const partidas = [
  { platilloId: 10, nombre: 'Tacos al pastor', cantidad: 1, precioUnitario: '85.00', importe: '85.00' },
  { platilloId: 22, nombre: 'Refresco & agua "fresca"', cantidad: 1, precioUnitario: '25.00', importe: '25.00' },
];

const factura: DatosFactura = {
  folio: 'FAC-20261209-0001',
  estado: 'EMITIDA',
  fecha: '2026-12-09 17:15:02.123',
  uuidFiscal: null,
  subtotal: '110.00',
  impuestos: '0.00',
  total: '110.00',
  receptor: { rfc: 'HEMC900101ABC', nombre: 'CARLOS HERNÁNDEZ MÉNDEZ', regimenFiscal: '612', usoCfdi: 'G03', codigoPostal: '81240' },
  venta,
  partidas,
  pagos: [{ folio: 'PAG-20261209-0001', metodo: 'TARJETA', monto: '110.00', referencia: null, pagadoEn: '2026-12-09 17:12:00' }],
  emitidoPor: 'Luis',
};

const cliente: ClienteFiscal = {
  id: 1,
  nombre: 'Carlos Hernández',
  activo: 1,
  rfc: 'HEMC900101ABC',
  razonSocial: 'CARLOS HERNANDEZ MENDEZ',
  regimenFiscal: '612',
  codigoPostal: '81240',
  usoCfdi: 'G03',
};

describe('Plantillas de factura y comprobante', () => {
  it('genera un PDF válido de la factura', () => {
    const pdf = facturaPdf(factura, emisor);

    assert.equal(pdf.subarray(0, 8).toString('latin1'), '%PDF-1.4');
    assert.ok(pdf.subarray(-6).toString('latin1').includes('%%EOF'));
    assert.ok(pdf.toString('latin1').includes('(FACTURA)'));
  });

  it('pagina la factura cuando hay muchas partidas', () => {
    const muchas = Array.from({ length: 60 }, (_, i) => ({ ...partidas[0], platilloId: i }));
    const pdf = facturaPdf({ ...factura, partidas: muchas }, emisor).toString('latin1');

    assert.match(pdf, /\/Count [2-9]/);
  });

  it('genera el XML con la estructura del CFDI 4.0 y escapa los caracteres especiales', () => {
    const xml = facturaXml(factura, emisor);

    assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.match(xml, /<cfdi:Comprobante [^>]*Version="4\.0"[^>]*Serie="FAC"[^>]*Folio="202612090001"/);
    assert.match(xml, /FormaPago="04"/);
    assert.match(xml, /<cfdi:Receptor Rfc="HEMC900101ABC" Nombre="CARLOS HERNÁNDEZ MÉNDEZ" DomicilioFiscalReceptor="81240" RegimenFiscalReceptor="612" UsoCFDI="G03"\/>/);
    assert.ok(xml.includes('Refresco &amp; agua &quot;fresca&quot;'));
    assert.ok(xml.includes('sin validez fiscal') || xml.includes('no tiene validez fiscal'));
    assert.ok(!xml.includes('InformacionGlobal'));
  });

  it('agrega InformacionGlobal e IVA desglosado cuando corresponde', () => {
    const conIva = {
      ...factura,
      total: '127.60',
      venta: { ...venta, impuestos: '17.60', total: '127.60' },
      receptor: { rfc: 'XAXX010101000', nombre: 'PUBLICO EN GENERAL', regimenFiscal: '616', usoCfdi: 'S01', codigoPostal: '81200' },
    };
    const xml = facturaXml(conIva, emisor);

    assert.match(xml, /<cfdi:InformacionGlobal Periodicidad="01" Meses="12" Año="2026"\/>/);
    assert.match(xml, /TotalImpuestosTrasladados="17\.60"/);
    assert.equal((xml.match(/ObjetoImp="02"/g) ?? []).length, 2);
  });

  it('genera el ticket en formato de 80 mm', () => {
    const pdf = comprobantePdf(
      { folio: 'T-20261209-0001', tipo: 'TICKET', estado: 'EMITIDO', fecha: '2026-12-09 17:20:00', monto: '110.00', venta, partidas, pago: null, emitidoPor: 'Luis' },
      emisor,
    ).toString('latin1');

    assert.ok(pdf.startsWith('%PDF-1.4'));
    assert.match(pdf, /\/MediaBox \[0 0 227 \d+/);
    assert.ok(pdf.includes('(TICKET DE VENTA)'));
  });

  it('escribe importes con letra y reparte montos sin perder centavos', () => {
    assert.equal(importeALetra('110.00'), 'CIENTO DIEZ PESOS 00/100 M.N.');
    assert.equal(importeALetra('21.50'), 'VEINTIÚN PESOS 50/100 M.N.');
    assert.equal(importeALetra('1'), 'UN PESO 00/100 M.N.');
    assert.equal(importeALetra('1000000'), 'UN MILLÓN DE PESOS 00/100 M.N.');
    assert.deepEqual(repartir('10.00', ['33.33', '33.33', '33.34']), ['3.33', '3.33', '3.34']);
    assert.equal(fechaCfdi('2026-12-01 13:10:00.000'), '2026-12-01T13:10:00');
  });
});

describe('Receptor de la factura', () => {
  it('usa público en general cuando no hay cliente', () => {
    const receptor = receptorDeFactura(null, undefined, emisor);

    assert.deepEqual(receptor, { rfc: 'XAXX010101000', nombre: 'PUBLICO EN GENERAL', regimenFiscal: '616', usoCfdi: 'S01', codigoPostal: emisor.lugarExpedicion });
    assert.throws(() => receptorDeFactura(null, 'G03', emisor), BadRequestException);
  });

  it('copia los datos fiscales del cliente y respeta el uso elegido', () => {
    assert.equal(receptorDeFactura(cliente, undefined, emisor).usoCfdi, 'G03');
    assert.equal(receptorDeFactura(cliente, 'G01', emisor).usoCfdi, 'G01');
    assert.equal(receptorDeFactura(cliente, undefined, emisor).nombre, 'CARLOS HERNANDEZ MENDEZ');
  });

  it('rechaza clientes inactivos, incompletos o con un uso que no les aplica', () => {
    assert.throws(() => receptorDeFactura({ ...cliente, activo: 0 }, undefined, emisor), ConflictException);
    assert.throws(() => receptorDeFactura({ ...cliente, codigoPostal: null }, undefined, emisor), ConflictException);
    // D01 (honorarios médicos) solo aplica a personas físicas.
    assert.throws(() => receptorDeFactura({ ...cliente, rfc: 'ABC010101AB1', regimenFiscal: '601' }, 'D01', emisor), BadRequestException);
  });
});

describe('Datos fiscales de clientes', () => {
  it('valida que el régimen corresponda al tipo de persona', () => {
    assert.doesNotThrow(() => validarCoherenciaFiscal({ rfc: 'HEMC900101ABC', regimenFiscal: '612', usoCfdi: 'G03' }));
    assert.doesNotThrow(() => validarCoherenciaFiscal({ rfc: 'ABC010101AB1', regimenFiscal: '601', usoCfdi: 'G03' }));
    assert.doesNotThrow(() => validarCoherenciaFiscal({ rfc: null, regimenFiscal: null, usoCfdi: null }));
    assert.throws(() => validarCoherenciaFiscal({ rfc: 'HEMC900101ABC', regimenFiscal: '601', usoCfdi: null }), BadRequestException);
    assert.throws(() => validarCoherenciaFiscal({ rfc: null, regimenFiscal: '612', usoCfdi: null }), BadRequestException);
  });
});
