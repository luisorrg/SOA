
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import {
  obtenerCompras,
  obtenerLotes,
  obtenerMovimientos,
  type AnyRow,
} from '../FE03InventarioCompras';

type EstadoLote = 'Vigente' | 'Por vencer' | 'Vencido' | 'Agotado';

interface Lote {
  id: number;
  codigo: string;
  ingrediente: string;
  categoria: string;
  fechaEntrada: string;
  fechaCaducidad: string | null;
  cantidadInicial: number;
  cantidadDisponible: number;
  unidad: string;
  ubicacion: string;
  proveedor: string;
  estado: EstadoLote;
}

// Datos reales: IV-01 (GET /api/lotes), IV-02 (entradas por lote) e IV-03 (proveedor de la compra).
const ESTADOS_API: Record<string, EstadoLote> = {
  UTILIZABLE: 'Vigente',
  POR_VENCER: 'Por vencer',
  VENCIDO: 'Vencido',
  AGOTADO: 'Agotado',
};

const CATEGORIA_POR_UNIDAD: Record<string, string> = {
  kg: 'Peso (kg)',
  l: 'Volumen (l)',
  pza: 'Piezas (pza)',
};

const fechaLocal = (valor: unknown): string => {
  if (!valor) return '';
  const texto = String(valor);
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
  const fecha = new Date(texto.includes('T') ? texto : texto.replace(' ', 'T'));
  if (Number.isNaN(fecha.getTime())) return texto.slice(0, 10);
  const mm = String(fecha.getMonth() + 1).padStart(2, '0');
  const dd = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mm}-${dd}`;
};

function aLote(fila: AnyRow, entradas: Map<number, number>, proveedores: Map<number, string>): Lote {
  const saldo = Number(fila.saldo ?? 0);
  const compraId = fila.compraId == null ? null : Number(fila.compraId);
  return {
    id: Number(fila.id),
    codigo: fila.codigo || `LOTE-${fila.id}`,
    ingrediente: String(fila.ingrediente ?? `Ingrediente #${fila.ingredienteId}`),
    categoria: CATEGORIA_POR_UNIDAD[String(fila.unidad)] ?? String(fila.unidad ?? '—'),
    fechaEntrada: fechaLocal(fila.recibidoEn),
    fechaCaducidad: fila.fechaCaducidad ? String(fila.fechaCaducidad) : null,
    cantidadInicial: Math.max(entradas.get(Number(fila.id)) ?? saldo, saldo),
    cantidadDisponible: saldo,
    unidad: String(fila.unidad ?? ''),
    ubicacion: compraId ? `Recepción de compra #${compraId}` : 'Inventario inicial',
    proveedor: compraId ? proveedores.get(compraId) ?? `Compra #${compraId}` : 'Sin proveedor',
    estado: ESTADOS_API[String(fila.estado)] ?? 'Vigente',
  };
}

const obtenerDiasRestantes = (fecha: string | null) => {
  if (!fecha) return Number.POSITIVE_INFINITY;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  const caducidad = new Date(`${fecha}T00:00:00`);
  return Math.ceil(
    (caducidad.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24)
  );
};

const formatearFecha = (fecha: string | null) =>
  !fecha ? 'Sin caducidad' : new Date(`${fecha}T00:00:00`).toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

function Lotes() {
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');

  const cargarLotes = useCallback(async () => {
    setCargando(true);
    setErrorCarga('');
    try {
      const filas = await obtenerLotes('?incluirAgotados=true');
      // Datos complementarios: si IV-02 o IV-03 no responden, los lotes se muestran igual.
      const [movimientos, compras] = await Promise.all([
        obtenerMovimientos('?tipo=ENTRADA&limite=200').catch(() => [] as AnyRow[]),
        obtenerCompras().catch(() => [] as AnyRow[]),
      ]);
      const entradas = new Map<number, number>();
      for (const m of movimientos) {
        const id = Number(m.loteId);
        entradas.set(id, (entradas.get(id) ?? 0) + Math.abs(Number(m.cantidad ?? 0)));
      }
      const proveedores = new Map<number, string>(
        compras.map(c => [Number(c.id), String(c.proveedor ?? '')] as [number, string])
      );
      setLotes(filas.map(f => aLote(f, entradas, proveedores)));
    } catch (error) {
      setErrorCarga(error instanceof Error ? error.message : 'No se pudieron cargar los lotes (IV-01).');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarLotes();
  }, [cargarLotes]);

  const categorias = useMemo(
    () => Array.from(new Set(lotes.map(l => l.categoria))).sort(),
    [lotes]
  );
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
              <option value="Todas">Todas las unidades</option>
              {categorias.map(categoria => (
                <option key={categoria} value={categoria}>{categoria}</option>
              ))}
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
                            {!Number.isFinite(dias)
                              ? 'No controla caducidad'
                              : dias < 0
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
                      <strong>
                        {cargando ? 'Cargando lotes…' : errorCarga ? 'No se pudo consultar IV-01' : 'No se encontraron lotes'}
                      </strong>
                      <span>
                        {errorCarga || (lotes.length ? 'Prueba cambiando los filtros de búsqueda.' : 'Aún no hay lotes registrados.')}
                      </span>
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
          <span>
            {cargando
              ? 'Cargando lotes…'
              : errorCarga
                ? `Error: ${errorCarga}`
                : 'Datos en tiempo real · IV-01'}
          </span>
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
