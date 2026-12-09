import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  UtensilsCrossed,
  Pencil,
  MoreHorizontal,
  X,
  Power,
  Tag,
  DollarSign,
  Filter,
  RotateCcw,
  ChefHat,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Ban,
  PackageX
} from 'lucide-react';
import './platillos.css';
import {
  API_PM01,
  TIPOS_PLATILLO,
  cambiarDisponibilidad,
  crearPlatillo,
  desactivarPlatillo,
  editarPlatillo,
  esVerdadero,
  listarPlatillos,
  reactivarPlatillo,
  type GuardarPlatilloPayload,
  type PlatilloApi,
  type TipoPlatillo
} from '../../../services/platillos.service';

// FE-01 · Administración de platillos conectada a PM-01 (catálogo real en MySQL).
// Los platillos nunca se borran (RN-05): se desactivan y pueden reactivarse.

type EstadoPlatillo = 'Disponible' | 'Agotado' | 'Desactivado';
type FiltroEstado = 'Todos' | EstadoPlatillo;

type Platillo = {
  id: number;
  nombre: string;
  descripcion: string;
  tipo: TipoPlatillo;
  precio: number;
  ingredienteId: number | null;
  activo: boolean;
  disponible: boolean;
  estado: EstadoPlatillo;
};

type FormularioPlatillo = {
  nombre: string;
  descripcion: string;
  tipo: TipoPlatillo;
  precio: string;
  ingredienteId: string;
  disponible: 'true' | 'false';
};

const etiquetasTipo: Record<TipoPlatillo, string> = {
  GUISO: 'Guiso',
  INDIVIDUAL: 'Individual',
  BEBIDA: 'Bebida',
  COMBO: 'Combo'
};

const formularioVacio: FormularioPlatillo = {
  nombre: '',
  descripcion: '',
  tipo: 'GUISO',
  precio: '',
  ingredienteId: '',
  disponible: 'true'
};

const formatoPrecio = (precio: number) =>
  precio.toLocaleString('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2
  });

function desdeApi(platillo: PlatilloApi): Platillo {
  const activo = esVerdadero(platillo.activo);
  const disponible = esVerdadero(platillo.disponible);
  return {
    id: Number(platillo.id),
    nombre: platillo.nombre,
    descripcion: platillo.descripcion ?? '',
    tipo: platillo.tipo,
    precio: Number(platillo.precio),
    ingredienteId: platillo.ingrediente_id == null ? null : Number(platillo.ingrediente_id),
    activo,
    disponible,
    estado: !activo ? 'Desactivado' : disponible ? 'Disponible' : 'Agotado'
  };
}

function mensajeError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Ocurrió un error inesperado al comunicarse con PM-01.';
}

export default function Platillos() {
  const [platillos, setPlatillos] = useState<Platillo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  const [aviso, setAviso] = useState('');
  const [procesando, setProcesando] = useState<number | null>(null);

  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<'Todos' | TipoPlatillo>('Todos');
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('Todos');

  const [modalAbierto, setModalAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [platilloEditar, setPlatilloEditar] = useState<number | null>(null);
  const [platilloDesactivar, setPlatilloDesactivar] = useState<Platillo | null>(null);
  const [menuAbierto, setMenuAbierto] = useState<number | null>(null);
  const [formulario, setFormulario] = useState<FormularioPlatillo>(formularioVacio);
  const [error, setError] = useState('');

  const cargarPlatillos = useCallback(async () => {
    setCargando(true);
    setErrorCarga('');
    try {
      // La API devuelve solo activos por defecto; los desactivados se piden aparte.
      const [activos, inactivos] = await Promise.all([
        listarPlatillos(),
        listarPlatillos({ activo: false })
      ]);
      setPlatillos([...activos, ...inactivos].map(desdeApi));
    } catch (err) {
      setErrorCarga(
        `${mensajeError(err)} Verifica que PM-01 esté encendido en ${API_PM01}.`
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarPlatillos();
  }, [cargarPlatillos]);

  const filtrados = useMemo(() => {
    const texto = busqueda.toLowerCase().trim();

    return platillos
      .filter(platillo => {
        const coincideBusqueda =
          platillo.nombre.toLowerCase().includes(texto) ||
          platillo.descripcion.toLowerCase().includes(texto);
        const coincideTipo = filtroTipo === 'Todos' || platillo.tipo === filtroTipo;
        const coincideEstado =
          filtroEstado === 'Todos'
            ? platillo.activo
            : platillo.estado === filtroEstado;
        return coincideBusqueda && coincideTipo && coincideEstado;
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [platillos, busqueda, filtroTipo, filtroEstado]);

  const activos = platillos.filter(platillo => platillo.activo);
  const disponibles = activos.filter(platillo => platillo.disponible).length;
  const agotados = activos.length - disponibles;
  const desactivados = platillos.length - activos.length;

  function reemplazarEnLista(actualizado: PlatilloApi) {
    const nuevo = desdeApi(actualizado);
    setPlatillos(actuales => {
      const existe = actuales.some(platillo => platillo.id === nuevo.id);
      return existe
        ? actuales.map(platillo => (platillo.id === nuevo.id ? nuevo : platillo))
        : [nuevo, ...actuales];
    });
  }

  function actualizarCampo(campo: keyof FormularioPlatillo, valor: string) {
    setFormulario(actual => ({ ...actual, [campo]: valor }));
  }

  function abrirNuevo() {
    setPlatilloEditar(null);
    setFormulario(formularioVacio);
    setError('');
    setModalAbierto(true);
    setMenuAbierto(null);
  }

  function abrirEdicion(platillo: Platillo) {
    if (!platillo.activo) return;
    setPlatilloEditar(platillo.id);
    setFormulario({
      nombre: platillo.nombre,
      descripcion: platillo.descripcion,
      tipo: platillo.tipo,
      precio: String(platillo.precio),
      ingredienteId: platillo.ingredienteId == null ? '' : String(platillo.ingredienteId),
      disponible: platillo.disponible ? 'true' : 'false'
    });
    setError('');
    setModalAbierto(true);
    setMenuAbierto(null);
  }

  function cerrarModal() {
    if (guardando) return;
    setModalAbierto(false);
    setPlatilloEditar(null);
    setFormulario(formularioVacio);
    setError('');
  }

  async function guardarPlatillo(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nombre = formulario.nombre.trim();
    const precio = Number(formulario.precio);
    const descripcion = formulario.descripcion.trim();
    const ingrediente = formulario.ingredienteId.trim();

    if (!nombre) {
      setError('El nombre del platillo es obligatorio.');
      return;
    }
    if (nombre.length > 120) {
      setError('El nombre no puede exceder 120 caracteres.');
      return;
    }
    if (!Number.isFinite(precio) || precio <= 0) {
      setError('Ingresa un precio válido mayor a cero.');
      return;
    }
    if (Math.abs(precio * 100 - Math.round(precio * 100)) > 1e-6) {
      setError('El precio admite como máximo dos decimales.');
      return;
    }
    if (descripcion.length > 300) {
      setError('La descripción no puede exceder 300 caracteres.');
      return;
    }
    if (ingrediente && formulario.tipo !== 'BEBIDA') {
      setError('Solo las bebidas de reventa pueden ligarse a un ingrediente.');
      return;
    }
    if (ingrediente && (!/^\d+$/.test(ingrediente) || Number(ingrediente) <= 0)) {
      setError('El ID de ingrediente debe ser un número entero positivo.');
      return;
    }

    const payload: GuardarPlatilloPayload = {
      nombre,
      tipo: formulario.tipo,
      precio: Math.round(precio * 100) / 100,
      descripcion: descripcion || null,
      ingrediente_id: formulario.tipo === 'BEBIDA' && ingrediente ? Number(ingrediente) : null,
      disponible: formulario.disponible === 'true'
    };

    setGuardando(true);
    setError('');
    try {
      const guardado =
        platilloEditar !== null
          ? await editarPlatillo(platilloEditar, payload)
          : await crearPlatillo(payload);
      reemplazarEnLista(guardado);
      setAviso(
        platilloEditar !== null
          ? `Se actualizó "${guardado.nombre}".`
          : `Se registró "${guardado.nombre}" en el catálogo.`
      );
      setGuardando(false);
      setModalAbierto(false);
      setPlatilloEditar(null);
      setFormulario(formularioVacio);
    } catch (err) {
      setError(mensajeError(err));
      setGuardando(false);
    }
  }

  async function ejecutarAccion(id: number, accion: () => Promise<PlatilloApi>, texto: string) {
    setMenuAbierto(null);
    setProcesando(id);
    setErrorCarga('');
    try {
      const actualizado = await accion();
      reemplazarEnLista(actualizado);
      setAviso(texto.replace('%s', actualizado.nombre));
    } catch (err) {
      setErrorCarga(mensajeError(err));
    } finally {
      setProcesando(null);
    }
  }

  function alternarDisponibilidad(platillo: Platillo) {
    void ejecutarAccion(
      platillo.id,
      () => cambiarDisponibilidad(platillo.id, !platillo.disponible),
      platillo.disponible ? '"%s" quedó marcado como agotado.' : '"%s" vuelve a estar disponible.'
    );
  }

  function confirmarDesactivacion() {
    if (!platilloDesactivar) return;
    const { id } = platilloDesactivar;
    setPlatilloDesactivar(null);
    void ejecutarAccion(id, () => desactivarPlatillo(id), '"%s" se desactivó. Su histórico se conserva.');
  }

  function reactivar(platillo: Platillo) {
    void ejecutarAccion(platillo.id, () => reactivarPlatillo(platillo.id, true), '"%s" se reactivó.');
  }

  function limpiarFiltros() {
    setBusqueda('');
    setFiltroTipo('Todos');
    setFiltroEstado('Todos');
  }

  const hayFiltros = busqueda || filtroTipo !== 'Todos' || filtroEstado !== 'Todos';

  return (
    <section className="plt-page">
      <div className="plt-heading">
        <div>
          <span className="plt-eyebrow">ADMINISTRACIÓN / PLATILLOS</span>
          <h2>Catálogo de platillos</h2>
          <p>Administra los platillos, sus precios y su disponibilidad en el menú.</p>
        </div>

        <div className="plt-heading-actions">
          <button
            className="plt-reset-btn"
            onClick={() => void cargarPlatillos()}
            title="Recargar catálogo"
            aria-label="Recargar catálogo"
            disabled={cargando}
          >
            <RefreshCw size={16} />
          </button>
          <button className="plt-primary-btn" onClick={abrirNuevo}>
            <Plus size={18} />
            Nuevo platillo
          </button>
        </div>
      </div>

      {errorCarga && (
        <div className="plt-form-error plt-banner" role="alert">
          <span>{errorCarga}</span>
          <button onClick={() => setErrorCarga('')} aria-label="Cerrar aviso">
            <X size={15} />
          </button>
        </div>
      )}

      {aviso && (
        <div className="plt-banner plt-banner-ok" role="status">
          <span>{aviso}</span>
          <button onClick={() => setAviso('')} aria-label="Cerrar aviso">
            <X size={15} />
          </button>
        </div>
      )}

      <div className="plt-stats">
        <article className="plt-stat-card">
          <div className="plt-stat-icon plt-icon-total">
            <UtensilsCrossed size={21} />
          </div>
          <div>
            <span>Platillos activos</span>
            <strong>{activos.length}</strong>
            <small>En el catálogo</small>
          </div>
        </article>

        <article className="plt-stat-card">
          <div className="plt-stat-icon plt-icon-available">
            <CheckCircle2 size={21} />
          </div>
          <div>
            <span>Disponibles</span>
            <strong>{disponibles}</strong>
            <small>Se pueden vender hoy</small>
          </div>
        </article>

        <article className="plt-stat-card">
          <div className="plt-stat-icon plt-icon-unavailable">
            <AlertCircle size={21} />
          </div>
          <div>
            <span>Agotados</span>
            <strong>{agotados}</strong>
            <small>Activos sin disponibilidad</small>
          </div>
        </article>

        <article className="plt-stat-card">
          <div className="plt-stat-icon plt-icon-categories">
            <Ban size={21} />
          </div>
          <div>
            <span>Desactivados</span>
            <strong>{desactivados}</strong>
            <small>Se conservan en el histórico</small>
          </div>
        </article>
      </div>

      <div className="plt-catalog-card">
        <div className="plt-catalog-header">
          <div>
            <h3>Platillos del catálogo</h3>
            <p>Consulta y administra los productos registrados en PM-01.</p>
          </div>
          <span className="plt-results">{filtrados.length} resultados</span>
        </div>

        <div className="plt-toolbar">
          <div className="plt-search">
            <Search size={18} />
            <input
              type="search"
              placeholder="Buscar platillo..."
              value={busqueda}
              onChange={event => setBusqueda(event.target.value)}
            />
            {busqueda && (
              <button aria-label="Limpiar búsqueda" onClick={() => setBusqueda('')}>
                <X size={15} />
              </button>
            )}
          </div>

          <div className="plt-filters">
            <label className="plt-select-wrap">
              <Tag size={15} />
              <select
                value={filtroTipo}
                onChange={event => setFiltroTipo(event.target.value as 'Todos' | TipoPlatillo)}
                aria-label="Filtrar por tipo"
              >
                <option value="Todos">Todos los tipos</option>
                {TIPOS_PLATILLO.map(tipo => (
                  <option key={tipo} value={tipo}>
                    {etiquetasTipo[tipo]}
                  </option>
                ))}
              </select>
              <Filter size={14} />
            </label>

            <label className="plt-select-wrap">
              <CheckCircle2 size={15} />
              <select
                value={filtroEstado}
                onChange={event => setFiltroEstado(event.target.value as FiltroEstado)}
                aria-label="Filtrar por estado"
              >
                <option value="Todos">Activos (todos)</option>
                <option value="Disponible">Disponibles</option>
                <option value="Agotado">Agotados</option>
                <option value="Desactivado">Desactivados</option>
              </select>
              <Filter size={14} />
            </label>

            {hayFiltros && (
              <button className="plt-reset-btn" onClick={limpiarFiltros} title="Limpiar filtros">
                <RotateCcw size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="plt-grid">
          {cargando && (
            <div className="plt-empty">
              <RefreshCw size={34} />
              <strong>Cargando catálogo…</strong>
              <span>Consultando PM-01.</span>
            </div>
          )}

          {!cargando &&
            filtrados.map(platillo => (
              <article
                className={`plt-card ${platillo.activo ? '' : 'is-inactive'}`}
                key={platillo.id}
                aria-busy={procesando === platillo.id}
              >
                <div className="plt-image-wrap">
                  <div className="plt-image-placeholder">
                    {platillo.activo ? <UtensilsCrossed size={34} /> : <PackageX size={34} />}
                    <span>#{platillo.id}</span>
                  </div>

                  <span className="plt-category-tag">{etiquetasTipo[platillo.tipo]}</span>

                  <div className="plt-card-menu">
                    <button
                      className="plt-more-btn"
                      aria-label={`Acciones de ${platillo.nombre}`}
                      aria-expanded={menuAbierto === platillo.id}
                      disabled={procesando === platillo.id}
                      onClick={() => setMenuAbierto(menuAbierto === platillo.id ? null : platillo.id)}
                    >
                      <MoreHorizontal size={20} />
                    </button>

                    {menuAbierto === platillo.id && (
                      <div className="plt-dropdown">
                        {platillo.activo ? (
                          <>
                            <button onClick={() => abrirEdicion(platillo)}>
                              <Pencil size={14} />
                              Editar platillo
                            </button>
                            <button onClick={() => alternarDisponibilidad(platillo)}>
                              <Power size={14} />
                              {platillo.disponible ? 'Marcar como agotado' : 'Marcar como disponible'}
                            </button>
                            <button
                              className="plt-delete-option"
                              onClick={() => {
                                setPlatilloDesactivar(platillo);
                                setMenuAbierto(null);
                              }}
                            >
                              <Ban size={14} />
                              Desactivar
                            </button>
                          </>
                        ) : (
                          <button onClick={() => reactivar(platillo)}>
                            <RotateCcw size={14} />
                            Reactivar
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="plt-card-body">
                  <div className="plt-card-title-row">
                    <h4>{platillo.nombre}</h4>
                    <strong>{formatoPrecio(platillo.precio)}</strong>
                  </div>

                  <p className="plt-description">
                    {platillo.descripcion || 'Sin descripción registrada.'}
                  </p>

                  <div className="plt-card-details">
                    <span>
                      <Tag size={14} />
                      {platillo.tipo === 'BEBIDA' && platillo.ingredienteId
                        ? `Ingrediente #${platillo.ingredienteId}`
                        : etiquetasTipo[platillo.tipo]}
                    </span>
                    <span
                      className={`plt-status ${
                        platillo.estado === 'Disponible' ? 'is-available' : 'is-unavailable'
                      }`}
                    >
                      <span />
                      {platillo.estado}
                    </span>
                  </div>
                </div>

                <div className="plt-card-footer">
                  {platillo.activo ? (
                    <button onClick={() => abrirEdicion(platillo)} disabled={procesando === platillo.id}>
                      <Pencil size={14} />
                      Editar información
                    </button>
                  ) : (
                    <button onClick={() => reactivar(platillo)} disabled={procesando === platillo.id}>
                      <RotateCcw size={14} />
                      Reactivar platillo
                    </button>
                  )}
                </div>
              </article>
            ))}

          {!cargando && filtrados.length === 0 && (
            <div className="plt-empty">
              <UtensilsCrossed size={38} />
              <strong>No se encontraron platillos</strong>
              <span>
                {platillos.length === 0 && !errorCarga
                  ? 'El catálogo está vacío. Registra el primer platillo.'
                  : 'Modifica los filtros o registra un nuevo platillo.'}
              </span>
              {hayFiltros && <button onClick={limpiarFiltros}>Limpiar filtros</button>}
            </div>
          )}
        </div>

        <div className="plt-catalog-footer">
          <span>
            Mostrando <strong>{filtrados.length}</strong> de <strong>{platillos.length}</strong> platillos
          </span>
          <span className="plt-demo-label">PM-01 · {API_PM01}</span>
        </div>
      </div>

      {modalAbierto && (
        <div className="plt-modal-overlay" onMouseDown={cerrarModal}>
          <section
            className="plt-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="plt-modal-title"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="plt-modal-header">
              <div className="plt-modal-icon">
                <ChefHat size={22} />
              </div>
              <div>
                <h3 id="plt-modal-title">
                  {platilloEditar !== null ? 'Editar platillo' : 'Nuevo platillo'}
                </h3>
                <p>Registra la información del platillo en el catálogo.</p>
              </div>
              <button className="plt-close-btn" onClick={cerrarModal} aria-label="Cerrar ventana">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={guardarPlatillo}>
              <div className="plt-modal-body">
                {error && <div className="plt-form-error">{error}</div>}

                <div className="plt-form-grid">
                  <label className="plt-field plt-field-full">
                    <span>Nombre del platillo <b>*</b></span>
                    <input
                      value={formulario.nombre}
                      onChange={event => actualizarCampo('nombre', event.target.value)}
                      placeholder="Ej. Enchiladas verdes"
                      maxLength={120}
                      autoFocus
                      required
                    />
                  </label>

                  <label className="plt-field plt-field-full">
                    <span>Descripción</span>
                    <textarea
                      value={formulario.descripcion}
                      onChange={event => actualizarCampo('descripcion', event.target.value)}
                      placeholder="Describe los ingredientes o características del platillo..."
                      maxLength={300}
                      rows={3}
                    />
                  </label>

                  <label className="plt-field">
                    <span>Tipo <b>*</b></span>
                    <select
                      value={formulario.tipo}
                      onChange={event => {
                        const tipo = event.target.value as TipoPlatillo;
                        setFormulario(actual => ({
                          ...actual,
                          tipo,
                          ingredienteId: tipo === 'BEBIDA' ? actual.ingredienteId : ''
                        }));
                      }}
                    >
                      {TIPOS_PLATILLO.map(tipo => (
                        <option key={tipo} value={tipo}>
                          {etiquetasTipo[tipo]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="plt-field">
                    <span>Precio (MXN) <b>*</b></span>
                    <div className="plt-input-icon">
                      <DollarSign size={16} />
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={formulario.precio}
                        onChange={event => actualizarCampo('precio', event.target.value)}
                        placeholder="0.00"
                        required
                      />
                    </div>
                  </label>

                  <label className="plt-field">
                    <span>Disponibilidad</span>
                    <select
                      value={formulario.disponible}
                      onChange={event => actualizarCampo('disponible', event.target.value)}
                    >
                      <option value="true">Disponible</option>
                      <option value="false">Agotado</option>
                    </select>
                  </label>

                  {formulario.tipo === 'BEBIDA' && (
                    <label className="plt-field">
                      <span>ID de ingrediente (bebida de reventa)</span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={formulario.ingredienteId}
                        onChange={event => actualizarCampo('ingredienteId', event.target.value)}
                        placeholder="Opcional"
                      />
                      <small>Solo para bebidas que se descuentan del inventario (IV-01).</small>
                    </label>
                  )}
                </div>

                <p className="plt-required-note">
                  <b>*</b> Campos obligatorios
                </p>
              </div>

              <div className="plt-modal-footer">
                <button type="button" className="plt-cancel-btn" onClick={cerrarModal} disabled={guardando}>
                  Cancelar
                </button>
                <button type="submit" className="plt-primary-btn" disabled={guardando}>
                  {guardando
                    ? 'Guardando…'
                    : platilloEditar !== null
                      ? 'Guardar cambios'
                      : 'Registrar platillo'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {platilloDesactivar !== null && (
        <div className="plt-modal-overlay" onMouseDown={() => setPlatilloDesactivar(null)}>
          <section
            className="plt-confirm-modal"
            role="alertdialog"
            aria-modal="true"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="plt-confirm-icon">
              <Ban size={24} />
            </div>
            <h3>¿Desactivar "{platilloDesactivar.nombre}"?</h3>
            <p>
              Dejará de ofrecerse en pedidos y menús nuevos. El registro y sus pedidos históricos se
              conservan, y podrás reactivarlo cuando quieras.
            </p>
            <div className="plt-confirm-actions">
              <button className="plt-cancel-btn" onClick={() => setPlatilloDesactivar(null)}>
                Cancelar
              </button>
              <button className="plt-delete-btn" onClick={confirmarDesactivacion}>
                Sí, desactivar
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
