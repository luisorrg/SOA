
import { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  FileText,
  ReceiptText,
  X,
  Eye,
  Filter,
  CheckCircle2,
  Clock,
  CircleDollarSign,
  Download
} from 'lucide-react';

import './facturacion.css';

type InvoiceStatus = 'BORRADOR' | 'EMITIDA' | 'CANCELADA';
type ReceiptType = 'TICKET' | 'RECIBO' | 'NOTA';
type Section = 'FACTURAS' | 'COMPROBANTES';

type Sale = {
  id: number;
  folio: string;
  cliente: string;
  total: number;
  estado: 'PAGADA' | 'PARCIAL' | 'PENDIENTE';
};

type Invoice = {
  id: number;
  folio: string;
  ventaId: number;
  ventaFolio: string;
  cliente: string;
  rfcReceptor: string;
  razonSocial: string;
  regimenFiscal: string;
  usoCfdi: string;
  subtotal: number;
  impuestos: number;
  total: number;
  estado: InvoiceStatus;
  fecha: string;
};

type Receipt = {
  id: number;
  folio: string;
  ventaId: number;
  ventaFolio: string;
  cliente: string;
  tipo: ReceiptType;
  monto: number;
  estado: 'EMITIDO' | 'CANCELADO';
  fecha: string;
};

const initialSales: Sale[] = [
  {
    id: 1,
    folio: 'V-20261201-0001',
    cliente: 'Carlos Hernández',
    total: 110,
    estado: 'PAGADA'
  },
  {
    id: 2,
    folio: 'V-20261201-0002',
    cliente: 'Público en general',
    total: 110,
    estado: 'PARCIAL'
  },
  {
    id: 3,
    folio: 'V-20261202-0001',
    cliente: 'Ana Martínez',
    total: 175,
    estado: 'PENDIENTE'
  },
  {
    id: 4,
    folio: 'V-20261202-0002',
    cliente: 'Público en general',
    total: 240,
    estado: 'PAGADA'
  }
];

const initialInvoices: Invoice[] = [
  {
    id: 1,
    folio: 'FAC-20261201-0001',
    ventaId: 1,
    ventaFolio: 'V-20261201-0001',
    cliente: 'Carlos Hernández',
    rfcReceptor: 'HEMC900101ABC',
    razonSocial: 'Carlos Hernández',
    regimenFiscal: '605',
    usoCfdi: 'G03',
    subtotal: 110,
    impuestos: 0,
    total: 110,
    estado: 'BORRADOR',
    fecha: '2026-12-01'
  }
];

const initialReceipts: Receipt[] = [
  {
    id: 1,
    folio: 'T-20261201-0001',
    ventaId: 1,
    ventaFolio: 'V-20261201-0001',
    cliente: 'Carlos Hernández',
    tipo: 'TICKET',
    monto: 110,
    estado: 'EMITIDO',
    fecha: '2026-12-01'
  },
  {
    id: 2,
    folio: 'T-20261201-0002',
    ventaId: 2,
    ventaFolio: 'V-20261201-0002',
    cliente: 'Público en general',
    tipo: 'RECIBO',
    monto: 50,
    estado: 'EMITIDO',
    fecha: '2026-12-01'
  }
];

const money = (value: number) =>
  value.toLocaleString('es-MX', {
    style: 'currency',
    currency: 'MXN'
  });

const dateLabel = (value: string) =>
  new Date(`${value}T12:00:00`).toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

export default function Facturacion() {
  const [sales] = useState<Sale[]>(initialSales);
  const [invoices, setInvoices] = useState<Invoice[]>(initialInvoices);
  const [receipts, setReceipts] = useState<Receipt[]>(initialReceipts);

  const [section, setSection] = useState<Section>('FACTURAS');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('TODOS');

  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<Receipt | null>(null);

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [saleId, setSaleId] = useState('');
  const [rfc, setRfc] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [regimen, setRegimen] = useState('605');
  const [cfdiUse, setCfdiUse] = useState('G03');

  const [receiptSaleId, setReceiptSaleId] = useState('');
  const [receiptType, setReceiptType] = useState<ReceiptType>('TICKET');

  const invoicedSaleIds = invoices.map(invoice => invoice.ventaId);

  const availableSalesForInvoice = sales.filter(
    sale =>
      sale.estado === 'PAGADA' &&
      !invoicedSaleIds.includes(sale.id)
  );

  const availableSalesForReceipt = sales.filter(
    sale => sale.estado !== 'PENDIENTE'
  );

  const selectedSale = sales.find(
    sale => sale.id === Number(saleId)
  );

  const selectedReceiptSale = sales.find(
    sale => sale.id === Number(receiptSaleId)
  );

  const filteredInvoices = useMemo(() => {
    return invoices.filter(invoice => {
      const text = [
        invoice.folio,
        invoice.ventaFolio,
        invoice.cliente,
        invoice.rfcReceptor
      ].join(' ').toLowerCase();

      const matchesQuery = text.includes(query.toLowerCase());
      const matchesStatus =
        statusFilter === 'TODOS' ||
        invoice.estado === statusFilter;

      return matchesQuery && matchesStatus;
    });
  }, [invoices, query, statusFilter]);

  const filteredReceipts = useMemo(() => {
    return receipts.filter(receipt => {
      const text = [
        receipt.folio,
        receipt.ventaFolio,
        receipt.cliente,
        receipt.tipo
      ].join(' ').toLowerCase();

      const matchesQuery = text.includes(query.toLowerCase());
      const matchesStatus =
        statusFilter === 'TODOS' ||
        receipt.estado === statusFilter;

      return matchesQuery && matchesStatus;
    });
  }, [receipts, query, statusFilter]);

  const totalInvoiced = invoices
    .filter(invoice => invoice.estado !== 'CANCELADA')
    .reduce((sum, invoice) => sum + invoice.total, 0);

  function openInvoiceModal() {
    setError('');
    setSaleId('');
    setRfc('');
    setBusinessName('');
    setRegimen('605');
    setCfdiUse('G03');
    setShowInvoiceModal(true);
  }

  function createInvoice() {
    setError('');

    const sale = sales.find(item => item.id === Number(saleId));

    if (!sale) {
      setError('Selecciona una venta válida.');
      return;
    }

    if (sale.estado !== 'PAGADA') {
      setError('Solo se pueden facturar ventas pagadas.');
      return;
    }

    if (invoices.some(invoice => invoice.ventaId === sale.id)) {
      setError('Esta venta ya cuenta con una factura.');
      return;
    }

    if (rfc.trim().length < 12 || rfc.trim().length > 13) {
      setError('Ingresa un RFC válido de 12 o 13 caracteres.');
      return;
    }

    if (!businessName.trim()) {
      setError('Ingresa la razón social del receptor.');
      return;
    }

    const nextNumber = invoices.length + 1;

    const invoice: Invoice = {
      id: Date.now(),
      folio: `FAC-20261205-${String(nextNumber).padStart(4, '0')}`,
      ventaId: sale.id,
      ventaFolio: sale.folio,
      cliente: sale.cliente,
      rfcReceptor: rfc.trim().toUpperCase(),
      razonSocial: businessName.trim(),
      regimenFiscal: regimen,
      usoCfdi: cfdiUse,
      subtotal: sale.total,
      impuestos: 0,
      total: sale.total,
      estado: 'BORRADOR',
      fecha: '2026-12-05'
    };

    setInvoices(current => [invoice, ...current]);
    setShowInvoiceModal(false);
    setNotice('Factura registrada como borrador.');
  }

  function openReceiptModal() {
    setError('');
    setReceiptSaleId('');
    setReceiptType('TICKET');
    setShowReceiptModal(true);
  }

  function createReceipt() {
    setError('');

    const sale = sales.find(
      item => item.id === Number(receiptSaleId)
    );

    if (!sale) {
      setError('Selecciona una venta válida.');
      return;
    }

    if (sale.estado === 'PENDIENTE') {
      setError('La venta debe tener al menos un pago registrado.');
      return;
    }

    const nextNumber = receipts.length + 1;

    const receipt: Receipt = {
      id: Date.now(),
      folio: `T-20261205-${String(nextNumber).padStart(4, '0')}`,
      ventaId: sale.id,
      ventaFolio: sale.folio,
      cliente: sale.cliente,
      tipo: receiptType,
      monto: sale.total,
      estado: 'EMITIDO',
      fecha: '2026-12-05'
    };

    setReceipts(current => [receipt, ...current]);
    setShowReceiptModal(false);
    setNotice(`${receiptType} registrado correctamente.`);
  }

  function exportInvoiceInfo(invoice: Invoice) {
    const content = [
      'COMPROBANTE DE FACTURACIÓN - DEMOSTRACIÓN',
      `Folio: ${invoice.folio}`,
      `Venta: ${invoice.ventaFolio}`,
      `Cliente: ${invoice.cliente}`,
      `RFC: ${invoice.rfcReceptor}`,
      `Razón social: ${invoice.razonSocial}`,
      `Régimen fiscal: ${invoice.regimenFiscal}`,
      `Uso CFDI: ${invoice.usoCfdi}`,
      `Subtotal: ${money(invoice.subtotal)}`,
      `Impuestos: ${money(invoice.impuestos)}`,
      `Total: ${money(invoice.total)}`,
      `Estado: ${invoice.estado}`,
      `Fecha: ${dateLabel(invoice.fecha)}`,
      '',
      'Este documento es una representación de demostración.',
      'No es un CFDI timbrado por el SAT.'
    ].join('\n');

    const blob = new Blob([content], {
      type: 'text/plain;charset=utf-8'
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `${invoice.folio}.txt`;
    link.click();

    URL.revokeObjectURL(url);
  }

  return (
    <div className="fe04-billing">

      {/* ENCABEZADO */}
      <div className="fe04-billing-heading">
        <div>
          <h2>Facturación</h2>
          <p>
            Administra las facturas y comprobantes generados
            a partir de las ventas.
          </p>
        </div>

        <div className="fe04-billing-actions">
          <button
            className="fe04-billing-secondary"
            onClick={openReceiptModal}
          >
            <ReceiptText size={16} />
            Nuevo comprobante
          </button>

          <button
            className="fe04-billing-primary"
            onClick={openInvoiceModal}
            disabled={availableSalesForInvoice.length === 0}
          >
            <Plus size={17} />
            Nueva factura
          </button>
        </div>
      </div>

      {/* AVISO */}
      {notice && (
        <div className="fe04-billing-notice">
          <CheckCircle2 size={17} />
          <span>{notice}</span>
          <button onClick={() => setNotice('')}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* INDICADORES */}
      <div className="fe04-billing-stats">

        <article className="fe04-billing-stat">
          <span className="fe04-billing-stat-icon">
            <FileText size={20} />
          </span>
          <div>
            <small>Facturas registradas</small>
            <strong>{invoices.length}</strong>
            <em>Incluye borradores</em>
          </div>
        </article>

        <article className="fe04-billing-stat">
          <span className="fe04-billing-stat-icon green">
            <CircleDollarSign size={20} />
          </span>
          <div>
            <small>Total facturado</small>
            <strong>{money(totalInvoiced)}</strong>
            <em>Sin facturas canceladas</em>
          </div>
        </article>

        <article className="fe04-billing-stat">
          <span className="fe04-billing-stat-icon gold">
            <Clock size={20} />
          </span>
          <div>
            <small>En borrador</small>
            <strong>
              {invoices.filter(item => item.estado === 'BORRADOR').length}
            </strong>
            <em>Pendientes de emisión</em>
          </div>
        </article>

        <article className="fe04-billing-stat">
          <span className="fe04-billing-stat-icon clay">
            <ReceiptText size={20} />
          </span>
          <div>
            <small>Comprobantes</small>
            <strong>{receipts.length}</strong>
            <em>Tickets, recibos y notas</em>
          </div>
        </article>

      </div>

      {/* PESTAÑAS */}
      <section className="fe04-billing-panel">

        <div className="fe04-billing-tabs">
          <button
            className={section === 'FACTURAS' ? 'active' : ''}
            onClick={() => {
              setSection('FACTURAS');
              setQuery('');
              setStatusFilter('TODOS');
            }}
          >
            <FileText size={16} />
            Facturas
            <span>{invoices.length}</span>
          </button>

          <button
            className={section === 'COMPROBANTES' ? 'active' : ''}
            onClick={() => {
              setSection('COMPROBANTES');
              setQuery('');
              setStatusFilter('TODOS');
            }}
          >
            <ReceiptText size={16} />
            Comprobantes
            <span>{receipts.length}</span>
          </button>
        </div>

        {/* CABECERA DE TABLA */}
        <div className="fe04-billing-panel-heading">
          <div>
            <h3>
              {section === 'FACTURAS'
                ? 'Historial de facturas'
                : 'Historial de comprobantes'}
            </h3>
            <p>
              {section === 'FACTURAS'
                ? 'Consulta los documentos fiscales registrados.'
                : 'Consulta los tickets, recibos y notas de venta.'}
            </p>
          </div>

          <span className="fe04-billing-count">
            {section === 'FACTURAS'
              ? filteredInvoices.length
              : filteredReceipts.length} resultados
          </span>
        </div>

        {/* FILTROS */}
        <div className="fe04-billing-toolbar">

          <label className="fe04-billing-search">
            <Search size={17} />
            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder={
                section === 'FACTURAS'
                  ? 'Buscar factura, venta, cliente o RFC...'
                  : 'Buscar comprobante, venta o cliente...'
              }
            />
          </label>

          <label className="fe04-billing-filter">
            <Filter size={16} />
            <select
              value={statusFilter}
              onChange={event => setStatusFilter(event.target.value)}
            >
              <option value="TODOS">Todos los estados</option>
              {section === 'FACTURAS' ? (
                <>
                  <option value="BORRADOR">Borrador</option>
                  <option value="EMITIDA">Emitida</option>
                  <option value="CANCELADA">Cancelada</option>
                </>
              ) : (
                <>
                  <option value="EMITIDO">Emitido</option>
                  <option value="CANCELADO">Cancelado</option>
                </>
              )}
            </select>
          </label>

        </div>

        {/* TABLA DE FACTURAS */}
        {section === 'FACTURAS' && (
          <div className="fe04-billing-table-wrap">
            <table className="fe04-billing-table">
              <thead>
                <tr>
                  <th>Folio</th>
                  <th>Venta / Cliente</th>
                  <th>RFC receptor</th>
                  <th>Fecha</th>
                  <th>Total</th>
                  <th>Estado</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {filteredInvoices.map(invoice => (
                  <tr key={invoice.id}>
                    <td>
                      <strong className="fe04-billing-folio">
                        {invoice.folio}
                      </strong>
                    </td>

                    <td>
                      <strong>{invoice.ventaFolio}</strong>
                      <small>{invoice.cliente}</small>
                    </td>

                    <td>{invoice.rfcReceptor}</td>
                    <td>{dateLabel(invoice.fecha)}</td>

                    <td className="fe04-billing-amount">
                      {money(invoice.total)}
                    </td>

                    <td>
                      <span
                        className={`fe04-billing-status ${invoice.estado.toLowerCase()}`}
                      >
                        {invoice.estado.charAt(0) +
                          invoice.estado.slice(1).toLowerCase()}
                      </span>
                    </td>

                    <td>
                      <button
                        className="fe04-billing-icon-btn"
                        title="Ver detalle"
                        onClick={() => setSelectedInvoice(invoice)}
                      >
                        <Eye size={17} />
                      </button>
                    </td>
                  </tr>
                ))}

                {filteredInvoices.length === 0 && (
                  <tr>
                    <td colSpan={7} className="fe04-billing-empty">
                      No se encontraron facturas.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TABLA DE COMPROBANTES */}
        {section === 'COMPROBANTES' && (
          <div className="fe04-billing-table-wrap">
            <table className="fe04-billing-table">
              <thead>
                <tr>
                  <th>Folio</th>
                  <th>Venta / Cliente</th>
                  <th>Tipo</th>
                  <th>Fecha</th>
                  <th>Monto</th>
                  <th>Estado</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {filteredReceipts.map(receipt => (
                  <tr key={receipt.id}>
                    <td>
                      <strong className="fe04-billing-folio">
                        {receipt.folio}
                      </strong>
                    </td>

                    <td>
                      <strong>{receipt.ventaFolio}</strong>
                      <small>{receipt.cliente}</small>
                    </td>

                    <td>
                      <span className="fe04-billing-type">
                        {receipt.tipo}
                      </span>
                    </td>

                    <td>{dateLabel(receipt.fecha)}</td>

                    <td className="fe04-billing-amount">
                      {money(receipt.monto)}
                    </td>

                    <td>
                      <span
                        className={`fe04-billing-status ${receipt.estado.toLowerCase()}`}
                      >
                        {receipt.estado.charAt(0) +
                          receipt.estado.slice(1).toLowerCase()}
                      </span>
                    </td>

                    <td>
                      <button
                        className="fe04-billing-icon-btn"
                        title="Ver detalle"
                        onClick={() => setSelectedReceipt(receipt)}
                      >
                        <Eye size={17} />
                      </button>
                    </td>
                  </tr>
                ))}

                {filteredReceipts.length === 0 && (
                  <tr>
                    <td colSpan={7} className="fe04-billing-empty">
                      No se encontraron comprobantes.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

      </section>

      {/* MODAL NUEVA FACTURA */}
      {showInvoiceModal && (
        <div
          className="fe04-billing-overlay"
          onClick={() => setShowInvoiceModal(false)}
        >
          <section
            className="fe04-billing-modal"
            onClick={event => event.stopPropagation()}
          >
            <div className="fe04-billing-modal-head">
              <div>
                <span className="fe04-billing-modal-label">
                  REGISTRO FISCAL
                </span>
                <h3>Nueva factura</h3>
              </div>

              <button
                className="fe04-billing-close"
                onClick={() => setShowInvoiceModal(false)}
              >
                <X size={19} />
              </button>
            </div>

            <p className="fe04-billing-modal-copy">
              Selecciona una venta pagada y captura los datos fiscales
              del receptor.
            </p>

            <label className="fe04-billing-field">
              Venta pagada

              <select
                value={saleId}
                onChange={event => setSaleId(event.target.value)}
              >
                <option value="">Selecciona una venta</option>
                {availableSalesForInvoice.map(sale => (
                  <option key={sale.id} value={sale.id}>
                    {sale.folio} · {sale.cliente} · {money(sale.total)}
                  </option>
                ))}
              </select>
            </label>

            {selectedSale && (
              <div className="fe04-billing-sale-summary">
                <div>
                  <small>Cliente</small>
                  <strong>{selectedSale.cliente}</strong>
                </div>
                <div>
                  <small>Total de venta</small>
                  <strong>{money(selectedSale.total)}</strong>
                </div>
              </div>
            )}

            <label className="fe04-billing-field">
              RFC del receptor

              <input
                value={rfc}
                maxLength={13}
                onChange={event => setRfc(event.target.value.toUpperCase())}
                placeholder="Ej. XAXX010101000"
              />
            </label>

            <label className="fe04-billing-field">
              Razón social

              <input
                value={businessName}
                onChange={event => setBusinessName(event.target.value)}
                placeholder="Nombre o razón social del receptor"
              />
            </label>

            <label className="fe04-billing-field">
              Régimen fiscal

              <select
                value={regimen}
                onChange={event => setRegimen(event.target.value)}
              >
                <option value="601">601 - General de Ley Personas Morales</option>
                <option value="603">603 - Personas Morales con Fines no Lucrativos</option>
                <option value="605">605 - Sueldos y Salarios</option>
                <option value="606">606 - Arrendamiento</option>
                <option value="612">612 - Personas Físicas con Actividades Empresariales</option>
                <option value="616">616 - Sin obligaciones fiscales</option>
                <option value="621">621 - Incorporación Fiscal</option>
              </select>
            </label>

            <label className="fe04-billing-field">
              Uso del CFDI

              <select
                value={cfdiUse}
                onChange={event => setCfdiUse(event.target.value)}
              >
                <option value="G01">G01 - Adquisición de mercancías</option>
                <option value="G02">G02 - Devoluciones, descuentos o bonificaciones</option>
                <option value="G03">G03 - Gastos en general</option>
                <option value="S01">S01 - Sin efectos fiscales</option>
                <option value="CP01">CP01 - Pagos</option>
              </select>
            </label>

            {error && (
              <div className="fe04-billing-error">{error}</div>
            )}

            <div className="fe04-billing-modal-actions">
              <button
                className="fe04-billing-secondary"
                onClick={() => setShowInvoiceModal(false)}
              >
                Cancelar
              </button>

              <button
                className="fe04-billing-primary"
                onClick={createInvoice}
              >
                <CheckCircle2 size={16} />
                Registrar borrador
              </button>
            </div>

            <p className="fe04-billing-demo-note">
              El registro es de demostración. No genera un CFDI timbrado
              ni envía información al SAT.
            </p>
          </section>
        </div>
      )}

      {/* MODAL NUEVO COMPROBANTE */}
      {showReceiptModal && (
        <div
          className="fe04-billing-overlay"
          onClick={() => setShowReceiptModal(false)}
        >
          <section
            className="fe04-billing-modal"
            onClick={event => event.stopPropagation()}
          >
            <div className="fe04-billing-modal-head">
              <div>
                <span className="fe04-billing-modal-label">
                  DOCUMENTO DE VENTA
                </span>
                <h3>Nuevo comprobante</h3>
              </div>

              <button
                className="fe04-billing-close"
                onClick={() => setShowReceiptModal(false)}
              >
                <X size={19} />
              </button>
            </div>

            <p className="fe04-billing-modal-copy">
              Selecciona la venta y el tipo de comprobante que deseas registrar.
            </p>

            <label className="fe04-billing-field">
              Venta

              <select
                value={receiptSaleId}
                onChange={event => setReceiptSaleId(event.target.value)}
              >
                <option value="">Selecciona una venta</option>
                {availableSalesForReceipt.map(sale => (
                  <option key={sale.id} value={sale.id}>
                    {sale.folio} · {sale.cliente} · {money(sale.total)}
                  </option>
                ))}
              </select>
            </label>

            {selectedReceiptSale && (
              <div className="fe04-billing-sale-summary">
                <div>
                  <small>Cliente</small>
                  <strong>{selectedReceiptSale.cliente}</strong>
                </div>
                <div>
                  <small>Total de venta</small>
                  <strong>{money(selectedReceiptSale.total)}</strong>
                </div>
              </div>
            )}

            <label className="fe04-billing-field">
              Tipo de comprobante

              <select
                value={receiptType}
                onChange={event =>
                  setReceiptType(event.target.value as ReceiptType)
                }
              >
                <option value="TICKET">Ticket</option>
                <option value="RECIBO">Recibo</option>
                <option value="NOTA">Nota</option>
              </select>
            </label>

            {error && (
              <div className="fe04-billing-error">{error}</div>
            )}

            <div className="fe04-billing-modal-actions">
              <button
                className="fe04-billing-secondary"
                onClick={() => setShowReceiptModal(false)}
              >
                Cancelar
              </button>

              <button
                className="fe04-billing-primary"
                onClick={createReceipt}
              >
                <CheckCircle2 size={16} />
                Registrar comprobante
              </button>
            </div>

            <p className="fe04-billing-demo-note">
              Este comprobante es local y de demostración.
            </p>
          </section>
        </div>
      )}

      {/* DETALLE FACTURA */}
      {selectedInvoice && (
        <div
          className="fe04-billing-overlay"
          onClick={() => setSelectedInvoice(null)}
        >
          <section
            className="fe04-billing-modal"
            onClick={event => event.stopPropagation()}
          >
            <div className="fe04-billing-modal-head">
              <div>
                <span className="fe04-billing-modal-label">
                  DETALLE DE FACTURA
                </span>
                <h3>{selectedInvoice.folio}</h3>
              </div>

              <button
                className="fe04-billing-close"
                onClick={() => setSelectedInvoice(null)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="fe04-billing-detail-grid">
              <div>
                <small>Venta relacionada</small>
                <strong>{selectedInvoice.ventaFolio}</strong>
              </div>
              <div>
                <small>Fecha</small>
                <strong>{dateLabel(selectedInvoice.fecha)}</strong>
              </div>
              <div>
                <small>RFC receptor</small>
                <strong>{selectedInvoice.rfcReceptor}</strong>
              </div>
              <div>
                <small>Razón social</small>
                <strong>{selectedInvoice.razonSocial}</strong>
              </div>
              <div>
                <small>Régimen fiscal</small>
                <strong>{selectedInvoice.regimenFiscal}</strong>
              </div>
              <div>
                <small>Uso CFDI</small>
                <strong>{selectedInvoice.usoCfdi}</strong>
              </div>
              <div>
                <small>Estado</small>
                <strong>{selectedInvoice.estado}</strong>
              </div>
            </div>

            <div className="fe04-billing-total-lines">
              <div>
                <span>Subtotal</span>
                <strong>{money(selectedInvoice.subtotal)}</strong>
              </div>
              <div>
                <span>Impuestos</span>
                <strong>{money(selectedInvoice.impuestos)}</strong>
              </div>
              <div className="grand">
                <span>Total</span>
                <strong>{money(selectedInvoice.total)}</strong>
              </div>
            </div>

            <button
              className="fe04-billing-download"
              onClick={() => exportInvoiceInfo(selectedInvoice)}
            >
              <Download size={16} />
              Descargar información demo
            </button>

            <p className="fe04-billing-demo-note">
              Este registro no es un CFDI timbrado. Para emitir facturas
              fiscales reales se requiere integrar un PAC autorizado.
            </p>
          </section>
        </div>
      )}

      {/* DETALLE COMPROBANTE */}
      {selectedReceipt && (
        <div
          className="fe04-billing-overlay"
          onClick={() => setSelectedReceipt(null)}
        >
          <section
            className="fe04-billing-modal"
            onClick={event => event.stopPropagation()}
          >
            <div className="fe04-billing-modal-head">
              <div>
                <span className="fe04-billing-modal-label">
                  DETALLE DE COMPROBANTE
                </span>
                <h3>{selectedReceipt.folio}</h3>
              </div>

              <button
                className="fe04-billing-close"
                onClick={() => setSelectedReceipt(null)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="fe04-billing-detail-grid">
              <div>
                <small>Venta relacionada</small>
                <strong>{selectedReceipt.ventaFolio}</strong>
              </div>
              <div>
                <small>Cliente</small>
                <strong>{selectedReceipt.cliente}</strong>
              </div>
              <div>
                <small>Tipo</small>
                <strong>{selectedReceipt.tipo}</strong>
              </div>
              <div>
                <small>Fecha</small>
                <strong>{dateLabel(selectedReceipt.fecha)}</strong>
              </div>
              <div>
                <small>Estado</small>
                <strong>{selectedReceipt.estado}</strong>
              </div>
            </div>

            <div className="fe04-billing-detail-total">
              <small>Monto del comprobante</small>
              <strong>{money(selectedReceipt.monto)}</strong>
            </div>

            <p className="fe04-billing-demo-note">
              Información de demostración. No representa un documento fiscal
              timbrado.
            </p>
          </section>
        </div>
      )}

    </div>
  );
}
