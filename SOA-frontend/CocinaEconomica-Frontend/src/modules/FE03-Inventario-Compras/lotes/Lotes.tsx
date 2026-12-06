
import { useMemo, useState } from 'react';
import {
  Search,
  Package,
  CalendarDays,
  AlertTriangle,
  Clock,
  Eye,
  X,
  Filter,
  ChevronDown,
  Calendar,
  Boxes,
  CircleCheck,
  Ban,
} from 'lucide-react';

import './lotes.css';

type EstadoLote = 'Vigente' | 'Por vencer' | 'Vencido' | 'Agotado';

interface Lote {
  id: number;
  codigo: string;
  ingrediente: string;
  categoria: string;
  fechaEntrada: string;
  fechaCaducidad: string;
  cantidadInicial: number;
  cantidadDisponible: number;
  unidad: string;
  ubicacion: string;
  proveedor: string;
  estado: EstadoLote;
}

const lotesIniciales: Lote[] = [
  {
    id: 1,
    codigo: 'LOT-2026-001',
    ingrediente: 'Arroz blanco',
    categoria: 'Cereales',
    fechaEntrada: '2026-11-20',
    fechaCaducidad: '2027-05-20',
    cantidadInicial: 50,
    cantidadDisponible: 35,
    unidad: 'kg',
    ubicacion: 'Almacén A - Estante 01',
    proveedor: 'Distribuidora del Norte',
    estado: 'Vigente',
  },
  {
    id: 2,
    codigo: 'LOT-2026-002',
    ingrediente: 'Leche entera',
    categoria: 'Lácteos',
    fechaEntrada: '2026-12-01',
    fechaCaducidad: '2026-12-09',
    cantidadInicial: 30,
    cantidadDisponible: 18,
    unidad: 'L',
    ubicacion: 'Refrigerador 01',
    proveedor: 'Lácteos del Valle',
    estado: 'Por vencer',
  },
  {
    id: 3,
    codigo: 'LOT-2026-003',
    ingrediente: 'Tomate',
    categoria: 'Verduras',
    fechaEntrada: '2026-11-28',
    fechaCaducidad: '2026-12-04',
    cantidadInicial: 20,
    cantidadDisponible: 8,
    unidad: 'kg',
    ubicacion: 'Refrigerador 02',
    proveedor: 'Frutas y Verduras García',
    estado: 'Vencido',
  },
  {
    id: 4,
    codigo: 'LOT-2026-004',
    ingrediente: 'Aceite vegetal',
    categoria: 'Aceites',
    fechaEntrada: '2026-10-15',
    fechaCaducidad: '2027-10-15',
    cantidadInicial: 25,
    cantidadDisponible: 0,
    unidad: 'L',
    ubicacion: 'Almacén A - Estante 03',
    proveedor: 'Abarrotes del Pacífico',
    estado: 'Agotado',
  },
  {
    id: 5,
    codigo: 'LOT-2026-005',
    ingrediente: 'Frijol negro',
    categoria: 'Legumbres',
    fechaEntrada: '2026-11-25',
    fechaCaducidad: '2027-08-25',
    cantidadInicial: 40,
    cantidadDisponible: 32,
    unidad: 'kg',
    ubicacion: 'Almacén A - Estante 02',
    proveedor: 'Distribuidora del Norte',
    estado: 'Vigente',
  },
  {
    id: 6,
    codigo: 'LOT-2026-006',
    ingrediente: 'Queso fresco',
    categoria: 'Lácteos',
    fechaEntrada: '2026-12-02',
    fechaCaducidad: '2026-12-08',
    cantidadInicial: 12,
    cantidadDisponible: 6,
    unidad: 'kg',
    ubicacion: 'Refrigerador 01',
    proveedor: 'Lácteos del Valle',
    estado: 'Por vencer',
  },
  {
    id: 7,
    codigo: 'LOT-2026-007',
    ingrediente: 'Zanahoria',
    categoria: 'Verduras',
    fechaEntrada: '2026-11-29',
    fechaCaducidad: '2026-12-03',
    cantidadInicial: 15,
    cantidadDisponible: 0,
    unidad: 'kg',
    ubicacion: 'Refrigerador 02',
    proveedor: 'Frutas y Verduras García',
    estado: 'Agotado',
  },
];

const obtenerDiasRestantes = (fecha: string) => {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  const caducidad = new Date(`${fecha}T00:00:00`);
  return Math.ceil(
    (caducidad.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24)
  );
};

const formatearFecha = (fecha: string) =>
  new Date(`${fecha}T00:00:00`).toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

function Lotes() {
  const [lotes] = useState<Lote[]>(lotesIniciales);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [filtroCategoria, setFiltroCategoria] = useState('Todas');
  const [loteSeleccionado, setLoteSeleccionado] = useState<Lote | null>(null);

  const estadisticas = useMemo(() => ({
    total: lotes.length,
    vigentes: lotes.filter(l => l.estado === 'Vigente').length,
    porVencer: lotes.filter(l => l.estado === 'Por vencer').length,
    vencidos: lotes.filter(l => l.estado === 'Vencido').length,
  }), [lotes]);

  const lotesFiltrados = useMemo(() => {
    return lotes.filter(lote => {
      const coincideBusqueda =
        lote.codigo.toLowerCase().includes(busqueda.toLowerCase()) ||
        lote.ingrediente.toLowerCase().includes(busqueda.toLowerCase()) ||
        lote.proveedor.toLowerCase().includes(busqueda.toLowerCase());

      const coincideEstado =
        filtroEstado === 'Todos' || lote.estado === filtroEstado;

      const coincideCategoria =
        filtroCategoria === 'Todas' || lote.categoria === filtroCategoria;

      return coincideBusqueda && coincideEstado && coincideCategoria;
    });
  }, [lotes, busqueda, filtroEstado, filtroCategoria]);

  const obtenerClaseEstado = (estado: EstadoLote) => {
    switch (estado) {
      case 'Vigente':
        return 'lote-status-vigente';
      case 'Por vencer':
        return 'lote-status-alerta';
      case 'Vencido':
        return 'lote-status-vencido';
      case 'Agotado':
        return 'lote-status-agotado';
    }
  };

  const obtenerIconoEstado = (estado: EstadoLote) => {
    switch (estado) {
      case 'Vigente':
        return <CircleCheck size={14} />;
      case 'Por vencer':
        return <Clock size={14} />;
      case 'Vencido':
        return <AlertTriangle size={14} />;
      case 'Agotado':
        return <Ban size={14} />;
    }
  };

  return (
    <div className="lotes-page">

      {/* ENCABEZADO */}
      <div className="lotes-header">
        <div>
          <div className="lotes-breadcrumb">
            Inventario y compras <span>/</span> Lotes y caducidades
          </div>

          <h1> Lotes y caducidades </h1>

          <p>
            Controla la trazabilidad, disponibilidad y fechas de
            caducidad de los ingredientes.
          </p>

          <div className="lotes-title-line" />
        </div>

        <div className="lotes-header-icon">
          <Package size={27} />
        </div>
      </div>

      {/* TARJETAS */}
      <div className="lotes-stats">

        <div className="lotes-stat-card">
          <div className="lotes-stat-icon total">
            <Boxes size={21} />
          </div>
          <div>
            <span>Total de lotes</span>
            <strong>{estadisticas.total}</strong>
            <small>Registrados en inventario</small>
          </div>
        </div>

        <div className="lotes-stat-card">
          <div className="lotes-stat-icon vigente">
            <CircleCheck size={21} />
          </div>
          <div>
            <span>Lotes vigentes</span>
            <strong>{estadisticas.vigentes}</strong>
            <small>Disponibles para uso</small>
          </div>
        </div>

        <div className="lotes-stat-card">
          <div className="lotes-stat-icon alerta">
            <Clock size={21} />
          </div>
          <div>
            <span>Por vencer</span>
            <strong>{estadisticas.porVencer}</strong>
            <small>Requieren seguimiento</small>
          </div>
        </div>

        <div className="lotes-stat-card">
          <div className="lotes-stat-icon vencido">
            <AlertTriangle size={21} />
          </div>
          <div>
            <span>Lotes vencidos</span>
            <strong>{estadisticas.vencidos}</strong>
            <small>Requieren revisión</small>
          </div>
        </div>

      </div>

      {/* ALERTA */}
      {(estadisticas.porVencer > 0 || estadisticas.vencidos > 0) && (
        <div className="lotes-alert-banner">
          <div className="lotes-alert-icon">
            <AlertTriangle size={20} />
          </div>
          <div>
            <strong>Atención a las fechas de caducidad</strong>
            <p>
              Tienes {estadisticas.porVencer} lotes próximos a vencer
              y {estadisticas.vencidos} lotes vencidos.
            </p>
          </div>
        </div>
      )}

      {/* TABLA */}
      <section className="lotes-table-section">

        <div className="lotes-table-heading">
          <div>
            <h2>Control de lotes</h2>
            <p>Consulta y supervisa los lotes registrados.</p>
          </div>

          <div className="lotes-record-count">
            {lotesFiltrados.length} registros
          </div>
        </div>

        {/* FILTROS */}
        <div className="lotes-filters">

          <div className="lotes-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Buscar ingrediente, lote o proveedor..."
              value={busqueda}
              onChange={e => setBusqueda(e.target.value)}
            />
            {busqueda && (
              <button onClick={() => setBusqueda('')} aria-label="Limpiar búsqueda">
                <X size={16} />
              </button>
            )}
          </div>

          <div className="lotes-select-wrapper">
            <Filter size={16} />
            <select
              value={filtroEstado}
              onChange={e => setFiltroEstado(e.target.value)}
            >
              <option value="Todos">Todos los estados</option>
              <option value="Vigente">Vigente</option>
              <option value="Por vencer">Por vencer</option>
              <option value="Vencido">Vencido</option>
              <option value="Agotado">Agotado</option>
            </select>
            <ChevronDown size={15} />
          </div>

          <div className="lotes-select-wrapper">
            <select
              value={filtroCategoria}
              onChange={e => setFiltroCategoria(e.target.value)}
            >
              <option value="Todas">Todas las categorías</option>
              <option value="Cereales">Cereales</option>
              <option value="Lácteos">Lácteos</option>
              <option value="Verduras">Verduras</option>
              <option value="Aceites">Aceites</option>
              <option value="Legumbres">Legumbres</option>
            </select>
            <ChevronDown size={15} />
          </div>

        </div>

        {/* TABLA */}
        <div className="lotes-table-container">
          <table className="lotes-table">
            <thead>
              <tr>
                <th>LOTE / INGREDIENTE</th>
                <th>FECHA DE ENTRADA</th>
                <th>FECHA DE CADUCIDAD</th>
                <th>DISPONIBILIDAD</th>
                <th>ESTADO</th>
                <th>ACCIONES</th>
              </tr>
            </thead>

            <tbody>
              {lotesFiltrados.map(lote => {
                const dias = obtenerDiasRestantes(lote.fechaCaducidad);

                return (
                  <tr key={lote.id}>
                    <td>
                      <div className="lote-product-cell">
                        <div className="lote-product-icon">
                          <Package size={18} />
                        </div>
                        <div>
                          <strong>{lote.ingrediente}</strong>
                          <span>{lote.codigo}</span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="lote-date">
                        {formatearFecha(lote.fechaEntrada)}
                      </span>
                    </td>

                    <td>
                      <div className="lote-expiration">
                        <Calendar size={15} />
                        <div>
                          <span>{formatearFecha(lote.fechaCaducidad)}</span>
                          <small>
                            {dias < 0
                              ? `Venció hace ${Math.abs(dias)} días`
                              : dias === 0
                                ? 'Caduca hoy'
                                : `${dias} días restantes`}
                          </small>
                        </div>
                      </div>
                    </td>

                    <td>
                      <div className="lote-quantity">
                        <strong>
                          {lote.cantidadDisponible} {lote.unidad}
                        </strong>
                        <span>
                          de {lote.cantidadInicial} {lote.unidad}
                        </span>
                        <div className="lote-progress">
                          <div
                            style={{
                              width: `${lote.cantidadInicial > 0
                                ? Math.min(100, (lote.cantidadDisponible / lote.cantidadInicial) * 100)
                                : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className={`lote-status ${obtenerClaseEstado(lote.estado)}`}>
                        {obtenerIconoEstado(lote.estado)}
                        {lote.estado}
                      </span>
                    </td>

                    <td>
                      <button
                        className="lote-action-btn"
                        title="Ver detalles"
                        onClick={() => setLoteSeleccionado(lote)}
                      >
                        <Eye size={17} />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {lotesFiltrados.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <div className="lotes-empty">
                      <Package size={35} />
                      <strong>No se encontraron lotes</strong>
                      <span>Prueba cambiando los filtros de búsqueda.</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="lotes-table-footer">
          <span>
            Mostrando {lotesFiltrados.length} de {lotes.length} lotes
          </span>
          <span>Información de demostración</span>
        </div>

      </section>

      {/* MODAL DE DETALLES */}
      {loteSeleccionado && (
        <div
          className="lotes-modal-overlay"
          onClick={() => setLoteSeleccionado(null)}
        >
          <div
            className="lotes-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="lotes-modal-header">
              <div>
                <span>DETALLE DEL REGISTRO</span>
                <h2>Información del lote</h2>
              </div>
              <button onClick={() => setLoteSeleccionado(null)}>
                <X size={21} />
              </button>
            </div>

            <div className="lotes-modal-code">
              <Package size={22} />
              <div>
                <strong>{loteSeleccionado.ingrediente}</strong>
                <span>{loteSeleccionado.codigo}</span>
              </div>
            </div>

            <div className="lotes-detail-grid">
              <div>
                <span>Categoría</span>
                <strong>{loteSeleccionado.categoria}</strong>
              </div>
              <div>
                <span>Estado</span>
                <strong>{loteSeleccionado.estado}</strong>
              </div>
              <div>
                <span>Fecha de entrada</span>
                <strong>{formatearFecha(loteSeleccionado.fechaEntrada)}</strong>
              </div>
              <div>
                <span>Fecha de caducidad</span>
                <strong>{formatearFecha(loteSeleccionado.fechaCaducidad)}</strong>
              </div>
              <div>
                <span>Cantidad inicial</span>
                <strong>
                  {loteSeleccionado.cantidadInicial} {loteSeleccionado.unidad}
                </strong>
              </div>
              <div>
                <span>Cantidad disponible</span>
                <strong>
                  {loteSeleccionado.cantidadDisponible} {loteSeleccionado.unidad}
                </strong>
              </div>
              <div>
                <span>Proveedor</span>
                <strong>{loteSeleccionado.proveedor}</strong>
              </div>
              <div>
                <span>Ubicación</span>
                <strong>{loteSeleccionado.ubicacion}</strong>
              </div>
            </div>

            <div className="lotes-modal-footer">
              <button onClick={() => setLoteSeleccionado(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default Lotes;
