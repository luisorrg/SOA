
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  ShoppingCart,
  ClipboardList,
  Clock,
  CircleCheck,
  DollarSign,
  Plus,
  Eye,
  X,
  ChevronDown,
  CalendarDays,
  Package,
  Trash2,
  FileText,
  Filter,
} from 'lucide-react';

import './compras.css';
import {
  obtenerCompras,
  obtenerDetalleCompra,
  obtenerIngredientes,
  obtenerProveedores,
  registrarCompra as registrarCompraApi,
  registrarRecepcion,
  type AnyRow,
} from '../FE03InventarioCompras';
import { requireSessionUserId } from '../../../services/auth.service';

type EstadoCompra = 'Pendiente' | 'Recibida' | 'Parcial' | 'Cancelada';

interface Partida {
  partidaId?: number;
  ingredienteId?: number;
  controlaCaducidad?: boolean;
  ingrediente: string;
  cantidad: number;
  unidad: string;
  precio: number;
}

interface Compra {
  id: number;
  folio: string;
  proveedor: string;
  fecha: string;
  estado: EstadoCompra;
  partidas: Partida[];
  observaciones: string;
  total: number;
  totalPartidas: number;
}

// Datos reales: IV-03 (compras y proveedores) e IV-01 (catálogo de ingredientes).
const ESTADOS_API: Record<string, EstadoCompra> = {
  REGISTRADA: 'Pendiente',
  RECIBIDA: 'Recibida',
  RECIBIDA_PARCIAL: 'Parcial',
  CANCELADA: 'Cancelada',
};

function aCompra(fila: AnyRow): Compra {
  return {
    id: Number(fila.id),
    folio: `COM-${String(fila.id).padStart(5, '0')}`,
    proveedor: String(fila.proveedor ?? `Proveedor #${fila.proveedorId}`),
    fecha: String(fila.fecha ?? '').slice(0, 10),
    estado: ESTADOS_API[String(fila.estado)] ?? 'Pendiente',
    partidas: Array.isArray(fila.partidas)
      ? fila.partidas.map((pa: AnyRow) => ({
          partidaId: Number(pa.id),
          ingredienteId: Number(pa.ingredienteId),
          controlaCaducidad: Boolean(pa.controlaCaducidad),
          ingrediente: String(pa.ingrediente),
          cantidad: Number(pa.cantidad),
          unidad: String(pa.unidad),
          precio: Number(pa.costoUnitario),
        }))
      : [],
    observaciones: fila.notaFolio ? `Nota del proveedor: ${fila.notaFolio}` : '',
    total: Number(fila.total ?? 0),
    totalPartidas: Array.isArray(fila.partidas) ? fila.partidas.length : Number(fila.totalPartidas ?? 0),
  };
}

const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const moneda = (valor: number) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(valor);

const formatearFecha = (fecha: string) =>
  new Date(`${fecha}T00:00:00`).toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

const calcularTotal = (compra: Compra) => compra.total;

function Compras() {
  const [compras, setCompras] = useState<Compra[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  const [errorForm, setErrorForm] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [proveedoresApi, setProveedoresApi] = useState<AnyRow[]>([]);
  const [catalogoIngredientes, setCatalogoIngredientes] = useState<AnyRow[]>([]);
  const [caducidades, setCaducidades] = useState<Record<number, string>>({});
  const [recibiendo, setRecibiendo] = useState(false);

  const cargarCompras = useCallback(async () => {
    setCargando(true);
    setErrorCarga('');
    try {
      const filas = await obtenerCompras();
      setCompras(filas.map(aCompra));
    } catch (error) {
      setErrorCarga(error instanceof Error ? error.message : 'No se pudo consultar IV-03.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarCompras();
    obtenerProveedores()
      .then(lista => setProveedoresApi(lista.filter(pr => pr.activo === undefined || Boolean(Number(pr.activo)) || pr.activo === true)))
      .catch(() => setProveedoresApi([]));
    obtenerIngredientes()
      .then(lista => setCatalogoIngredientes(lista.filter(i => i.activo === undefined || Boolean(Number(i.activo)) || i.activo === true)))
      .catch(() => setCatalogoIngredientes([]));
  }, [cargarCompras]);

  const verDetalle = async (compra: Compra) => {
    setCompraSeleccionada(compra);
    setCaducidades({});
    try {
      const detalle = await obtenerDetalleCompra(compra.id);
      setCompraSeleccionada(aCompra(detalle));
    } catch (error) {
      setErrorCarga(error instanceof Error ? error.message : 'No se pudo cargar el detalle.');
    }
  };

  const recibirCompra = async () => {
    if (!compraSeleccionada) return;
    const faltaFecha = compraSeleccionada.partidas.some(
      pa => pa.controlaCaducidad && !caducidades[pa.partidaId ?? 0]
    );
    if (faltaFecha) {
      setErrorCarga('Captura la fecha de caducidad de los ingredientes que la controlan.');
      return;
    }
    setRecibiendo(true);
    try {
      await registrarRecepcion(compraSeleccionada.id, {
        usuarioId: requireSessionUserId(),
        lineas: compraSeleccionada.partidas.map(pa => ({
          partidaId: pa.partidaId,
          cantidadAceptada: pa.cantidad,
          cantidadRechazada: 0,
          fechaCaducidad: pa.controlaCaducidad ? caducidades[pa.partidaId ?? 0] : null,
        })),
      });
      setCompraSeleccionada(null);
      await cargarCompras();
    } catch (error) {
      setErrorCarga(error instanceof Error ? error.message : 'No se pudo registrar la recepción.');
    } finally {
      setRecibiendo(false);
    }
  };
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [compraSeleccionada, setCompraSeleccionada] = useState<Compra | null>(null);
  const [modalNueva, setModalNueva] = useState(false);

  const [proveedor, setProveedor] = useState('');
  const [fechaCompra, setFechaCompra] = useState(hoyLocal());
  const [observaciones, setObservaciones] = useState('');
  const [partidas, setPartidas] = useState<Partida[]>([
    { ingrediente: '', cantidad: 1, unidad: 'kg', precio: 0 },
  ]);

  const comprasFiltradas = useMemo(() => {
    return compras.filter(compra => {
      const texto = busqueda.toLowerCase();

      const coincideBusqueda =
        compra.folio.toLowerCase().includes(texto) ||
        compra.proveedor.toLowerCase().includes(texto);

      const coincideEstado =
        filtroEstado === 'Todos' || compra.estado === filtroEstado;

      const coincideInicio =
        !fechaInicio || compra.fecha >= fechaInicio;

      const coincideFin =
        !fechaFin || compra.fecha <= fechaFin;

      return coincideBusqueda && coincideEstado && coincideInicio && coincideFin;
    });
  }, [compras, busqueda, filtroEstado, fechaInicio, fechaFin]);

  const estadisticas = useMemo(() => ({
    total: compras.length,
    pendientes: compras.filter(c => c.estado === 'Pendiente').length,
    recibidas: compras.filter(c => c.estado === 'Recibida').length,
    monto: compras
      .filter(c => c.estado !== 'Cancelada')
      .reduce((total, compra) => total + calcularTotal(compra), 0),
  }), [compras]);

  const agregarPartida = () => {
    setPartidas(prev => [
      ...prev,
      { ingrediente: '', cantidad: 1, unidad: 'kg', precio: 0 },
    ]);
  };

  const actualizarPartida = (
    index: number,
    campo: keyof Partida,
    valor: string | number
  ) => {
    setPartidas(prev =>
      prev.map((partida, i) => {
        if (i !== index) return partida;

        if (campo === 'ingrediente') {
          const articulo = catalogoIngredientes.find(a => String(a.nombre) === valor);
          return {
            ...partida,
            ingrediente: String(valor),
            ingredienteId: articulo ? Number(articulo.id) : undefined,
            unidad: String(articulo?.unidadBase ?? partida.unidad),
          };
        }

        return { ...partida, [campo]: valor };
      })
    );
  };

  const eliminarPartida = (index: number) => {
    setPartidas(prev => prev.filter((_, i) => i !== index));
  };

  const limpiarFormulario = () => {
    setProveedor('');
    setFechaCompra(hoyLocal());
    setErrorForm('');
    setObservaciones('');
    setPartidas([{ ingrediente: '', cantidad: 1, unidad: 'kg', precio: 0 }]);
  };

  const registrarCompra = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorForm('');

    const partidasValidas = partidas.filter(
      p => p.ingredienteId && p.cantidad > 0 && p.precio >= 0
    );

    if (!proveedor || partidasValidas.length === 0) {
      setErrorForm('Selecciona un proveedor y al menos un ingrediente.');
      return;
    }
    const ids = partidasValidas.map(p => p.ingredienteId);
    if (new Set(ids).size !== ids.length) {
      setErrorForm('No repitas un ingrediente; ajusta la cantidad en una sola fila.');
      return;
    }

    setGuardando(true);
    try {
      await registrarCompraApi({
        proveedorId: Number(proveedor),
        fecha: fechaCompra,
        usuarioId: requireSessionUserId(),
        notaFolio: observaciones.trim() ? observaciones.trim().slice(0, 60) : null,
        partidas: partidasValidas.map(p => ({
          ingredienteId: p.ingredienteId,
          cantidad: p.cantidad,
          unidad: p.unidad,
          costoUnitario: p.precio,
        })),
      });
      limpiarFormulario();
      setModalNueva(false);
      await cargarCompras();
    } catch (error) {
      setErrorForm(error instanceof Error ? error.message : 'No se pudo registrar la compra.');
    } finally {
      setGuardando(false);
    }
  };

  const claseEstado = (estado: EstadoCompra) => {
    switch (estado) {
      case 'Recibida': return 'compra-estado-recibida';
      case 'Pendiente': return 'compra-estado-pendiente';
      case 'Parcial': return 'compra-estado-parcial';
      case 'Cancelada': return 'compra-estado-cancelada';
    }
  };

  return (
    <div className="compras-page">

      {/* ENCABEZADO */}
      <header className="compras-header">
        <div>
          <div className="compras-breadcrumb">
            Inventario y compras <span>/</span> Compras
          </div>

          <h1>Gestión de compras</h1>

          <p>
            Administra los pedidos de ingredientes y supervisa
            su recepción y seguimiento.
          </p>

          <div className="compras-title-line" />
        </div>

        <div className="compras-header-actions">
          <div className="compras-header-icon">
            <ShoppingCart size={27} />
          </div>

          <button
            type="button"
            className="compras-new-btn"
            onClick={() => setModalNueva(true)}
          >
            <Plus size={17} />
            Nueva compra
          </button>
        </div>
      </header>

      {/* ESTADÍSTICAS */}
      <section className="compras-stats">

        <article className="compras-stat-card">
          <div className="compras-stat-icon total">
            <ClipboardList size={21} />
          </div>
          <div>
            <span>Total de compras</span>
            <strong>{estadisticas.total}</strong>
            <small>Pedidos registrados</small>
          </div>
        </article>

        <article className="compras-stat-card">
          <div className="compras-stat-icon pendiente">
            <Clock size={21} />
          </div>
          <div>
            <span>Pendientes</span>
            <strong>{estadisticas.pendientes}</strong>
            <small>Por recibir</small>
          </div>
        </article>

        <article className="compras-stat-card">
          <div className="compras-stat-icon recibida">
            <CircleCheck size={21} />
          </div>
          <div>
            <span>Recibidas</span>
            <strong>{estadisticas.recibidas}</strong>
            <small>Pedidos completados</small>
          </div>
        </article>

        <article className="compras-stat-card">
          <div className="compras-stat-icon monto">
            <DollarSign size={21} />
          </div>
          <div>
            <span>Monto registrado</span>
            <strong className="compras-stat-money">
              {moneda(estadisticas.monto)}
            </strong>
            <small>Sin compras canceladas</small>
          </div>
        </article>

      </section>

      {/* AVISO */}
      <div className="compras-info-banner">
        <div className="compras-info-icon">
          <Package size={19} />
        </div>
        <div>
          <strong>Seguimiento de pedidos</strong>
          <p>
            Consulta los pedidos registrados y verifica el estado
            de recepción de cada compra.
          </p>
        </div>
      </div>

      {/* TABLA */}
      <section className="compras-table-section">

        <div className="compras-section-heading">
          <div>
            <h2>Historial de compras</h2>
            <p>Consulta y administra los pedidos de ingredientes.</p>
          </div>

          <span className="compras-count">
            {comprasFiltradas.length} registros
          </span>
        </div>

        {/* FILTROS */}
        <div className="compras-filters">

          <div className="compras-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Buscar folio o proveedor..."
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

          <div className="compras-select-wrapper">
            <Filter size={16} />
            <select
              value={filtroEstado}
              onChange={e => setFiltroEstado(e.target.value)}
            >
              <option value="Todos">Todos los estados</option>
              <option value="Pendiente">Pendiente</option>
              <option value="Recibida">Recibida</option>
              <option value="Parcial">Parcial</option>
              <option value="Cancelada">Cancelada</option>
            </select>
            <ChevronDown size={15} />
          </div>

          <div className="compras-date-filter">
            <CalendarDays size={16} />
            <input
              type="date"
              aria-label="Fecha inicial"
              value={fechaInicio}
              onChange={e => setFechaInicio(e.target.value)}
            />
          </div>

          <div className="compras-date-filter">
            <CalendarDays size={16} />
            <input
              type="date"
              aria-label="Fecha final"
              value={fechaFin}
              onChange={e => setFechaFin(e.target.value)}
            />
          </div>

          <button
            type="button"
            className="compras-clear-btn"
            onClick={() => {
              setBusqueda('');
              setFiltroEstado('Todos');
              setFechaInicio('');
              setFechaFin('');
            }}
          >
            Limpiar
          </button>

        </div>

        {/* TABLA */}
        <div className="compras-table-container">
          <table className="compras-table">
            <thead>
              <tr>
                <th>FOLIO</th>
                <th>PROVEEDOR</th>
                <th>FECHA</th>
                <th>ARTÍCULOS</th>
                <th>IMPORTE</th>
                <th>ESTADO</th>
                <th>DETALLES</th>
              </tr>
            </thead>

            <tbody>
              {comprasFiltradas.map(compra => (
                <tr key={compra.id}>
                  <td>
                    <span className="compra-folio">{compra.folio}</span>
                  </td>

                  <td>
                    <div className="compra-provider-cell">
                      <div className="compra-provider-icon">
                        <ShoppingCart size={16} />
                      </div>
                      <strong>{compra.proveedor}</strong>
                    </div>
                  </td>

                  <td>
                    <span className="compra-date">
                      {formatearFecha(compra.fecha)}
                    </span>
                  </td>

                  <td>
                    <span className="compra-items">
                      {compra.totalPartidas} artículos
                    </span>
                  </td>

                  <td>
                    <strong className="compra-total">
                      {moneda(calcularTotal(compra))}
                    </strong>
                  </td>

                  <td>
                    <span className={`compra-status ${claseEstado(compra.estado)}`}>
                      {compra.estado}
                    </span>
                  </td>

                  <td>
                    <button
                      type="button"
                      className="compra-detail-btn"
                      title="Ver compra"
                      onClick={() => void verDetalle(compra)}
                    >
                      <Eye size={17} />
                    </button>
                  </td>
                </tr>
              ))}

              {comprasFiltradas.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="compras-empty">
                      <ShoppingCart size={35} />
                      <strong>
                        {cargando ? 'Cargando compras…' : errorCarga ? 'No se pudo consultar IV-03' : 'No se encontraron compras'}
                      </strong>
                      <span>{errorCarga || 'Prueba modificando los filtros.'}</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="compras-table-footer">
          <span>
            Mostrando {comprasFiltradas.length} de {compras.length} compras
          </span>
          <span>
            {cargando ? 'Cargando…' : errorCarga ? `Error: ${errorCarga}` : 'Datos en tiempo real · IV-03 (últimas 100)'}
          </span>
        </div>

      </section>

      {/* MODAL NUEVA COMPRA */}
      {modalNueva && (
        <div
          className="compras-modal-overlay"
          onClick={() => {
            setModalNueva(false);
            limpiarFormulario();
          }}
        >
          <div
            className="compras-modal compras-modal-new"
            onClick={e => e.stopPropagation()}
          >
            <div className="compras-modal-header">
              <div>
                <span>REGISTRO DE PEDIDO</span>
                <h2>Nueva compra</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalNueva(false);
                  limpiarFormulario();
                }}
                aria-label="Cerrar"
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={registrarCompra}>
              {errorForm && (
                <p className="compras-form-error" role="alert" style={{ color: '#a45337', margin: '0 0 12px' }}>
                  {errorForm}
                </p>
              )}

              <div className="compras-form-grid">
                <label className="compras-form-field">
                  <span>Proveedor <b>*</b></span>
                  <select
                    value={proveedor}
                    onChange={e => setProveedor(e.target.value)}
                    required
                  >
                    <option value="">Seleccionar proveedor</option>
                    {proveedoresApi.map(pr => (
                      <option key={pr.id} value={String(pr.id)}>{pr.nombre}</option>
                    ))}
                  </select>
                </label>

                <label className="compras-form-field">
                  <span>Fecha de compra <b>*</b></span>
                  <input
                    type="date"
                    value={fechaCompra}
                    onChange={e => setFechaCompra(e.target.value)}
                    required
                  />
                </label>
              </div>

              <div className="compras-partidas-heading">
                <div>
                  <h3>Artículos de la compra</h3>
                  <p>Agrega los ingredientes y sus cantidades.</p>
                </div>

                <button
                  type="button"
                  className="compras-add-item-btn"
                  onClick={agregarPartida}
                >
                  <Plus size={15} />
                  Agregar
                </button>
              </div>

              <div className="compras-partidas-list">
                {partidas.map((partida, index) => (
                  <div className="compras-partida-row" key={index}>

                    <label>
                      <span>Ingrediente</span>
                      <select
                        value={partida.ingrediente}
                        onChange={e =>
                          actualizarPartida(index, 'ingrediente', e.target.value)
                        }
                        required
                      >
                        <option value="">Seleccionar</option>
                        {catalogoIngredientes.map(a => (
                          <option key={a.id} value={String(a.nombre)}>
                            {a.nombre}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      <span>Cantidad</span>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={partida.cantidad}
                        onChange={e =>
                          actualizarPartida(index, 'cantidad', Number(e.target.value))
                        }
                        required
                      />
                    </label>

                    <label>
                      <span>Unidad</span>
                      <input value={partida.unidad} readOnly />
                    </label>

                    <label>
                      <span>Precio unitario</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={partida.precio}
                        onChange={e =>
                          actualizarPartida(index, 'precio', Number(e.target.value))
                        }
                        required
                      />
                    </label>

                    <button
                      type="button"
                      className="compras-remove-item"
                      onClick={() => eliminarPartida(index)}
                      disabled={partidas.length === 1}
                      title="Eliminar artículo"
                    >
                      <Trash2 size={16} />
                    </button>

                  </div>
                ))}
              </div>

              <label className="compras-form-field compras-observations">
                <span>Folio de nota del proveedor (opcional)</span>
                <textarea
                  rows={2}
                  maxLength={60}
                  placeholder="Ej. NOTA-1234"
                  value={observaciones}
                  onChange={e => setObservaciones(e.target.value)}
                />
              </label>

              <div className="compras-form-total">
                <span>Total estimado</span>
                <strong>
                  {moneda(
                    partidas.reduce(
                      (total, p) => total + p.cantidad * p.precio,
                      0
                    )
                  )}
                </strong>
              </div>

              <div className="compras-modal-actions">
                <button
                  type="button"
                  className="compras-cancel-btn"
                  onClick={() => {
                    setModalNueva(false);
                    limpiarFormulario();
                  }}
                >
                  Cancelar
                </button>

                <button type="submit" className="compras-save-btn" disabled={guardando}>
                  <Plus size={16} />
                  {guardando ? 'Guardando…' : 'Registrar compra'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* MODAL DETALLE */}
      {compraSeleccionada && (
        <div
          className="compras-modal-overlay"
          onClick={() => setCompraSeleccionada(null)}
        >
          <div
            className="compras-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="compras-modal-header">
              <div>
                <span>INFORMACIÓN DEL PEDIDO</span>
                <h2>Detalle de compra</h2>
              </div>
              <button
                type="button"
                onClick={() => setCompraSeleccionada(null)}
                aria-label="Cerrar"
              >
                <X size={21} />
              </button>
            </div>

            <div className="compras-detail-summary">
              <div className="compras-detail-icon">
                <ShoppingCart size={22} />
              </div>
              <div>
                <strong>{compraSeleccionada.folio}</strong>
                <span>{compraSeleccionada.proveedor}</span>
              </div>
              <span className={`compra-status ${claseEstado(compraSeleccionada.estado)}`}>
                {compraSeleccionada.estado}
              </span>
            </div>

            <div className="compras-detail-grid">
              <div>
                <span>Fecha de compra</span>
                <strong>{formatearFecha(compraSeleccionada.fecha)}</strong>
              </div>
              <div>
                <span>Número de artículos</span>
                <strong>{compraSeleccionada.totalPartidas}</strong>
              </div>
            </div>

            <h3 className="compras-detail-subtitle">Artículos solicitados</h3>

            <div className="compras-detail-items">
              {compraSeleccionada.partidas.map((partida, index) => (
                <div className="compras-detail-item" key={index}>
                  <div>
                    <strong>{partida.ingrediente}</strong>
                    <span>
                      {partida.cantidad} {partida.unidad} × {moneda(partida.precio)}
                    </span>
                    {compraSeleccionada.estado === 'Pendiente' && partida.controlaCaducidad && (
                      <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 6, fontSize: 11 }}>
                        Caducidad
                        <input
                          type="date"
                          value={caducidades[partida.partidaId ?? 0] ?? ''}
                          onChange={e =>
                            setCaducidades(prev => ({ ...prev, [partida.partidaId ?? 0]: e.target.value }))
                          }
                        />
                      </label>
                    )}
                  </div>
                  <strong>{moneda(partida.cantidad * partida.precio)}</strong>
                </div>
              ))}
            </div>

            <div className="compras-detail-total">
              <span>Total de compra</span>
              <strong>{moneda(calcularTotal(compraSeleccionada))}</strong>
            </div>

            <div className="compras-detail-observations">
              <div>
                <FileText size={16} />
                <strong>Observaciones</strong>
              </div>
              <p>{compraSeleccionada.observaciones || 'Sin observaciones.'}</p>
            </div>

            <div className="compras-modal-actions">
              <button
                type="button"
                className="compras-cancel-btn"
                onClick={() => setCompraSeleccionada(null)}
              >
                Cerrar
              </button>
              {compraSeleccionada.estado === 'Pendiente' && compraSeleccionada.partidas.length > 0 && (
                <button
                  type="button"
                  className="compras-save-btn"
                  onClick={() => void recibirCompra()}
                  disabled={recibiendo}
                >
                  <CircleCheck size={16} />
                  {recibiendo ? 'Registrando…' : 'Recibir completa'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default Compras;
