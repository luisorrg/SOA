
import { useCallback, useEffect, useMemo, useState } from 'react';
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
  Download,
  FileCode2,
  UserPlus
} from 'lucide-react';

import './facturacion.css';
import '../clientes/clientes.css';
import ClienteFormModal from '../clientes/ClienteFormModal';
import {
  API_IV04,
  aNumero,
  descargarComprobantePdf,
  descargarFacturaPdf,
  descargarFacturaXml,
  emitirComprobante,
  emitirFactura,
  listarClientes,
  listarComprobantes,
  listarFacturas,
  listarVentas,
  obtenerCatalogosFiscales,
  obtenerFactura,
  type CatalogosFiscales,
  type ClienteApi,
  type DocumentoApi
} from '../../../services/ventas.service';

type InvoiceStatus = string;
type ReceiptType = 'TICKET' | 'RECIBO' | 'NOTA';
type Section = 'FACTURAS' | 'COMPROBANTES';

type Sale = {
  id: number;
  folio: string;
  clienteId: number | null;
  cliente: string;
  total: number;
  estado: string;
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
  estado: string;
  fecha: string;
};

// Datos reales: IV-05 (facturas y comprobantes) en la API agrupada, puerto 3010.
// Las descargas (PDF y XML con estructura CFDI 4.0) son documentos de prueba: no se timbran ante el SAT.
function aFactura(doc: DocumentoApi): Invoice {
  const total = aNumero(doc.totalVenta ?? doc.monto);
  return {
    id: Number(doc.id),
    folio: String(doc.folio),
    ventaId: Number(doc.ventaId),
    ventaFolio: String(doc.ventaFolio ?? `Venta #${doc.ventaId}`),
    cliente: String(doc.cliente ?? doc.razonSocial ?? 'Público en general'),
    rfcReceptor: String(doc.rfcReceptor ?? 'XAXX010101000'),
    razonSocial: String(doc.razonSocial ?? 'PUBLICO EN GENERAL'),
    regimenFiscal: String(doc.regimenFiscal ?? '—'),
    usoCfdi: String(doc.usoCfdi ?? '—'),
    subtotal: aNumero(doc.subtotal ?? doc.monto),
    impuestos: aNumero(doc.impuestos),
    total,
    estado: String(doc.estado ?? ''),
    fecha: String(doc.fecha ?? '').slice(0, 10)
  };
}

function aComprobante(doc: DocumentoApi): Receipt {
  return {
    id: Number(doc.id),
    folio: String(doc.folio),
    ventaId: Number(doc.ventaId),
    ventaFolio: String(doc.ventaFolio ?? `Venta #${doc.ventaId}`),
    cliente: String(doc.cliente ?? 'Público en general'),
    tipo: String(doc.tipo ?? 'TICKET') as ReceiptType,
    monto: aNumero(doc.monto),
    estado: String(doc.estado ?? ''),
    fecha: String(doc.fecha ?? '').slice(0, 10)
  };
}

const money = (value: number) =>
  value.toLocaleString('es-MX', {
    style: 'currency',
    currency: 'MXN'
  });

const dateLabel = (value: string) =>
  !value ? '—' : new Date(`${value}T12:00:00`).toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

export default function Facturacion() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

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
  const [receiver, setReceiver] = useState<'PUBLICO' | 'CLIENTE'>('PUBLICO');
  const [clientId, setClientId] = useState('');
  const [cfdiUse, setCfdiUse] = useState('G03');
  const [clients, setClients] = useState<ClienteApi[]>([]);
  const [catalogs, setCatalogs] = useState<CatalogosFiscales | null>(null);
  const [showClientForm, setShowClientForm] = useState(false);
  const [downloading, setDownloading] = useState('');

  const [receiptSaleId, setReceiptSaleId] = useState('');
  const [receiptType, setReceiptType] = useState<ReceiptType>('TICKET');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ventas, facturas, comprobantes] = await Promise.all([
        listarVentas(),
        listarFacturas(),
        listarComprobantes()
      ]);
      // Los clientes son opcionales: si fallan, se puede facturar a público en general.
      listarClientes().then(setClients).catch(() => setClients([]));
      setSales(
        ventas.map(v => ({
          id: Number(v.id),
          folio: v.folio,
          clienteId: v.clienteId ?? null,
          cliente: v.cliente ?? 'Público en general',
          total: aNumero(v.total),
          estado: v.estado
        }))
      );
      setInvoices(facturas.map(aFactura));
      setReceipts(comprobantes.map(aComprobante));
    } catch (err) {
      setError(err instanceof Error ? `${err.message} (IV-05 en ${API_IV04})` : 'No se pudo consultar IV-05.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    obtenerCatalogosFiscales().then(setCatalogs).catch(() => setCatalogs(null));
  }, [loadData]);

  async function download(key: string, action: () => Promise<void>) {
    setDownloading(key);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo descargar el archivo.');
    } finally {
      setDownloading('');
    }
  }

  const billableClients = clients.filter(client => client.activo && client.datosFiscalesCompletos);
  const selectedClient = clients.find(client => client.id === Number(clientId));
  const clientPersona = selectedClient?.rfc?.length === 12 ? 'M' : 'F';
  const cfdiUses = (catalogs?.usosCfdi ?? []).filter(use => use.personas.includes(clientPersona));

  async function openInvoice(invoice: Invoice) {
    setSelectedInvoice(invoice);
    try {
      setSelectedInvoice(aFactura(await obtenerFactura(invoice.id)));
    } catch {
      // Se conserva el resumen.
    }
  }

  const invoicedSaleIds = invoices.map(invoice => invoice.ventaId);

  const availableSalesForInvoice = sales.filter(
    sale =>
      sale.estado === 'PAGADA' &&
      !invoicedSaleIds.includes(sale.id)
  );

  const availableSalesForReceipt = sales.filter(
    sale => sale.estado === 'PAGADA' || sale.estado === 'PARCIAL'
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
    setReceiver('PUBLICO');
    setClientId('');
    setCfdiUse('G03');
    setShowInvoiceModal(true);
  }

  // Al elegir la venta se propone su cliente como receptor (si tiene datos fiscales).
  function chooseSale(value: string) {
    setSaleId(value);
    const sale = sales.find(item => item.id === Number(value));
    const client = clients.find(item => item.id === sale?.clienteId);
    if (client?.activo && client.datosFiscalesCompletos) {
      chooseClient(String(client.id));
      setReceiver('CLIENTE');
    }
  }

  function chooseClient(value: string) {
    setClientId(value);
    const client = clients.find(item => item.id === Number(value));
    setCfdiUse(client?.usoCfdi ?? 'G03');
  }

  async function createInvoice() {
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

    if (receiver === 'CLIENTE' && !selectedClient) {
      setError('Selecciona el cliente que recibirá la factura.');
      return;
    }

    setSaving(true);
    try {
      const factura = await emitirFactura(
        sale.id,
        receiver === 'CLIENTE' ? { clienteId: selectedClient?.id, usoCfdi: cfdiUse } : {}
      );
      setShowInvoiceModal(false);
      setNotice(`Factura ${factura.folio} generada a ${receiver === 'CLIENTE' ? selectedClient?.razonSocial : 'público en general'}. Ya puedes descargar su PDF y XML.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar la factura.');
    } finally {
      setSaving(false);
    }
  }

  function openReceiptModal() {
    setError('');
    setReceiptSaleId('');
    setReceiptType('TICKET');
    setShowReceiptModal(true);
  }

  async function createReceipt() {
    setError('');

    const sale = sales.find(item => item.id === Number(receiptSaleId));

    if (!sale) {
      setError('Selecciona una venta válida.');
      return;
    }

    if (sale.estado !== 'PAGADA' && sale.estado !== 'PARCIAL') {
      setError('La venta debe tener al menos un pago aplicado.');
      return;
    }

    setSaving(true);
    try {
      const comprobante = await emitirComprobante(sale.id, receiptType);
      setShowReceiptModal(false);
      setNotice(`${receiptType} ${comprobante.folio} generado correctamente.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar el comprobante.');
    } finally {
      setSaving(false);
    }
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

      {error && !showInvoiceModal && !showReceiptModal && !selectedInvoice && !selectedReceipt && (
        <div className="fe04-billing-error">{error}</div>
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
            <em>{loading ? 'Cargando…' : 'Datos en tiempo real · IV-05'}</em>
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
                      <div className="fe04-billing-row-actions">
                        <button
                          className="fe04-billing-icon-btn"
                          title="Ver detalle"
                          onClick={() => void openInvoice(invoice)}
                        >
                          <Eye size={17} />
                        </button>
                        <button
                          className="fe04-billing-icon-btn"
                          title="Descargar PDF"
                          disabled={downloading === `fpdf-${invoice.id}`}
                          onClick={() => void download(`fpdf-${invoice.id}`, () => descargarFacturaPdf(invoice.id, invoice.folio))}
                        >
                          <Download size={16} />
                        </button>
                        <button
                          className="fe04-billing-icon-btn"
                          title="Descargar XML"
                          disabled={downloading === `fxml-${invoice.id}`}
                          onClick={() => void download(`fxml-${invoice.id}`, () => descargarFacturaXml(invoice.id, invoice.folio))}
                        >
                          <FileCode2 size={16} />
                        </button>
                      </div>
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
                      <div className="fe04-billing-row-actions">
                        <button
                          className="fe04-billing-icon-btn"
                          title="Ver detalle"
                          onClick={() => setSelectedReceipt(receipt)}
                        >
                          <Eye size={17} />
                        </button>
                        <button
                          className="fe04-billing-icon-btn"
                          title="Descargar PDF"
                          disabled={downloading === `cpdf-${receipt.id}`}
                          onClick={() => void download(`cpdf-${receipt.id}`, () => descargarComprobantePdf(receipt.id, receipt.folio))}
                        >
                          <Download size={16} />
                        </button>
                      </div>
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
              Selecciona una venta pagada y a quién se le factura.
            </p>

            <label className="fe04-billing-field">
              Venta pagada

              <select
                value={saleId}
                onChange={event => chooseSale(event.target.value)}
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

            <div className="fe04-billing-field">
              Receptor de la factura
            </div>
            <div className="fe04-billing-receiver">
              <button
                type="button"
                className={receiver === 'PUBLICO' ? 'active' : ''}
                onClick={() => setReceiver('PUBLICO')}
              >
                Público en general
                <small>RFC XAXX010101000 · uso S01</small>
              </button>
              <button
                type="button"
                className={receiver === 'CLIENTE' ? 'active' : ''}
                onClick={() => setReceiver('CLIENTE')}
              >
                Cliente registrado
                <small>{billableClients.length} con datos fiscales</small>
              </button>
            </div>

            {receiver === 'CLIENTE' && (
              <>
                <label className="fe04-billing-field">
                  Cliente
                  <select value={clientId} onChange={event => chooseClient(event.target.value)}>
                    <option value="">Selecciona un cliente</option>
                    {billableClients.map(client => (
                      <option key={client.id} value={client.id}>
                        {client.nombre} · {client.rfc}
                      </option>
                    ))}
                  </select>
                </label>

                <button type="button" className="fe04-billing-link" onClick={() => setShowClientForm(true)}>
                  <UserPlus size={13} /> Registrar un cliente nuevo
                </button>

                {selectedClient && (
                  <>
                    <div className="fe04-billing-sale-summary">
                      <div>
                        <small>Razón social</small>
                        <strong>{selectedClient.razonSocial}</strong>
                      </div>
                      <div>
                        <small>RFC · C.P.</small>
                        <strong>{selectedClient.rfc} · {selectedClient.codigoPostal}</strong>
                      </div>
                    </div>

                    <label className="fe04-billing-field">
                      Uso del CFDI
                      <select value={cfdiUse} onChange={event => setCfdiUse(event.target.value)}>
                        {cfdiUses.map(use => (
                          <option key={use.clave} value={use.clave}>{use.clave} · {use.descripcion}</option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
              </>
            )}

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
                onClick={() => void createInvoice()}
                disabled={saving}
              >
                <CheckCircle2 size={16} />
                {saving ? 'Generando…' : 'Generar factura'}
              </button>
            </div>

            <p className="fe04-billing-demo-note">
              Genera el PDF y el XML con la estructura del CFDI 4.0. Es un documento de prueba:
              no se timbra ni se envía al SAT.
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
                onClick={() => void createReceipt()}
                disabled={saving}
              >
                <CheckCircle2 size={16} />
                Registrar comprobante
              </button>
            </div>

            <p className="fe04-billing-demo-note">
              El comprobante se registra en IV-05 y ampara el total de la venta.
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
                <small>Estado</small>
                <strong>{selectedInvoice.estado}</strong>
              </div>
              <div>
                <small>Receptor</small>
                <strong>{selectedInvoice.razonSocial}</strong>
              </div>
              <div>
                <small>RFC</small>
                <strong>{selectedInvoice.rfcReceptor}</strong>
              </div>
              <div>
                <small>Régimen · Uso CFDI</small>
                <strong>{selectedInvoice.regimenFiscal} · {selectedInvoice.usoCfdi}</strong>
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

            <div className="fe04-billing-downloads">
              <button
                className="fe04-billing-download"
                disabled={downloading === `fpdf-${selectedInvoice.id}`}
                onClick={() => void download(`fpdf-${selectedInvoice.id}`, () => descargarFacturaPdf(selectedInvoice.id, selectedInvoice.folio))}
              >
                <Download size={16} />
                Descargar PDF
              </button>
              <button
                className="fe04-billing-download"
                disabled={downloading === `fxml-${selectedInvoice.id}`}
                onClick={() => void download(`fxml-${selectedInvoice.id}`, () => descargarFacturaXml(selectedInvoice.id, selectedInvoice.folio))}
              >
                <FileCode2 size={16} />
                Descargar XML
              </button>
            </div>

            {error && <div className="fe04-billing-error">{error}</div>}

            <p className="fe04-billing-demo-note">
              Documento de prueba sin timbre ni sello digital. Para emitir facturas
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

            <div className="fe04-billing-downloads single">
              <button
                className="fe04-billing-download"
                disabled={downloading === `cpdf-${selectedReceipt.id}`}
                onClick={() => void download(`cpdf-${selectedReceipt.id}`, () => descargarComprobantePdf(selectedReceipt.id, selectedReceipt.folio))}
              >
                <Download size={16} />
                Descargar PDF ({selectedReceipt.tipo.toLowerCase()})
              </button>
            </div>

            {error && <div className="fe04-billing-error">{error}</div>}

            <p className="fe04-billing-demo-note">
              Documento interno de IV-05. No representa un documento fiscal
              timbrado.
            </p>
          </section>
        </div>
      )}

      {showClientForm && (
        <ClienteFormModal
          catalogos={catalogs}
          onClose={() => setShowClientForm(false)}
          onSaved={client => {
            setShowClientForm(false);
            setClients(current => [...current, client]);
            if (client.datosFiscalesCompletos) {
              chooseClient(String(client.id));
              setCfdiUse(client.usoCfdi ?? 'G03');
            } else {
              setError(`"${client.nombre}" se registró sin datos fiscales completos; complétalos en Clientes para poder facturarle.`);
            }
          }}
        />
      )}

    </div>
  );
}
