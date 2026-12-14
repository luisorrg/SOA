
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import {
  API_IV04,
  aNumero,
  listarPagos,
  listarVentas,
  nuevaLlave,
  registrarPago,
  type PagoApi
} from '../../../services/ventas.service';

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
  pagado: number;
  saldo: number;
  estado: string;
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

// Datos reales: ventas y pagos de IV-04 (API agrupada, puerto 3010).
function aPago(pago: PagoApi, venta: Sale | undefined): Payment {
  return {
    id: Number(pago.id),
    folio: pago.folio,
    ventaId: Number(pago.ventaId),
    ventaFolio: venta?.folio ?? `Venta #${pago.ventaId}`,
    cliente: venta?.cliente ?? 'Público en general',
    metodo: pago.metodo,
    monto: aNumero(pago.monto),
    referencia: pago.referencia ?? '',
    fecha: String(pago.pagadoEn ?? '').slice(0, 10),
    estado: (pago.estado as PaymentStatus) ?? 'APLICADO',
    observaciones: ''
  };
}

/** Importe como texto decimal con dos posiciones, como lo exige IV-04. */
const importeTexto = (valor: number) => (Math.round(valor * 100) / 100).toFixed(2);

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

const methodLabel: Record<PaymentMethod, string> = {
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta',
  TRANSFERENCIA: 'Transferencia',
  OTRO: 'Otro'
};

export default function Pagos() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [paymentKey, setPaymentKey] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const ventas = await listarVentas();
      const listaVentas: Sale[] = ventas.map(v => ({
        id: Number(v.id),
        folio: v.folio,
        // Cliente de la venta (IV-04); sin cliente es venta a público en general.
        cliente: v.cliente ?? 'Público en general',
        total: aNumero(v.total),
        pagado: aNumero(v.pagado),
        saldo: aNumero(v.saldo),
        estado: v.estado
      }));
      setSales(listaVentas);
      // Historial de pagos de las ventas que tienen algún cobro registrado.
      const conPagos = listaVentas.filter(v => v.pagado > 0 || v.estado !== 'PENDIENTE');
      const historiales = await Promise.all(
        conPagos.map(v => listarPagos(v.id).catch(() => [] as PagoApi[]))
      );
      const porId = new Map(listaVentas.map(v => [v.id, v] as const));
      setPayments(
        historiales
          .flat()
          .map(pago => aPago(pago, porId.get(Number(pago.ventaId))))
          .sort((a, b) => b.id - a.id)
      );
    } catch (err) {
      setNotice(
        err instanceof Error ? `${err.message} (IV-04 en ${API_IV04})` : 'No se pudo consultar IV-04.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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

  const totalPending = sales.reduce((sum, sale) => sum + sale.saldo, 0);

  const availableSales = sales.filter(
    sale => getBalance(sale.id) > 0
  );

  function getBalance(saleId: number) {
    return sales.find(item => item.id === saleId)?.saldo ?? 0;
  }

  function getSaleStatus(saleId: number) {
    return sales.find(item => item.id === saleId)?.estado ?? 'PENDIENTE';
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
    // Una llave por intento de pago: si la red falla y se reintenta, IV-04 no duplica el cobro.
    setPaymentKey(nuevaLlave('caja-pago'));
    setShowNew(true);
  }

  async function registerPayment() {
    setError('');

    const selectedSaleId = Number(saleId);
    const selectedSale = sales.find(sale => sale.id === selectedSaleId);
    const numericAmount = Number(amount);

    if (!selectedSale) {
      setError('Selecciona una venta válida.');
      return;
    }

    if (!amount || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('El monto debe ser mayor que cero.');
      return;
    }

    if (Math.abs(numericAmount * 100 - Math.round(numericAmount * 100)) > 1e-6) {
      setError('El monto admite como máximo dos decimales.');
      return;
    }

    const balance = getBalance(selectedSaleId);

    if (numericAmount > balance) {
      setError(`El monto supera el saldo pendiente de ${money(balance)}.`);
      return;
    }

    setSaving(true);
    try {
      const referencia = reference.trim() || observations.trim();
      await registrarPago(
        selectedSale.id,
        {
          metodo: method,
          monto: importeTexto(numericAmount),
          ...(referencia ? { referencia: referencia.slice(0, 120) } : {})
        },
        paymentKey || nuevaLlave('caja-pago')
      );
      setShowNew(false);
      const remaining = Math.max(0, balance - numericAmount);
      setNotice(
        remaining < 0.005
          ? 'Pago registrado. La venta quedó liquidada.'
          : `Pago registrado. Saldo restante: ${money(remaining)}.`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el pago.');
    } finally {
      setSaving(false);
    }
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
            <em>{loading ? 'Cargando…' : 'Datos en tiempo real · IV-04'}</em>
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
                    {money(selectedSale.pagado)}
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
                onClick={() => void registerPayment()}
                disabled={saving}
              >
                <CheckCircle2 size={16} />
                {saving ? 'Registrando…' : 'Confirmar pago'}
              </button>

            </div>

            <p className="fe04-payment-demo-note">
              El pago se registra en IV-04. Si no capturas referencia,
              se guarda la observación como referencia del pago.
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
