
import { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Wallet,
  CircleDollarSign,
  Clock,
  CheckCircle2,
  X,
  Filter,
  Eye,
  CreditCard,
  Banknote,
  ArrowLeftRight
} from 'lucide-react';

import './pagos.css';

type PaymentMethod =
  | 'EFECTIVO'
  | 'TARJETA'
  | 'TRANSFERENCIA'
  | 'OTRO';

type PaymentStatus =
  | 'APLICADO'
  | 'PENDIENTE'
  | 'RECHAZADO'
  | 'REEMBOLSADO';

type Sale = {
  id: number;
  folio: string;
  cliente: string;
  total: number;
};

type Payment = {
  id: number;
  folio: string;
  ventaId: number;
  ventaFolio: string;
  cliente: string;
  metodo: PaymentMethod;
  monto: number;
  referencia: string;
  fecha: string;
  estado: PaymentStatus;
  observaciones: string;
};

const initialSales: Sale[] = [
  {
    id: 1,
    folio: 'V-20261201-0001',
    cliente: 'Carlos Hernández',
    total: 110
  },
  {
    id: 2,
    folio: 'V-20261201-0002',
    cliente: 'Público en general',
    total: 110
  },
  {
    id: 3,
    folio: 'V-20261202-0001',
    cliente: 'Ana Martínez',
    total: 175
  },
  {
    id: 4,
    folio: 'V-20261202-0002',
    cliente: 'Público en general',
    total: 240
  }
];

const initialPayments: Payment[] = [
  {
    id: 1,
    folio: 'PAG-20261201-0001',
    ventaId: 1,
    ventaFolio: 'V-20261201-0001',
    cliente: 'Carlos Hernández',
    metodo: 'EFECTIVO',
    monto: 110,
    referencia: 'Caja-01',
    fecha: '2026-12-01',
    estado: 'APLICADO',
    observaciones: 'Pago completo de la venta.'
  },
  {
    id: 2,
    folio: 'PAG-20261201-0002',
    ventaId: 2,
    ventaFolio: 'V-20261201-0002',
    cliente: 'Público en general',
    metodo: 'TARJETA',
    monto: 50,
    referencia: 'AUT-552301',
    fecha: '2026-12-01',
    estado: 'APLICADO',
    observaciones: 'Primer abono.'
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

const methodLabel: Record<PaymentMethod, string> = {
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta',
  TRANSFERENCIA: 'Transferencia',
  OTRO: 'Otro'
};

export default function Pagos() {
  const [sales] = useState<Sale[]>(initialSales);
  const [payments, setPayments] = useState<Payment[]>(initialPayments);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [methodFilter, setMethodFilter] = useState('TODOS');

  const [showNew, setShowNew] = useState(false);
  const [selected, setSelected] = useState<Payment | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [saleId, setSaleId] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('EFECTIVO');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [observations, setObservations] = useState('');

  const appliedPayments = payments.filter(
    payment => payment.estado === 'APLICADO'
  );

  const totalCollected = appliedPayments.reduce(
    (sum, payment) => sum + payment.monto,
    0
  );

  const totalPending = sales.reduce((sum, sale) => {
    return sum + getBalance(sale.id);
  }, 0);

  const availableSales = sales.filter(
    sale => getBalance(sale.id) > 0
  );

  function getPaid(saleId: number) {
    return payments
      .filter(
        payment =>
          payment.ventaId === saleId &&
          payment.estado === 'APLICADO'
      )
      .reduce((sum, payment) => sum + payment.monto, 0);
  }

  function getBalance(saleId: number) {
    const sale = sales.find(item => item.id === saleId);

    if (!sale) return 0;

    return Math.max(0, sale.total - getPaid(saleId));
  }

  function getSaleStatus(saleId: number) {
    const paid = getPaid(saleId);
    const sale = sales.find(item => item.id === saleId);

    if (!sale || paid === 0) return 'PENDIENTE';
    if (paid >= sale.total) return 'PAGADA';

    return 'PARCIAL';
  }

  const filteredPayments = useMemo(() => {
    return payments.filter(payment => {
      const text = [
        payment.folio,
        payment.ventaFolio,
        payment.cliente,
        payment.referencia,
        methodLabel[payment.metodo]
      ]
        .join(' ')
        .toLowerCase();

      const matchesQuery = text.includes(query.toLowerCase());

      const matchesStatus =
        statusFilter === 'TODOS' ||
        payment.estado === statusFilter;

      const matchesMethod =
        methodFilter === 'TODOS' ||
        payment.metodo === methodFilter;

      return matchesQuery && matchesStatus && matchesMethod;
    });
  }, [payments, query, statusFilter, methodFilter]);

  function openNewPayment() {
    setError('');
    setNotice('');
    setSaleId('');
    setMethod('EFECTIVO');
    setAmount('');
    setReference('');
    setObservations('');
    setShowNew(true);
  }

  function registerPayment() {
    setError('');

    const selectedSaleId = Number(saleId);
    const selectedSale = sales.find(
      sale => sale.id === selectedSaleId
    );

    const numericAmount = Number(amount);

    if (!selectedSale) {
      setError('Selecciona una venta válida.');
      return;
    }

    if (!amount || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('El monto debe ser mayor que cero.');
      return;
    }

    const balance = getBalance(selectedSaleId);

    if (numericAmount > balance) {
      setError(
        `El monto supera el saldo pendiente de ${money(balance)}.`
      );
      return;
    }

    const nextNumber = payments.length + 1;

    const payment: Payment = {
      id: Date.now(),
      folio: `PAG-20261205-${String(nextNumber).padStart(4, '0')}`,
      ventaId: selectedSale.id,
      ventaFolio: selectedSale.folio,
      cliente: selectedSale.cliente,
      metodo: method,
      monto: numericAmount,
      referencia: reference.trim(),
      fecha: '2026-12-05',
      estado: 'APLICADO',
      observaciones: observations.trim()
    };

    setPayments(current => [payment, ...current]);
    setShowNew(false);

    const remaining = balance - numericAmount;

    setNotice(
      remaining === 0
        ? 'Pago registrado. La venta quedó liquidada.'
        : `Pago registrado. Saldo restante: ${money(remaining)}.`
    );
  }

  const selectedSale = sales.find(
    sale => sale.id === Number(saleId)
  );

  const currentBalance = selectedSale
    ? getBalance(selectedSale.id)
    : 0;

  return (
    <div className="fe04-payments">

      {/* ENCABEZADO */}
      <div className="fe04-payment-heading">
        <div>
          <span className="fe04-payment-eyebrow">
            MÓDULO FE-04 · OPERACIÓN COMERCIAL
          </span>

          <h2>Pagos</h2>

          <p>
            Administra los cobros, abonos y saldos pendientes
            de las ventas.
          </p>
        </div>

        <button
          className="fe04-payment-primary"
          onClick={openNewPayment}
          disabled={availableSales.length === 0}
        >
          <Plus size={17} />
          Registrar pago
        </button>
      </div>

      {/* NOTIFICACIÓN */}
      {notice && (
        <div className="fe04-payment-notice">
          <CheckCircle2 size={17} />
          <span>{notice}</span>

          <button onClick={() => setNotice('')}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* INDICADORES */}
      <div className="fe04-payment-stats">

        <article className="fe04-payment-stat">
          <span className="fe04-payment-stat-icon">
            <Wallet size={20} />
          </span>

          <div>
            <small>Pagos registrados</small>
            <strong>{payments.length}</strong>
            <em>Movimientos de demostración</em>
          </div>
        </article>

        <article className="fe04-payment-stat">
          <span className="fe04-payment-stat-icon green">
            <CircleDollarSign size={20} />
          </span>

          <div>
            <small>Total cobrado</small>
            <strong>{money(totalCollected)}</strong>
            <em>Pagos aplicados</em>
          </div>
        </article>

        <article className="fe04-payment-stat">
          <span className="fe04-payment-stat-icon gold">
            <Clock size={20} />
          </span>

          <div>
            <small>Saldo por cobrar</small>
            <strong>{money(totalPending)}</strong>
            <em>De las ventas de muestra</em>
          </div>
        </article>

        <article className="fe04-payment-stat">
          <span className="fe04-payment-stat-icon clay">
            <CheckCircle2 size={20} />
          </span>

          <div>
            <small>Pagos aplicados</small>
            <strong>{appliedPayments.length}</strong>
            <em>Operaciones confirmadas</em>
          </div>
        </article>

      </div>

      {/* TABLA DE PAGOS */}
      <section className="fe04-payment-panel">

        <div className="fe04-payment-panel-heading">
          <div>
            <h3>Historial de pagos</h3>
            <p>
              Consulta los movimientos y su relación con cada venta.
            </p>
          </div>

          <span className="fe04-payment-count">
            {filteredPayments.length} resultados
          </span>
        </div>

        {/* FILTROS */}
        <div className="fe04-payment-toolbar">

          <label className="fe04-payment-search">
            <Search size={17} />

            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Buscar pago, venta o cliente..."
            />
          </label>

          <label className="fe04-payment-filter">
            <Filter size={16} />

            <select
              value={methodFilter}
              onChange={event => setMethodFilter(event.target.value)}
            >
              <option value="TODOS">Todos los métodos</option>
              <option value="EFECTIVO">Efectivo</option>
              <option value="TARJETA">Tarjeta</option>
              <option value="TRANSFERENCIA">Transferencia</option>
              <option value="OTRO">Otro</option>
            </select>
          </label>

          <label className="fe04-payment-filter">
            <select
              value={statusFilter}
              onChange={event => setStatusFilter(event.target.value)}
            >
              <option value="TODOS">Todos los estados</option>
              <option value="APLICADO">Aplicado</option>
              <option value="PENDIENTE">Pendiente</option>
              <option value="RECHAZADO">Rechazado</option>
              <option value="REEMBOLSADO">Reembolsado</option>
            </select>
          </label>

        </div>

        {/* TABLA */}
        <div className="fe04-payment-table-wrap">
          <table className="fe04-payment-table">

            <thead>
              <tr>
                <th>Folio de pago</th>
                <th>Venta / Cliente</th>
                <th>Fecha</th>
                <th>Método</th>
                <th>Referencia</th>
                <th>Monto</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {filteredPayments.map(payment => (
                <tr key={payment.id}>

                  <td>
                    <strong className="fe04-payment-folio">
                      {payment.folio}
                    </strong>
                  </td>

                  <td>
                    <strong>{payment.ventaFolio}</strong>
                    <small>{payment.cliente}</small>
                  </td>

                  <td>{dateLabel(payment.fecha)}</td>

                  <td>
                    <span className="fe04-payment-method">
                      {payment.metodo === 'EFECTIVO' && (
                        <Banknote size={15} />
                      )}

                      {payment.metodo === 'TARJETA' && (
                        <CreditCard size={15} />
                      )}

                      {payment.metodo === 'TRANSFERENCIA' && (
                        <ArrowLeftRight size={15} />
                      )}

                      {payment.metodo === 'OTRO' && (
                        <Wallet size={15} />
                      )}

                      {methodLabel[payment.metodo]}
                    </span>
                  </td>

                  <td>{payment.referencia || '—'}</td>

                  <td className="fe04-payment-amount">
                    {money(payment.monto)}
                  </td>

                  <td>
                    <span
                      className={`fe04-payment-status ${payment.estado.toLowerCase()}`}
                    >
                      {payment.estado.charAt(0) +
                        payment.estado.slice(1).toLowerCase()}
                    </span>
                  </td>

                  <td>
                    <button
                      className="fe04-payment-icon-btn"
                      title="Ver detalle"
                      onClick={() => setSelected(payment)}
                    >
                      <Eye size={17} />
                    </button>
                  </td>

                </tr>
              ))}

              {filteredPayments.length === 0 && (
                <tr>
                  <td colSpan={8} className="fe04-payment-empty">
                    No se encontraron pagos con esos criterios.
                  </td>
                </tr>
              )}
            </tbody>

          </table>
        </div>

      </section>

      {/* MODAL NUEVO PAGO */}
      {showNew && (
        <div
          className="fe04-payment-overlay"
          onClick={() => setShowNew(false)}
        >
          <section
            className="fe04-payment-modal"
            onClick={event => event.stopPropagation()}
          >

            <div className="fe04-payment-modal-head">
              <div>
                <span className="fe04-payment-eyebrow">
                  REGISTRO DE COBRO
                </span>

                <h3>Registrar pago</h3>
              </div>

              <button
                className="fe04-payment-close"
                onClick={() => setShowNew(false)}
              >
                <X size={19} />
              </button>
            </div>

            <p className="fe04-payment-modal-copy">
              Selecciona la venta y registra el monto recibido.
              Puedes realizar varios abonos hasta liquidar la venta.
            </p>

            <label className="fe04-payment-field">
              Venta

              <select
                value={saleId}
                onChange={event => setSaleId(event.target.value)}
              >
                <option value="">Selecciona una venta</option>

                {availableSales.map(sale => (
                  <option key={sale.id} value={sale.id}>
                    {sale.folio} · {sale.cliente} · Saldo:{' '}
                    {money(getBalance(sale.id))}
                  </option>
                ))}
              </select>
            </label>

            {selectedSale && (
              <div className="fe04-payment-balance-card">
                <div>
                  <small>Total de la venta</small>
                  <strong>{money(selectedSale.total)}</strong>
                </div>

                <div>
                  <small>Pagado</small>
                  <strong>
                    {money(getPaid(selectedSale.id))}
                  </strong>
                </div>

                <div>
                  <small>Saldo pendiente</small>
                  <strong className="pending">
                    {money(currentBalance)}
                  </strong>
                </div>
              </div>
            )}

            <label className="fe04-payment-field">
              Método de pago

              <select
                value={method}
                onChange={event =>
                  setMethod(event.target.value as PaymentMethod)
                }
              >
                <option value="EFECTIVO">Efectivo</option>
                <option value="TARJETA">Tarjeta</option>
                <option value="TRANSFERENCIA">Transferencia</option>
                <option value="OTRO">Otro</option>
              </select>
            </label>

            <label className="fe04-payment-field">
              Monto recibido

              <input
                type="number"
                min="0.01"
                step="0.01"
                max={currentBalance}
                value={amount}
                onChange={event => setAmount(event.target.value)}
                placeholder="0.00"
              />

              {selectedSale && (
                <small>
                  El monto máximo permitido es {money(currentBalance)}.
                </small>
              )}
            </label>

            <label className="fe04-payment-field">
              Referencia (opcional)

              <input
                value={reference}
                onChange={event => setReference(event.target.value)}
                placeholder="Ej. AUT-552301 o Caja-01"
              />
            </label>

            <label className="fe04-payment-field">
              Observaciones (opcional)

              <textarea
                value={observations}
                onChange={event => setObservations(event.target.value)}
                placeholder="Agrega alguna observación del pago..."
                rows={3}
              />
            </label>

            {error && (
              <div className="fe04-payment-error">
                {error}
              </div>
            )}

            <div className="fe04-payment-modal-actions">

              <button
                className="fe04-payment-secondary"
                onClick={() => setShowNew(false)}
              >
                Cancelar
              </button>

              <button
                className="fe04-payment-primary"
                onClick={registerPayment}
              >
                <CheckCircle2 size={16} />
                Confirmar pago demo
              </button>

            </div>

            <p className="fe04-payment-demo-note">
              Este registro es local y de demostración. Todavía no
              genera movimientos reales en la base de datos.
            </p>

          </section>
        </div>
      )}

      {/* MODAL DETALLE */}
      {selected && (
        <div
          className="fe04-payment-overlay"
          onClick={() => setSelected(null)}
        >
          <section
            className="fe04-payment-modal"
            onClick={event => event.stopPropagation()}
          >

            <div className="fe04-payment-modal-head">
              <div>
                <span className="fe04-payment-eyebrow">
                  DETALLE DEL MOVIMIENTO
                </span>

                <h3>{selected.folio}</h3>
              </div>

              <button
                className="fe04-payment-close"
                onClick={() => setSelected(null)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="fe04-payment-detail">

              <div>
                <small>Venta relacionada</small>
                <strong>{selected.ventaFolio}</strong>
              </div>

              <div>
                <small>Cliente</small>
                <strong>{selected.cliente}</strong>
              </div>

              <div>
                <small>Fecha del pago</small>
                <strong>{dateLabel(selected.fecha)}</strong>
              </div>

              <div>
                <small>Método de pago</small>
                <strong>{methodLabel[selected.metodo]}</strong>
              </div>

              <div>
                <small>Referencia</small>
                <strong>{selected.referencia || 'Sin referencia'}</strong>
              </div>

              <div>
                <small>Estado</small>
                <strong>{selected.estado}</strong>
              </div>

            </div>

            <div className="fe04-payment-detail-total">
              <small>Monto del movimiento</small>
              <strong>{money(selected.monto)}</strong>
            </div>

            {selected.observaciones && (
              <div className="fe04-payment-observations">
                <small>Observaciones</small>
                <p>{selected.observaciones}</p>
              </div>
            )}

          </section>
        </div>
      )}

    </div>
  );
}
