
import { useMemo, useState } from 'react';
import {
  Search,
  ArrowDownToLine,
  ArrowUpFromLine,
  RefreshCw,
  ArrowLeftRight,
  CalendarDays,
  Package,
  Eye,
  X,
  Filter,
  ChevronDown,
  Clock,
  UserRound,
  FileText,
  Boxes,
} from 'lucide-react';

import './movimientos.css';

type TipoMovimiento = 'Entrada' | 'Salida' | 'Ajuste';

interface Movimiento {
  id: number;
  folio: string;
  fecha: string;
  hora: string;
  ingrediente: string;
  lote: string;
  tipo: TipoMovimiento;
  cantidad: number;
  unidad: string;
  usuario: string;
  motivo: string;
  observaciones: string;
}

const movimientosIniciales: Movimiento[] = [
  {
    id: 1,
    folio: 'MOV-2026-001',
    fecha: '2026-12-05',
    hora: '08:30',
    ingrediente: 'Arroz blanco',
    lote: 'LOT-2026-001',
    tipo: 'Entrada',
    cantidad: 25,
    unidad: 'kg',
    usuario: 'María López',
    motivo: 'Recepción de compra',
    observaciones: 'Recepción de mercancía en buen estado.',
  },
  {
    id: 2,
    folio: 'MOV-2026-002',
    fecha: '2026-12-05',
    hora: '09:15',
    ingrediente: 'Tomate',
    lote: 'LOT-2026-003',
    tipo: 'Salida',
    cantidad: 5,
    unidad: 'kg',
    usuario: 'Carlos Ramírez',
    motivo: 'Consumo en producción',
    observaciones: 'Entrega al área de cocina.',
  },
  {
    id: 3,
    folio: 'MOV-2026-003',
    fecha: '2026-12-04',
    hora: '10:20',
    ingrediente: 'Leche entera',
    lote: 'LOT-2026-002',
    tipo: 'Entrada',
    cantidad: 15,
    unidad: 'L',
    usuario: 'María López',
    motivo: 'Recepción de compra',
    observaciones: 'Producto recibido y almacenado en refrigeración.',
  },
  {
    id: 4,
    folio: 'MOV-2026-004',
    fecha: '2026-12-04',
    hora: '11:45',
    ingrediente: 'Aceite vegetal',
    lote: 'LOT-2026-004',
    tipo: 'Ajuste',
    cantidad: 2,
    unidad: 'L',
    usuario: 'José Hernández',
    motivo: 'Corrección de inventario',
    observaciones: 'Se corrigió la cantidad después del conteo físico.',
  },
  {
    id: 5,
    folio: 'MOV-2026-005',
    fecha: '2026-12-03',
    hora: '12:10',
    ingrediente: 'Frijol negro',
    lote: 'LOT-2026-005',
    tipo: 'Salida',
    cantidad: 8,
    unidad: 'kg',
    usuario: 'Carlos Ramírez',
    motivo: 'Consumo en producción',
    observaciones: 'Salida para preparación de alimentos.',
  },
  {
    id: 6,
    folio: 'MOV-2026-006',
    fecha: '2026-12-03',
    hora: '14:30',
    ingrediente: 'Queso fresco',
    lote: 'LOT-2026-006',
    tipo: 'Entrada',
    cantidad: 12,
    unidad: 'kg',
    usuario: 'María López',
    motivo: 'Recepción de compra',
    observaciones: 'Lote recibido con fecha de caducidad registrada.',
  },
  {
    id: 7,
    folio: 'MOV-2026-007',
    fecha: '2026-12-02',
    hora: '15:00',
    ingrediente: 'Zanahoria',
    lote: 'LOT-2026-007',
    tipo: 'Salida',
    cantidad: 3,
    unidad: 'kg',
    usuario: 'José Hernández',
    motivo: 'Consumo en producción',
    observaciones: 'Entrega al área de preparación.',
  },
  {
    id: 8,
    folio: 'MOV-2026-008',
    fecha: '2026-12-01',
    hora: '16:20',
    ingrediente: 'Arroz blanco',
    lote: 'LOT-2026-001',
    tipo: 'Ajuste',
    cantidad: 1,
    unidad: 'kg',
    usuario: 'José Hernández',
    motivo: 'Diferencia en conteo físico',
    observaciones: 'Se registró una diferencia de inventario.',
  },
];

const formatearFecha = (fecha: string) =>
  new Date(`${fecha}T00:00:00`).toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

function Movimientos() {
  const [movimientos] = useState<Movimiento[]>(movimientosIniciales);
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('Todos');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [seleccionado, setSeleccionado] = useState<Movimiento | null>(null);

  const movimientosFiltrados = useMemo(() => {
    return movimientos.filter(movimiento => {
      const texto = busqueda.toLowerCase();

      const coincideBusqueda =
        movimiento.folio.toLowerCase().includes(texto) ||
        movimiento.ingrediente.toLowerCase().includes(texto) ||
        movimiento.lote.toLowerCase().includes(texto) ||
        movimiento.usuario.toLowerCase().includes(texto);

      const coincideTipo =
        filtroTipo === 'Todos' || movimiento.tipo === filtroTipo;

      const coincideFechaInicio =
        !fechaInicio || movimiento.fecha >= fechaInicio;

      const coincideFechaFin =
        !fechaFin || movimiento.fecha <= fechaFin;

      return (
        coincideBusqueda &&
        coincideTipo &&
        coincideFechaInicio &&
        coincideFechaFin
      );
    });
  }, [movimientos, busqueda, filtroTipo, fechaInicio, fechaFin]);

  const estadisticas = useMemo(() => ({
    total: movimientosFiltrados.length,
    entradas: movimientosFiltrados.filter(m => m.tipo === 'Entrada').length,
    salidas: movimientosFiltrados.filter(m => m.tipo === 'Salida').length,
    ajustes: movimientosFiltrados.filter(m => m.tipo === 'Ajuste').length,
  }), [movimientosFiltrados]);

  const limpiarFiltros = () => {
    setBusqueda('');
    setFiltroTipo('Todos');
    setFechaInicio('');
    setFechaFin('');
  };

  const iconoTipo = (tipo: TipoMovimiento) => {
    if (tipo === 'Entrada') return <ArrowDownToLine size={16} />;
    if (tipo === 'Salida') return <ArrowUpFromLine size={16} />;
    return <RefreshCw size={16} />;
  };

  const claseTipo = (tipo: TipoMovimiento) => {
    if (tipo === 'Entrada') return 'mov-tipo-entrada';
    if (tipo === 'Salida') return 'mov-tipo-salida';
    return 'mov-tipo-ajuste';
  };

  return (
    <div className="mov-page">

      {/* ENCABEZADO */}
      <header className="mov-header">
        <div>
          <div className="mov-breadcrumb">
            Inventario y compras <span>/</span> Movimientos
          </div>

          <h1>Movimientos de inventario</h1>

          <p>
            Consulta y supervisa las entradas, salidas y ajustes
            realizados en el inventario.
          </p>

          <div className="mov-title-line" />
        </div>

        <div className="mov-header-icon">
          <ArrowLeftRight size={27} />
        </div>
      </header>

      {/* TARJETAS DE RESUMEN */}
      <section className="mov-stats">

        <article className="mov-stat-card">
          <div className="mov-stat-icon total">
            <Boxes size={21} />
          </div>
          <div>
            <span>Total de movimientos</span>
            <strong>{estadisticas.total}</strong>
            <small>Registros encontrados</small>
          </div>
        </article>

        <article className="mov-stat-card">
          <div className="mov-stat-icon entrada">
            <ArrowDownToLine size={21} />
          </div>
          <div>
            <span>Entradas</span>
            <strong>{estadisticas.entradas}</strong>
            <small>Ingresos de mercancía</small>
          </div>
        </article>

        <article className="mov-stat-card">
          <div className="mov-stat-icon salida">
            <ArrowUpFromLine size={21} />
          </div>
          <div>
            <span>Salidas</span>
            <strong>{estadisticas.salidas}</strong>
            <small>Consumo de inventario</small>
          </div>
        </article>

        <article className="mov-stat-card">
          <div className="mov-stat-icon ajuste">
            <RefreshCw size={21} />
          </div>
          <div>
            <span>Ajustes</span>
            <strong>{estadisticas.ajustes}</strong>
            <small>Correcciones registradas</small>
          </div>
        </article>

      </section>

      {/* INFORMACIÓN */}
      <div className="mov-info-banner">
        <div className="mov-info-icon">
          <Clock size={19} />
        </div>
        <div>
          <strong>Historial de movimientos</strong>
          <p>
            Consulta la trazabilidad de los ingredientes y revisa
            quién realizó cada operación.
          </p>
        </div>
      </div>

      {/* CONTENIDO PRINCIPAL */}
      <section className="mov-table-section">

        <div className="mov-section-heading">
          <div>
            <h2>Historial de movimientos</h2>
            <p>Registro de operaciones del inventario.</p>
          </div>

          <span className="mov-count">
            {movimientosFiltrados.length} registros
          </span>
        </div>

        {/* FILTROS */}
        <div className="mov-filters">

          <div className="mov-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Buscar folio, ingrediente, lote o usuario..."
              value={busqueda}
              onChange={e => setBusqueda(e.target.value)}
            />
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                aria-label="Limpiar búsqueda"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="mov-select-wrapper">
            <Filter size={16} />
            <select
              value={filtroTipo}
              onChange={e => setFiltroTipo(e.target.value)}
            >
              <option value="Todos">Todos los tipos</option>
              <option value="Entrada">Entradas</option>
              <option value="Salida">Salidas</option>
              <option value="Ajuste">Ajustes</option>
            </select>
            <ChevronDown size={15} />
          </div>

          <div className="mov-date-filter">
            <CalendarDays size={16} />
            <input
              type="date"
              aria-label="Fecha inicial"
              value={fechaInicio}
              onChange={e => setFechaInicio(e.target.value)}
            />
          </div>

          <div className="mov-date-filter">
            <CalendarDays size={16} />
            <input
              type="date"
              aria-label="Fecha final"
              value={fechaFin}
              onChange={e => setFechaFin(e.target.value)}
            />
          </div>

          <button
            className="mov-clear-btn"
            type="button"
            onClick={limpiarFiltros}
          >
            Limpiar
          </button>

        </div>

        {/* TABLA */}
        <div className="mov-table-container">
          <table className="mov-table">
            <thead>
              <tr>
                <th>FOLIO</th>
                <th>FECHA Y HORA</th>
                <th>INGREDIENTE</th>
                <th>TIPO</th>
                <th>CANTIDAD</th>
                <th>LOTE</th>
                <th>RESPONSABLE</th>
                <th>DETALLES</th>
              </tr>
            </thead>

            <tbody>
              {movimientosFiltrados.map(movimiento => (
                <tr key={movimiento.id}>
                  <td>
                    <span className="mov-folio">
                      {movimiento.folio}
                    </span>
                  </td>

                  <td>
                    <div className="mov-date-cell">
                      <strong>{formatearFecha(movimiento.fecha)}</strong>
                      <span>{movimiento.hora} h</span>
                    </div>
                  </td>

                  <td>
                    <div className="mov-product-cell">
                      <div className="mov-product-icon">
                        <Package size={17} />
                      </div>
                      <strong>{movimiento.ingrediente}</strong>
                    </div>
                  </td>

                  <td>
                    <span className={`mov-type ${claseTipo(movimiento.tipo)}`}>
                      {iconoTipo(movimiento.tipo)}
                      {movimiento.tipo}
                    </span>
                  </td>

                  <td>
                    <strong className="mov-quantity">
                      {movimiento.tipo === 'Entrada' ? '+' : movimiento.tipo === 'Salida' ? '−' : '±'}
                      {movimiento.cantidad} {movimiento.unidad}
                    </strong>
                  </td>

                  <td>
                    <span className="mov-lot">{movimiento.lote}</span>
                  </td>

                  <td>
                    <div className="mov-user-cell">
                      <UserRound size={15} />
                      <span>{movimiento.usuario}</span>
                    </div>
                  </td>

                  <td>
                    <button
                      className="mov-detail-btn"
                      type="button"
                      title="Consultar detalles"
                      onClick={() => setSeleccionado(movimiento)}
                    >
                      <Eye size={17} />
                    </button>
                  </td>
                </tr>
              ))}

              {movimientosFiltrados.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    <div className="mov-empty">
                      <ArrowLeftRight size={35} />
                      <strong>No se encontraron movimientos</strong>
                      <span>Modifica los filtros para consultar otros registros.</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mov-table-footer">
          <span>
            Mostrando {movimientosFiltrados.length} de {movimientos.length} movimientos
          </span>
          <span>Información de demostración</span>
        </div>

      </section>

      {/* MODAL DE DETALLES */}
      {seleccionado && (
        <div
          className="mov-modal-overlay"
          onClick={() => setSeleccionado(null)}
        >
          <div
            className="mov-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="mov-modal-header">
              <div>
                <span>INFORMACIÓN DEL REGISTRO</span>
                <h2>Detalle del movimiento</h2>
              </div>

              <button
                type="button"
                onClick={() => setSeleccionado(null)}
                aria-label="Cerrar"
              >
                <X size={21} />
              </button>
            </div>

            <div className="mov-modal-folio">
              <div className="mov-modal-folio-icon">
                {iconoTipo(seleccionado.tipo)}
              </div>
              <div>
                <strong>{seleccionado.folio}</strong>
                <span>{seleccionado.ingrediente}</span>
              </div>
              <span className={`mov-type ${claseTipo(seleccionado.tipo)}`}>
                {seleccionado.tipo}
              </span>
            </div>

            <div className="mov-detail-grid">
              <div>
                <span>Fecha</span>
                <strong>{formatearFecha(seleccionado.fecha)}</strong>
              </div>
              <div>
                <span>Hora</span>
                <strong>{seleccionado.hora} h</strong>
              </div>
              <div>
                <span>Cantidad</span>
                <strong>{seleccionado.cantidad} {seleccionado.unidad}</strong>
              </div>
              <div>
                <span>Lote relacionado</span>
                <strong>{seleccionado.lote}</strong>
              </div>
              <div>
                <span>Responsable</span>
                <strong>{seleccionado.usuario}</strong>
              </div>
              <div>
                <span>Tipo de movimiento</span>
                <strong>{seleccionado.tipo}</strong>
              </div>
            </div>

            <div className="mov-detail-description">
              <div className="mov-description-heading">
                <FileText size={17} />
                <strong>Motivo del movimiento</strong>
              </div>
              <p>{seleccionado.motivo}</p>

              <div className="mov-description-heading">
                <FileText size={17} />
                <strong>Observaciones</strong>
              </div>
              <p>{seleccionado.observaciones || 'Sin observaciones.'}</p>
            </div>

            <div className="mov-modal-footer">
              <button
                type="button"
                onClick={() => setSeleccionado(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default Movimientos;
