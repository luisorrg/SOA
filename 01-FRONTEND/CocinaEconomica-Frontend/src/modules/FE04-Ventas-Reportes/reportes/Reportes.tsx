
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  ShoppingCart,
  ReceiptText,
  CircleDollarSign,
  Download,
  CalendarDays,
  ChartColumnIncreasing,
  Package,
  Wallet,
  FileSpreadsheet
} from 'lucide-react';

import './reportes.css';
import {
  API_IV04,
  aNumero,
  listarReporteCompras,
  listarVentas,
  obtenerCompraReporte,
  type CompraReporteApi
} from '../../../services/ventas.service';

type ReportType = 'GENERAL' | 'VENTAS' | 'COMPRAS';

type Sale = {
  folio: string;
  fecha: string;
  cliente: string;
  total: number;
  pagado: number;
  estado: string;
};

type Purchase = {
  folio: string;
  fecha: string;
  proveedor: string;
  estado: 'Recibida' | 'Pendiente' | 'Parcial' | 'Cancelada';
  partidas: {
    ingrediente: string;
    cantidad: number;
    unidad: string;
    precio: number;
  }[];
};

// Datos reales: ventas de IV-04 y reporte de compras de IV-07 (API agrupada, puerto 3010).
const ESTADO_COMPRA: Record<string, Purchase['estado']> = {
  REGISTRADA: 'Pendiente',
  RECIBIDA: 'Recibida',
  RECIBIDA_PARCIAL: 'Parcial',
  CANCELADA: 'Cancelada'
};

function aCompra(c: CompraReporteApi): Purchase {
  const partidas = (c.partidas ?? []).map(pa => ({
    ingrediente: pa.ingrediente,
    cantidad: aNumero(pa.cantidad),
    unidad: pa.unidad,
    precio: aNumero(pa.costoUnitario)
  }));
  return {
    folio: `COM-${String(c.id).padStart(5, '0')}`,
    fecha: String(c.fecha).slice(0, 10),
    proveedor: c.proveedor,
    estado: ESTADO_COMPRA[c.estado] ?? 'Pendiente',
    // Sin detalle se usa el total registrado como una sola partida.
    partidas: partidas.length
      ? partidas
      : [{ ingrediente: 'Total registrado', cantidad: 1, unidad: '', precio: aNumero(c.registrado) }]
  };
}

const fechaLocal = (fecha: Date) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;

const hoy = () => fechaLocal(new Date());
const haceDias = (dias: number) => {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return fechaLocal(d);
};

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

const purchaseTotal = (purchase: Purchase) =>
  purchase.partidas.reduce(
    (sum, item) => sum + item.cantidad * item.precio,
    0
  );

export default function Reportes() {
  const [reportType, setReportType] = useState<ReportType>('GENERAL');
  const [startDate, setStartDate] = useState(haceDias(30));
  const [endDate, setEndDate] = useState(hoy());
  const [salesData, setSalesData] = useState<Sale[]>([]);
  const [purchasesData, setPurchasesData] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadData = useCallback(async () => {
    if (!startDate || !endDate || startDate > endDate) return;
    setLoading(true);
    setLoadError('');
    const errores: string[] = [];
    try {
      const ventas = await listarVentas();
      setSalesData(
        ventas.map(v => ({
          folio: v.folio,
          fecha: String(v.vendidoEn ?? '').slice(0, 10),
          cliente: 'Público en general',
          total: aNumero(v.total),
          pagado: aNumero(v.pagado),
          estado: v.estado
        }))
      );
    } catch (err) {
      errores.push(err instanceof Error ? `Ventas: ${err.message}` : 'Ventas no disponibles');
    }
    try {
      const compras = await listarReporteCompras(startDate, endDate);
      const detalles = await Promise.all(
        compras.map(c => obtenerCompraReporte(c.id).catch(() => c))
      );
      setPurchasesData(detalles.map(aCompra));
    } catch (err) {
      setPurchasesData([]);
      errores.push(
        err instanceof Error
          ? `Compras: ${err.message} (requiere rol ADMIN, ALMACEN o CONSULTA)`
          : 'Compras no disponibles'
      );
    }
    if (errores.length) setLoadError(`${errores.join(' · ')} — IV-04/05/07 en ${API_IV04}`);
    setLoading(false);
  }, [startDate, endDate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredSales = useMemo(() => {
    return salesData.filter(sale =>
      sale.fecha >= startDate && sale.fecha <= endDate
    );
  }, [salesData, startDate, endDate]);

  const filteredPurchases = useMemo(() => {
    return purchasesData.filter(purchase =>
      purchase.fecha >= startDate && purchase.fecha <= endDate
    );
  }, [purchasesData, startDate, endDate]);

  const validPurchases = filteredPurchases.filter(
    purchase => purchase.estado !== 'Cancelada'
  );

  const totalSales = filteredSales.reduce(
    (sum, sale) => sum + sale.total,
    0
  );

  const totalCollected = filteredSales.reduce(
    (sum, sale) => sum + sale.pagado,
    0
  );

  const totalPending = Math.max(0, totalSales - totalCollected);

  const totalPurchases = validPurchases.reduce(
    (sum, purchase) => sum + purchaseTotal(purchase),
    0
  );

  const cancelledPurchases = filteredPurchases.filter(
    purchase => purchase.estado === 'Cancelada'
  );

  const receivedPurchases = filteredPurchases.filter(
    purchase => purchase.estado === 'Recibida'
  );

  const partialPurchases = filteredPurchases.filter(
    purchase => purchase.estado === 'Parcial'
  );

  const pendingPurchases = filteredPurchases.filter(
    purchase => purchase.estado === 'Pendiente'
  );

  const paidSales = filteredSales.filter(
    sale => sale.estado === 'PAGADA'
  );

  const partialSales = filteredSales.filter(
    sale => sale.estado === 'PARCIAL'
  );

  const pendingSales = filteredSales.filter(
    sale => sale.estado === 'PENDIENTE'
  );

  const dailyData = useMemo(() => {
    const dates = Array.from(
      new Set([
        ...filteredSales.map(sale => sale.fecha),
        ...filteredPurchases.map(purchase => purchase.fecha)
      ])
    ).sort();

    return dates.map(date => {
      const salesAmount = filteredSales
        .filter(sale => sale.fecha === date)
        .reduce((sum, sale) => sum + sale.total, 0);

      const purchasesAmount = filteredPurchases
        .filter(purchase =>
          purchase.fecha === date &&
          purchase.estado !== 'Cancelada'
        )
        .reduce((sum, purchase) => sum + purchaseTotal(purchase), 0);

      return {
        date,
        label: new Date(`${date}T12:00:00`).toLocaleDateString('es-MX', {
          day: '2-digit',
          month: 'short'
        }),
        sales: salesAmount,
        purchases: purchasesAmount
      };
    });
  }, [filteredSales, filteredPurchases]);

  const maxDailyValue = Math.max(
    1,
    ...dailyData.flatMap(day => [day.sales, day.purchases])
  );

  const supplierSummary = useMemo(() => {
    const summary = new Map<string, number>();

    validPurchases.forEach(purchase => {
      summary.set(
        purchase.proveedor,
        (summary.get(purchase.proveedor) ?? 0) + purchaseTotal(purchase)
      );
    });

    return Array.from(summary.entries())
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total);
  }, [validPurchases]);

  const maxSupplierValue = Math.max(
    1,
    ...supplierSummary.map(supplier => supplier.total)
  );

  const purchaseStatusData = [
    { label: 'Recibidas', value: receivedPurchases.length, className: 'received' },
    { label: 'Parciales', value: partialPurchases.length, className: 'partial' },
    { label: 'Pendientes', value: pendingPurchases.length, className: 'pending' },
    { label: 'Canceladas', value: cancelledPurchases.length, className: 'cancelled' }
  ];

  function exportReport() {
    const rows: string[][] = [
      ['REPORTE DE VENTAS Y COMPRAS'],
      ['Periodo', `${startDate} al ${endDate}`],
      ['Tipo de reporte', reportType],
      [],
      ['INDICADORES'],
      ['Ventas registradas', String(filteredSales.length)],
      ['Importe vendido', String(totalSales)],
      ['Total cobrado', String(totalCollected)],
      ['Saldo pendiente', String(totalPending)],
      ['Compras vigentes', String(validPurchases.length)],
      ['Importe de compras', String(totalPurchases)],
      ['Compras canceladas', String(cancelledPurchases.length)],
      []
    ];

    if (reportType !== 'COMPRAS') {
      rows.push(
        ['VENTAS', 'FECHA', 'CLIENTE', 'TOTAL', 'COBRADO', 'ESTADO'],
        ...filteredSales.map(sale => [
          sale.folio,
          sale.fecha,
          sale.cliente,
          String(sale.total),
          String(sale.pagado),
          sale.estado
        ]),
        []
      );
    }

    if (reportType !== 'VENTAS') {
      rows.push(
        ['COMPRAS', 'FECHA', 'PROVEEDOR', 'TOTAL', 'ESTADO'],
        ...filteredPurchases.map(purchase => [
          purchase.folio,
          purchase.fecha,
          purchase.proveedor,
          String(purchaseTotal(purchase)),
          purchase.estado
        ])
      );
    }

    const csv = rows
      .map(row =>
        row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;'
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `reporte-${reportType.toLowerCase()}-${startDate}-${endDate}.csv`;
    link.click();

    URL.revokeObjectURL(url);
  }

  function setQuickPeriod(period: 'ALL' | 'WEEK') {
    if (period === 'ALL') {
      setStartDate(haceDias(365));
      setEndDate(hoy());
    } else {
      setStartDate(haceDias(7));
      setEndDate(hoy());
    }
  }

  return (
    <div className="fe04-reports">

      {/* ENCABEZADO */}
      <div className="fe04-reports-heading">
        <div>
          <h2>Reportes de ventas y compras</h2>
          <p>
            Analiza el comportamiento comercial, los ingresos
            y las compras realizadas.
          </p>
        </div>

        <button
          className="fe04-reports-export"
          onClick={exportReport}
        >
          <Download size={17} />
          Exportar reporte
        </button>
      </div>

      {/* FILTROS */}
      <section className="fe04-reports-filter-panel">

        <div className="fe04-reports-filter-title">
          <CalendarDays size={18} />
          <strong>Periodo del reporte</strong>
        </div>

        <div className="fe04-reports-filter-controls">

          <label>
            <span>Fecha inicial</span>
            <input
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={event => setStartDate(event.target.value)}
            />
          </label>

          <label>
            <span>Fecha final</span>
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={event => setEndDate(event.target.value)}
            />
          </label>

          <div className="fe04-reports-quick-filters">
            <button onClick={() => setQuickPeriod('WEEK')}>
              Últimos 7 días
            </button>
            <button onClick={() => setQuickPeriod('ALL')}>
              Último año
            </button>
          </div>

        </div>

      </section>

      {/* TABS */}
      <div className="fe04-reports-tabs">
        <button
          className={reportType === 'GENERAL' ? 'active' : ''}
          onClick={() => setReportType('GENERAL')}
        >
          <ChartColumnIncreasing size={16} />
          Resumen general
        </button>

        <button
          className={reportType === 'VENTAS' ? 'active' : ''}
          onClick={() => setReportType('VENTAS')}
        >
          <ReceiptText size={16} />
          Ventas
        </button>

        <button
          className={reportType === 'COMPRAS' ? 'active' : ''}
          onClick={() => setReportType('COMPRAS')}
        >
          <ShoppingCart size={16} />
          Compras
        </button>
      </div>

      {/* INDICADORES GENERALES */}
      <div className="fe04-reports-stat-grid">

        {reportType !== 'COMPRAS' && (
          <>
            <article className="fe04-reports-stat">
              <span className="fe04-reports-stat-icon sales">
                <TrendingUp size={20} />
              </span>
              <div>
                <small>Importe vendido</small>
                <strong>{money(totalSales)}</strong>
                <em>{filteredSales.length} ventas registradas</em>
              </div>
            </article>

            <article className="fe04-reports-stat">
              <span className="fe04-reports-stat-icon collected">
                <Wallet size={20} />
              </span>
              <div>
                <small>Total cobrado</small>
                <strong>{money(totalCollected)}</strong>
                <em>Pagos aplicados</em>
              </div>
            </article>

            <article className="fe04-reports-stat">
              <span className="fe04-reports-stat-icon pending">
                <CircleDollarSign size={20} />
              </span>
              <div>
                <small>Saldo pendiente</small>
                <strong>{money(totalPending)}</strong>
                <em>Importe por cobrar</em>
              </div>
            </article>
          </>
        )}

        {reportType !== 'VENTAS' && (
          <article className="fe04-reports-stat">
            <span className="fe04-reports-stat-icon purchases">
              <ShoppingCart size={20} />
            </span>
            <div>
              <small>Importe de compras</small>
              <strong>{money(totalPurchases)}</strong>
              <em>{validPurchases.length} compras no canceladas</em>
            </div>
          </article>
        )}

      </div>

      {/* RESUMEN GENERAL */}
      {reportType === 'GENERAL' && (
        <>
          <section className="fe04-reports-panel">

            <div className="fe04-reports-panel-heading">
              <div>
                <h3>Comparativo de ventas y compras</h3>
                <p>Importes registrados por día en el periodo seleccionado.</p>
              </div>

              <div className="fe04-reports-legend">
                <span><i className="sales-dot" /> Ventas</span>
                <span><i className="purchases-dot" /> Compras</span>
              </div>
            </div>

            <div className="fe04-reports-chart">
              {dailyData.length > 0 ? dailyData.map(day => (
                <div className="fe04-reports-chart-column" key={day.date}>

                  <div className="fe04-reports-bars">
                    <div
                      className="fe04-reports-bar sales-bar"
                      style={{
                        height: `${Math.max(3, day.sales / maxDailyValue * 100)}%`
                      }}
                      title={`Ventas: ${money(day.sales)}`}
                    />

                    <div
                      className="fe04-reports-bar purchases-bar"
                      style={{
                        height: `${Math.max(3, day.purchases / maxDailyValue * 100)}%`
                      }}
                      title={`Compras: ${money(day.purchases)}`}
                    />
                  </div>

                  <span>{day.label}</span>
                </div>
              )) : (
                <div className="fe04-reports-no-data">
                  No hay movimientos en el periodo seleccionado.
                </div>
              )}
            </div>

            <div className="fe04-reports-chart-note">
              <span>Los importes de compras excluyen las operaciones canceladas.</span>
            </div>

          </section>

          <div className="fe04-reports-two-columns">

            <section className="fe04-reports-panel">
              <div className="fe04-reports-panel-heading">
                <div>
                  <h3>Estado de ventas</h3>
                  <p>Distribución de las ventas registradas.</p>
                </div>
              </div>

              <div className="fe04-reports-status-list">
                <div>
                  <span className="status-marker paid" />
                  <span>Pagadas</span>
                  <strong>{paidSales.length}</strong>
                </div>
                <div>
                  <span className="status-marker partial" />
                  <span>Pago parcial</span>
                  <strong>{partialSales.length}</strong>
                </div>
                <div>
                  <span className="status-marker pending" />
                  <span>Pendientes</span>
                  <strong>{pendingSales.length}</strong>
                </div>
              </div>
            </section>

            <section className="fe04-reports-panel">
              <div className="fe04-reports-panel-heading">
                <div>
                  <h3>Estado de compras</h3>
                  <p>Seguimiento de pedidos a proveedores.</p>
                </div>
              </div>

              <div className="fe04-reports-status-list">
                {purchaseStatusData.map(item => (
                  <div key={item.label}>
                    <span className={`status-marker ${item.className}`} />
                    <span>{item.label}</span>
                    <strong>{item.value}</strong>
                  </div>
                ))}
              </div>
            </section>

          </div>
        </>
      )}

      {/* REPORTE DE VENTAS */}
      {reportType === 'VENTAS' && (
        <>
          <div className="fe04-reports-two-columns">

            <section className="fe04-reports-panel">
              <div className="fe04-reports-panel-heading">
                <div>
                  <h3>Estado de ventas</h3>
                  <p>Distribución de operaciones por estado.</p>
                </div>
              </div>

              <div className="fe04-reports-status-list">
                <div>
                  <span className="status-marker paid" />
                  <span>Pagadas</span>
                  <strong>{paidSales.length}</strong>
                </div>
                <div>
                  <span className="status-marker partial" />
                  <span>Pago parcial</span>
                  <strong>{partialSales.length}</strong>
                </div>
                <div>
                  <span className="status-marker pending" />
                  <span>Pendientes</span>
                  <strong>{pendingSales.length}</strong>
                </div>
              </div>
            </section>

            <section className="fe04-reports-panel">
              <div className="fe04-reports-panel-heading">
                <div>
                  <h3>Resumen de cobros</h3>
                  <p>Comparación de venta y dinero recibido.</p>
                </div>
              </div>

              <div className="fe04-reports-collection">
                <div>
                  <span>Importe vendido</span>
                  <strong>{money(totalSales)}</strong>
                </div>
                <div>
                  <span>Importe cobrado</span>
                  <strong>{money(totalCollected)}</strong>
                </div>
                <div>
                  <span>Saldo pendiente</span>
                  <strong>{money(totalPending)}</strong>
                </div>
                <div className="fe04-reports-progress">
                  <span
                    style={{
                      width: `${totalSales > 0 ? totalCollected / totalSales * 100 : 0}%`
                    }}
                  />
                </div>
                <small>
                  {totalSales > 0
                    ? `${((totalCollected / totalSales) * 100).toFixed(1)}% del importe vendido ha sido cobrado`
                    : 'Sin ventas en el periodo'}
                </small>
              </div>
            </section>

          </div>

          <section className="fe04-reports-panel">
            <div className="fe04-reports-panel-heading">
              <div>
                <h3>Detalle de ventas</h3>
                <p>Relación de ventas incluidas en el periodo.</p>
              </div>
            </div>

            <div className="fe04-reports-table-wrap">
              <table className="fe04-reports-table">
                <thead>
                  <tr>
                    <th>Folio</th>
                    <th>Fecha</th>
                    <th>Cliente</th>
                    <th>Total</th>
                    <th>Cobrado</th>
                    <th>Saldo</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSales.map(sale => (
                    <tr key={sale.folio}>
                      <td><strong>{sale.folio}</strong></td>
                      <td>{dateLabel(sale.fecha)}</td>
                      <td>{sale.cliente}</td>
                      <td>{money(sale.total)}</td>
                      <td>{money(sale.pagado)}</td>
                      <td>{money(sale.total - sale.pagado)}</td>
                      <td>
                        <span className={`fe04-reports-status ${sale.estado.toLowerCase()}`}>
                          {sale.estado}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredSales.length === 0 && (
                    <tr>
                      <td colSpan={7} className="fe04-reports-empty">
                        No hay ventas en este periodo.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* REPORTE DE COMPRAS */}
      {reportType === 'COMPRAS' && (
        <>
          <div className="fe04-reports-two-columns">

            <section className="fe04-reports-panel">
              <div className="fe04-reports-panel-heading">
                <div>
                  <h3>Estado de compras</h3>
                  <p>Seguimiento de pedidos a proveedores.</p>
                </div>
              </div>

              <div className="fe04-reports-status-list">
                {purchaseStatusData.map(item => (
                  <div key={item.label}>
                    <span className={`status-marker ${item.className}`} />
                    <span>{item.label}</span>
                    <strong>{item.value}</strong>
                  </div>
                ))}
              </div>
            </section>

            <section className="fe04-reports-panel">
              <div className="fe04-reports-panel-heading">
                <div>
                  <h3>Compras por proveedor</h3>
                  <p>Importe acumulado de compras no canceladas.</p>
                </div>
              </div>

              <div className="fe04-reports-suppliers">
                {supplierSummary.map(supplier => (
                  <div className="fe04-reports-supplier" key={supplier.name}>
                    <div>
                      <span>{supplier.name}</span>
                      <strong>{money(supplier.total)}</strong>
                    </div>
                    <div className="fe04-reports-supplier-track">
                      <span
                        style={{
                          width: `${supplier.total / maxSupplierValue * 100}%`
                        }}
                      />
                    </div>
                  </div>
                ))}

                {supplierSummary.length === 0 && (
                  <div className="fe04-reports-no-data">
                    No hay compras vigentes en este periodo.
                  </div>
                )}
              </div>
            </section>

          </div>

          <section className="fe04-reports-panel">
            <div className="fe04-reports-panel-heading">
              <div>
                <h3>Detalle de compras</h3>
                <p>Compras registradas y su estado de recepción.</p>
              </div>
            </div>

            <div className="fe04-reports-table-wrap">
              <table className="fe04-reports-table">
                <thead>
                  <tr>
                    <th>Folio</th>
                    <th>Fecha</th>
                    <th>Proveedor</th>
                    <th>Partidas</th>
                    <th>Total</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPurchases.map(purchase => (
                    <tr key={purchase.folio}>
                      <td><strong>{purchase.folio}</strong></td>
                      <td>{dateLabel(purchase.fecha)}</td>
                      <td>{purchase.proveedor}</td>
                      <td>{purchase.partidas.length}</td>
                      <td>{money(purchaseTotal(purchase))}</td>
                      <td>
                        <span className={`fe04-reports-status ${purchase.estado.toLowerCase()}`}>
                          {purchase.estado}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredPurchases.length === 0 && (
                    <tr>
                      <td colSpan={6} className="fe04-reports-empty">
                        No hay compras en este periodo.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* NOTA */}
      <div className="fe04-reports-footnote">
        <FileSpreadsheet size={16} />
        <span>
          {loading
            ? 'Consultando IV-04 e IV-07…'
            : loadError ||
              'Reporte con datos reales de IV-04 (ventas) e IV-07 (compras). Los importes de compras se calculan con cantidad por costo unitario y excluyen compras canceladas de los indicadores principales.'}
        </span>
      </div>

    </div>
  );
}
