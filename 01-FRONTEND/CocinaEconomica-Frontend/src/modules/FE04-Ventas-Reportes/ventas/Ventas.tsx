
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Eye,
  ReceiptText,
  TrendingUp,
  CircleDollarSign,
  ShoppingBag,
  X,
  Filter
} from 'lucide-react';

import './ventas.css';
import { getSessionUser } from '../../../services/auth.service';
import { puede } from '../../../services/permisos';
import {
  API_IV04,
  aNumero,
  crearCliente,
  crearVenta,
  listarClientes,
  listarPedidosCobrables,
  listarVentas,
  obtenerPartidasPedido,
  obtenerVenta,
  type PartidaPedido,
  type ClienteApi,
  type PedidoCobrable,
  type VentaApi
} from '../../../services/ventas.service';

type SaleStatus = 'PAGADA' | 'PARCIAL' | 'PENDIENTE' | 'CANCELADA' | 'REEMBOLSADA';

type Sale = {
  id: number;
  folio: string;
  pedido: string;
  pedidoId: number;
  cliente: string;
  cajero: string;
  fecha: string;
  subtotal: number;
  descuento: number;
  impuestos: number;
  total: number;
  pagado: number;
  estado: SaleStatus;
  partidas?: Array<{ nombre: string; cantidad: number; importe: number }>;
};

// Datos reales: IV-04 (API agrupada IV-04/05/07, puerto 3010).
function aVenta(v: VentaApi): Sale {
  return {
    id: Number(v.id),
    folio: v.folio,
    pedido: `Pedido #${v.pedidoId}`,
    pedidoId: Number(v.pedidoId),
    cliente: v.cliente ?? 'Público en general',
    cajero: v.cajero ?? (v.usuarioId ? `Usuario #${v.usuarioId}` : '—'),
    fecha: String(v.vendidoEn ?? '').slice(0, 10),
    subtotal: aNumero(v.subtotal),
    descuento: aNumero(v.descuento),
    impuestos: aNumero(v.impuestos),
    total: aNumero(v.total),
    pagado: aNumero(v.pagado),
    estado: v.estado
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

// El pedido guarda al cliente como texto libre (nombre_cliente). Al cobrarlo se busca
// ese nombre entre los clientes registrados para conservarlo en la venta (QA-03-34).
const CLIENTE_DEL_PEDIDO = 'pedido';
const NOMBRES_GENERICOS = ['', 'cliente mostrador', 'mostrador', 'publico en general', 'publico general', 'cliente'];

const normalizarNombre = (texto: string | null | undefined) =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const esNombreGenerico = (nombre: string) => NOMBRES_GENERICOS.includes(normalizarNombre(nombre));

function buscarClientePorNombre(clientes: ClienteApi[], nombre: string): ClienteApi | undefined {
  const buscado = normalizarNombre(nombre);
  return clientes.find(c => normalizarNombre(c.nombre) === buscado || normalizarNombre(c.razonSocial) === buscado);
}

export default function Ventas() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('TODAS');
  const [selected, setSelected] = useState<Sale | null>(null);
  const [showNew, setShowNew] = useState(false);

  const [newOrder, setNewOrder] = useState('');
  const [newClient, setNewClient] = useState('');
  const [clientes, setClientes] = useState<ClienteApi[]>([]);
  const [clientesListos, setClientesListos] = useState<Promise<ClienteApi[]>>(() => Promise.resolve([]));
  const [clienteOrigen, setClienteOrigen] = useState('');
  const [notice, setNotice] = useState('');
  const [pedidos, setPedidos] = useState<PedidoCobrable[]>([]);
  const [pedidoPartidas, setPedidoPartidas] = useState<PartidaPedido[]>([]);
  const [loadingPedidos, setLoadingPedidos] = useState(false);

  async function openNew() {
    setNewOrder('');
    setNewClient('');
    setClienteOrigen('');
    setPedidoPartidas([]);
    setShowNew(true);
    // Los clientes son opcionales: sin ellos la venta queda a público en general.
    const carga = listarClientes()
      .then(lista => lista.filter(c => c.activo))
      .catch(() => [] as ClienteApi[]);
    setClientesListos(carga);
    carga.then(setClientes);
    setLoadingPedidos(true);
    try {
      const conVenta = new Set(sales.map(s => s.pedidoId));
      setPedidos(await listarPedidosCobrables(conVenta));
    } catch (error) {
      setPedidos([]);
      setNotice(
        error instanceof Error
          ? `No se pudieron cargar los pedidos de PM-03: ${error.message}`
          : 'No se pudieron cargar los pedidos de PM-03.'
      );
    } finally {
      setLoadingPedidos(false);
    }
  }

  async function selectOrder(value: string) {
    setNewOrder(value);
    setPedidoPartidas([]);
    setNewClient('');
    setClienteOrigen('');
    if (!value) return;

    // Propone como cliente de la venta al cliente que se capturó en el pedido.
    const pedido = pedidos.find(p => p.id === Number(value));
    if (pedido && !esNombreGenerico(pedido.nombreCliente)) {
      const registrado = buscarClientePorNombre(await clientesListos, pedido.nombreCliente);
      setNewClient(registrado ? String(registrado.id) : CLIENTE_DEL_PEDIDO);
      setClienteOrigen(
        registrado
          ? `Cliente tomado del pedido ${pedido.folio}.`
          : `"${pedido.nombreCliente}" no está registrado: se dará de alta como cliente al crear la venta.`
      );
    }

    try {
      setPedidoPartidas(await obtenerPartidasPedido(Number(value)));
    } catch {
      // El cobro se puede crear igual; IV-04 lee las partidas del pedido.
    }
  }

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listarVentas();
      setSales(data.map(aVenta));
    } catch (error) {
      setNotice(
        error instanceof Error
          ? `${error.message} (IV-04 en ${API_IV04})`
          : 'No se pudo consultar IV-04.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSales();
  }, [loadSales]);

  async function openDetail(sale: Sale) {
    setSelected(sale);
    try {
      const detail = await obtenerVenta(sale.id);
      setSelected({
        ...aVenta(detail),
        partidas: (detail.partidas ?? []).map(p => ({
          nombre: p.nombre,
          cantidad: Number(p.cantidad),
          importe: aNumero(p.importe)
        }))
      });
    } catch {
      // Se conserva el resumen.
    }
  }

  const filtered = useMemo(() => {
    return sales.filter(sale => {
      const matchesQuery = [
        sale.folio,
        sale.pedido,
        sale.cliente,
        sale.cajero
      ]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase());

      return (
        matchesQuery &&
        (status === 'TODAS' || sale.estado === status)
      );
    });
  }, [sales, query, status]);

  const totalSales = sales.reduce(
    (sum, sale) => sum + sale.total,
    0
  );

  const collected = sales.reduce(
    (sum, sale) => sum + sale.pagado,
    0
  );

  const pending = totalSales - collected;

  const pedidoSeleccionado = pedidos.find(p => p.id === Number(newOrder));

  async function createSale() {
    const pedidoId = Number(newOrder.replace(/\D/g, ''));
    if (!Number.isInteger(pedidoId) || pedidoId <= 0) {
      setNotice('Escribe el número del pedido que se va a cobrar (por ejemplo 1).');
      return;
    }
    setSaving(true);
    try {
      let clienteId = newClient && newClient !== CLIENTE_DEL_PEDIDO ? Number(newClient) : undefined;

      // El cliente del pedido aún no existe: se registra con su nombre para conservarlo en la venta.
      if (newClient === CLIENTE_DEL_PEDIDO && pedidoSeleccionado) {
        const existente = buscarClientePorNombre(clientes, pedidoSeleccionado.nombreCliente);
        clienteId = existente
          ? existente.id
          : (await crearCliente({ nombre: pedidoSeleccionado.nombreCliente.trim() })).id;
      }

      const venta = await crearVenta(pedidoId, clienteId);
      setShowNew(false);
      setNewOrder('');
      setNotice(
        `Venta ${venta.folio} creada por ${money(aNumero(venta.total))}. Regístrale el cobro en Ventas y reportes → Pagos.`
      );
      await loadSales();
      await openDetail(aVenta(venta));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No se pudo crear la venta.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fe04-sales">



      {/* NOTIFICACIÓN */}
      {notice && (
        <div className="fe04-notice">
          {notice}

          <button
            onClick={() => setNotice('')}
            aria-label="Cerrar aviso"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* INDICADORES */}
      <div className="fe04-stat-grid">

        <article className="fe04-stat-card">
          <span className="fe04-stat-icon">
            <ReceiptText size={19} />
          </span>

          <div>
            <small>Ventas registradas</small>
            <strong>{sales.length}</strong>
            <em>{loading ? 'Cargando…' : 'Datos en tiempo real · IV-04'}</em>
          </div>
        </article>

        <article className="fe04-stat-card">
          <span className="fe04-stat-icon green">
            <TrendingUp size={19} />
          </span>

          <div>
            <small>Importe vendido</small>
            <strong>{money(totalSales)}</strong>
            <em>Acumulado de la muestra</em>
          </div>
        </article>

        <article className="fe04-stat-card">
          <span className="fe04-stat-icon gold">
            <CircleDollarSign size={19} />
          </span>

          <div>
            <small>Total cobrado</small>
            <strong>{money(collected)}</strong>
            <em>Pagos registrados</em>
          </div>
        </article>

        <article className="fe04-stat-card">
          <span className="fe04-stat-icon clay">
            <ShoppingBag size={19} />
          </span>

          <div>
            <small>Saldo pendiente</small>
            <strong>{money(pending)}</strong>
            <em>Por cobrar</em>
          </div>
        </article>

      </div>

      {/* HISTORIAL */}
      <section className="fe04-panel">

        <div className="fe04-panel-heading">
          <div>
            <h3>Historial de ventas</h3>
            <p>
              Busca por folio, pedido, cliente o cajero.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="fe04-count">
              {filtered.length} resultados
            </span>
            {puede('ventas.registrar', getSessionUser()?.rol) && (
              <button className="fe04-primary" onClick={() => void openNew()}>
                <Plus size={16} />
                Nueva venta
              </button>
            )}
          </div>
        </div>

        {/* BUSCADOR Y FILTRO */}
        <div className="fe04-toolbar">

          <label className="fe04-search">
            <Search size={17} />

            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Buscar venta..."
            />
          </label>

          <label className="fe04-filter">
            <Filter size={16} />

            <select
              value={status}
              onChange={e => setStatus(e.target.value)}
            >
              <option value="TODAS">Todos los estados</option>
              <option value="PAGADA">Pagada</option>
              <option value="PARCIAL">Pago parcial</option>
              <option value="PENDIENTE">Pendiente</option>
              <option value="CANCELADA">Cancelada</option>
            </select>
          </label>

        </div>

        {/* TABLA */}
        <div className="fe04-table-wrap">
          <table className="fe04-table">

            <thead>
              <tr>
                <th>Folio</th>
                <th>Pedido / Cliente</th>
                <th>Fecha</th>
                <th>Total</th>
                <th>Pagado</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {filtered.map(sale => (
                <tr key={sale.id}>

                  <td>
                    <strong className="fe04-folio">
                      {sale.folio}
                    </strong>

                    <small>{sale.cajero}</small>
                  </td>

                  <td>
                    <strong>{sale.pedido}</strong>
                    <small>{sale.cliente}</small>
                  </td>

                  <td>{dateLabel(sale.fecha)}</td>

                  <td className="fe04-amount">
                    {money(sale.total)}
                  </td>

                  <td>{money(sale.pagado)}</td>

                  <td>
                    <span
                      className={`fe04-status ${sale.estado.toLowerCase()}`}
                    >
                      {sale.estado === 'PARCIAL'
                        ? 'Pago parcial'
                        : sale.estado.charAt(0) +
                          sale.estado.slice(1).toLowerCase()}
                    </span>
                  </td>

                  <td>
                    <button
                      className="fe04-icon-btn"
                      onClick={() => void openDetail(sale)}
                      title="Ver detalle"
                    >
                      <Eye size={17} />
                    </button>
                  </td>

                </tr>
              ))}

              {!filtered.length && (
                <tr>
                  <td colSpan={7} className="fe04-empty">
                    No se encontraron ventas con esos criterios.
                  </td>
                </tr>
              )}
            </tbody>

          </table>
        </div>

      </section>

      {/* MODAL DETALLE */}
      {selected && (
        <div
          className="fe04-overlay"
          onClick={() => setSelected(null)}
        >
          <section
            className="fe04-modal"
            onClick={e => e.stopPropagation()}
          >

            <div className="fe04-modal-head">
              <div>
                <span className="fe04-eyebrow">
                  DETALLE DE VENTA
                </span>

                <h3>{selected.folio}</h3>
              </div>

              <button
                className="fe04-close"
                onClick={() => setSelected(null)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="fe04-detail-grid">

              <div>
                <small>Pedido</small>
                <strong>{selected.pedido}</strong>
              </div>

              <div>
                <small>Fecha</small>
                <strong>{dateLabel(selected.fecha)}</strong>
              </div>

              <div>
                <small>Cliente</small>
                <strong>{selected.cliente}</strong>
              </div>

              <div>
                <small>Cajero</small>
                <strong>{selected.cajero}</strong>
              </div>

            </div>

            <div className="fe04-total-lines">

              <div>
                <span>Subtotal</span>
                <b>{money(selected.subtotal)}</b>
              </div>

              <div>
                <span>Descuento</span>
                <b>{money(selected.descuento)}</b>
              </div>

              <div>
                <span>Impuestos</span>
                <b>{money(selected.impuestos)}</b>
              </div>

              <div className="grand">
                <span>Total</span>
                <strong>{money(selected.total)}</strong>
              </div>

              <div>
                <span>Pagado</span>
                <b>{money(selected.pagado)}</b>
              </div>

              <div className="balance">
                <span>Saldo pendiente</span>
                <b>
                  {money(selected.total - selected.pagado)}
                </b>
              </div>

            </div>

            {selected.partidas && selected.partidas.length > 0 && (
              <div className="fe04-demo-note">
                {selected.partidas.map((p, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{p.cantidad} × {p.nombre}</span>
                    <b>{money(p.importe)}</b>
                  </div>
                ))}
              </div>
            )}

          </section>
        </div>
      )}

      {/* MODAL NUEVA VENTA */}
      {showNew && (
        <div
          className="fe04-overlay"
          onClick={() => setShowNew(false)}
        >
          <section
            className="fe04-modal"
            onClick={e => e.stopPropagation()}
          >

            <div className="fe04-modal-head">
              <div>
                <span className="fe04-eyebrow">
                  REGISTRO DE VENTA
                </span>

                <h3>Nueva venta</h3>
              </div>

              <button
                className="fe04-close"
                onClick={() => setShowNew(false)}
              >
                <X size={19} />
              </button>
            </div>

            <p className="fe04-modal-copy">
              La venta se genera desde un pedido existente.
              No se captura manualmente el importe.
            </p>

            <label className="fe04-field">
              Pedido a cobrar

              <select
                value={newOrder}
                onChange={e => void selectOrder(e.target.value)}
              >
                <option value="">
                  {loadingPedidos
                    ? 'Cargando pedidos…'
                    : pedidos.length
                      ? 'Selecciona un pedido'
                      : 'No hay pedidos pendientes de cobro'}
                </option>
                {pedidos.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.folio} · {p.nombreCliente} · {money(p.total)} ({p.estado.replace('_', ' ').toLowerCase()})
                  </option>
                ))}
              </select>
            </label>

            {pedidoPartidas.length > 0 && (
              <div className="fe04-demo-note">
                {pedidoPartidas.map((p, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{p.cantidad} × {p.nombre}</span>
                    <b>{money(p.importe)}</b>
                  </div>
                ))}
              </div>
            )}

            <label className="fe04-field">
              Cliente

              <select
                value={newClient}
                onChange={e => { setNewClient(e.target.value); setClienteOrigen(''); }}
              >
                <option value="">Público en general</option>
                {newClient === CLIENTE_DEL_PEDIDO && pedidoSeleccionado && (
                  <option value={CLIENTE_DEL_PEDIDO}>
                    {pedidoSeleccionado.nombreCliente} · del pedido (nuevo cliente)
                  </option>
                )}
                {clientes.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}{c.rfc ? ` · ${c.rfc}` : ''}
                  </option>
                ))}
              </select>
              <small className="fe04-field-hint">
                {clienteOrigen || 'Se propone el cliente del pedido. Registra clientes nuevos en Ventas y reportes → Clientes.'}
              </small>
            </label>

            <div className="fe04-modal-actions">

              <button
                className="fe04-secondary"
                onClick={() => setShowNew(false)}
              >
                Cancelar
              </button>

              <button
                className="fe04-primary"
                onClick={() => void createSale()}
                disabled={saving}
              >
                <Plus size={16} />
                {saving ? 'Creando…' : 'Crear venta'}
              </button>

            </div>

            <p className="fe04-demo-note">
              IV-04 toma las partidas y precios congelados del pedido;
              un pedido cancelado o sin partidas no se puede cobrar.
            </p>

          </section>
        </div>
      )}

    </div>
  );
}
