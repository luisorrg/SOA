
import { useMemo, useState } from 'react';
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

type SaleStatus = 'PAGADA' | 'PARCIAL' | 'PENDIENTE' | 'CANCELADA';

type Sale = {
  id: number;
  folio: string;
  pedido: string;
  cliente: string;
  cajero: string;
  fecha: string;
  subtotal: number;
  descuento: number;
  impuestos: number;
  total: number;
  pagado: number;
  estado: SaleStatus;
};

const initialSales: Sale[] = [
  {
    id: 1,
    folio: 'V-20261201-0001',
    pedido: 'PED-0003',
    cliente: 'Carlos Hernández',
    cajero: 'María López',
    fecha: '2026-12-01',
    subtotal: 110,
    descuento: 0,
    impuestos: 0,
    total: 110,
    pagado: 110,
    estado: 'PAGADA'
  },
  {
    id: 2,
    folio: 'V-20261201-0002',
    pedido: 'PED-0002',
    cliente: 'Público en general',
    cajero: 'María López',
    fecha: '2026-12-01',
    subtotal: 110,
    descuento: 0,
    impuestos: 0,
    total: 110,
    pagado: 50,
    estado: 'PARCIAL'
  },
  {
    id: 3,
    folio: 'V-20261202-0001',
    pedido: 'PED-0007',
    cliente: 'Ana Martínez',
    cajero: 'Luis García',
    fecha: '2026-12-02',
    subtotal: 185,
    descuento: 10,
    impuestos: 0,
    total: 175,
    pagado: 0,
    estado: 'PENDIENTE'
  },
  {
    id: 4,
    folio: 'V-20261202-0002',
    pedido: 'PED-0008',
    cliente: 'Público en general',
    cajero: 'Luis García',
    fecha: '2026-12-02',
    subtotal: 240,
    descuento: 0,
    impuestos: 0,
    total: 240,
    pagado: 240,
    estado: 'PAGADA'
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

export default function Ventas() {
  const [sales, setSales] = useState(initialSales);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('TODAS');
  const [selected, setSelected] = useState<Sale | null>(null);
  const [showNew, setShowNew] = useState(false);

  const [newOrder, setNewOrder] = useState('PED-0010');
  const [newClient, setNewClient] = useState('Público en general');
  const [notice, setNotice] = useState('');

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

  function createSale() {
    if (!newOrder.trim()) return;

    const next = sales.length + 1;

    const sale: Sale = {
      id: Date.now(),
      folio: `V-20261205-${String(next).padStart(4, '0')}`,
      pedido: newOrder.trim().toUpperCase(),
      cliente: newClient,
      cajero: 'Administrador',
      fecha: '2026-12-05',
      subtotal: 150,
      descuento: 0,
      impuestos: 0,
      total: 150,
      pagado: 0,
      estado: 'PENDIENTE'
    };

    setSales(current => [sale, ...current]);
    setShowNew(false);
    setNotice(
      'Venta de demostración creada. El importe es ilustrativo.'
    );
    setNewOrder('');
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
            <em>Registros de demostración</em>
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

          <span className="fe04-count">
            {filtered.length} resultados
          </span>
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
                      onClick={() => setSelected(sale)}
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

            <p className="fe04-demo-note">
              Información ilustrativa. En la integración real,
              los conceptos e importes se obtendrán del pedido
              registrado.
            </p>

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
              Folio del pedido

              <input
                value={newOrder}
                onChange={e => setNewOrder(e.target.value)}
                placeholder="Ej. PED-0010"
              />
            </label>

            <label className="fe04-field">
              Cliente

              <select
                value={newClient}
                onChange={e => setNewClient(e.target.value)}
              >
                <option>Público en general</option>
                <option>Carlos Hernández</option>
                <option>Ana Martínez</option>
              </select>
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
                onClick={createSale}
              >
                <Plus size={16} />
                Crear venta demo
              </button>

            </div>

            <p className="fe04-demo-note">
              En esta primera etapa el folio y los importes son
              de demostración; todavía no se consulta el módulo
              de pedidos ni el backend.
            </p>

          </section>
        </div>
      )}

    </div>
  );
}
