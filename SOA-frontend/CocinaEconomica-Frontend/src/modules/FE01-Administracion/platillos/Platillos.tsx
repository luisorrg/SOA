
import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  UtensilsCrossed,
  Pencil,
  Trash2,
  MoreHorizontal,
  X,
  Power,
  ImagePlus,
  Tag,
  DollarSign,
  Clock3,
  Filter,
  RotateCcw,
  ChefHat,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import './platillos.css';

type EstadoPlatillo = 'Disponible' | 'No disponible';

type Platillo = {
  id: number;
  nombre: string;
  descripcion: string;
  categoria: string;
  precio: number;
  imagen: string;
  estado: EstadoPlatillo;
  tiempoPreparacion: number;
};

type FormularioPlatillo = {
  nombre: string;
  descripcion: string;
  categoria: string;
  precio: string;
  imagen: string;
  tiempoPreparacion: string;
  estado: EstadoPlatillo;
};

const categorias = [
  'Desayunos',
  'Comidas',
  'Cenas',
  'Bebidas',
  'Postres',
  'Guarniciones'
];

const platillosIniciales: Platillo[] = [
  {
    id: 1,
    nombre: 'Chilaquiles verdes',
    descripcion: 'Totopos bañados en salsa verde, crema, queso y cebolla.',
    categoria: 'Desayunos',
    precio: 85,
    imagen: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?auto=format&fit=crop&w=900&q=85',
    estado: 'Disponible',
    tiempoPreparacion: 20
  },
  {
    id: 2,
    nombre: 'Enchiladas rojas',
    descripcion: 'Tortillas rellenas de pollo con salsa roja y queso fresco.',
    categoria: 'Comidas',
    precio: 110,
    imagen: 'https://images.unsplash.com/photo-1534352956036-cd81e27dd615?auto=format&fit=crop&w=900&q=85',
    estado: 'Disponible',
    tiempoPreparacion: 25
  },
  {
    id: 3,
    nombre: 'Tacos dorados',
    descripcion: 'Tacos crujientes de pollo acompañados de lechuga y crema.',
    categoria: 'Comidas',
    precio: 95,
    imagen: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=900&q=85',
    estado: 'Disponible',
    tiempoPreparacion: 20
  },
  {
    id: 4,
    nombre: 'Agua de horchata',
    descripcion: 'Bebida fresca de arroz con canela.',
    categoria: 'Bebidas',
    precio: 28,
    imagen: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=900&q=85',
    estado: 'Disponible',
    tiempoPreparacion: 5
  },
  {
    id: 5,
    nombre: 'Flan napolitano',
    descripcion: 'Postre casero de textura suave con caramelo.',
    categoria: 'Postres',
    precio: 45,
    imagen: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?auto=format&fit=crop&w=900&q=85',
    estado: 'No disponible',
    tiempoPreparacion: 5
  },
  {
    id: 6,
    nombre: 'Molletes',
    descripcion: 'Pan tostado con frijoles, queso gratinado y pico de gallo.',
    categoria: 'Desayunos',
    precio: 70,
    imagen: 'https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=900&q=85',
    estado: 'Disponible',
    tiempoPreparacion: 15
  }
];

const formularioVacio: FormularioPlatillo = {
  nombre: '',
  descripcion: '',
  categoria: 'Comidas',
  precio: '',
  imagen: '',
  tiempoPreparacion: '20',
  estado: 'Disponible'
};

const formatoPrecio = (precio: number) =>
  precio.toLocaleString('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2
  });

export default function Platillos() {
  const [platillos, setPlatillos] = useState<Platillo[]>(platillosIniciales);
  const [busqueda, setBusqueda] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('Todas');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [modalAbierto, setModalAbierto] = useState(false);
  const [platilloEditar, setPlatilloEditar] = useState<number | null>(null);
  const [platilloEliminar, setPlatilloEliminar] = useState<number | null>(null);
  const [menuAbierto, setMenuAbierto] = useState<number | null>(null);
  const [formulario, setFormulario] =
    useState<FormularioPlatillo>(formularioVacio);
  const [error, setError] = useState('');

  const filtrados = useMemo(() => {
    const texto = busqueda.toLowerCase().trim();

    return platillos.filter(platillo => {
      const coincideBusqueda =
        platillo.nombre.toLowerCase().includes(texto) ||
        platillo.descripcion.toLowerCase().includes(texto);

      const coincideCategoria =
        filtroCategoria === 'Todas' ||
        platillo.categoria === filtroCategoria;

      const coincideEstado =
        filtroEstado === 'Todos' || platillo.estado === filtroEstado;

      return coincideBusqueda && coincideCategoria && coincideEstado;
    });
  }, [platillos, busqueda, filtroCategoria, filtroEstado]);

  const disponibles = platillos.filter(
    platillo => platillo.estado === 'Disponible'
  ).length;

  const noDisponibles = platillos.length - disponibles;

  const categoriasRegistradas = new Set(
    platillos.map(platillo => platillo.categoria)
  ).size;

  function actualizarCampo(
    campo: keyof FormularioPlatillo,
    valor: string
  ) {
    setFormulario(actual => ({
      ...actual,
      [campo]: valor
    }));
  }

  function abrirNuevo() {
    setPlatilloEditar(null);
    setFormulario(formularioVacio);
    setError('');
    setModalAbierto(true);
    setMenuAbierto(null);
  }

  function abrirEdicion(platillo: Platillo) {
    setPlatilloEditar(platillo.id);
    setFormulario({
      nombre: platillo.nombre,
      descripcion: platillo.descripcion,
      categoria: platillo.categoria,
      precio: String(platillo.precio),
      imagen: platillo.imagen,
      tiempoPreparacion: String(platillo.tiempoPreparacion),
      estado: platillo.estado
    });
    setError('');
    setModalAbierto(true);
    setMenuAbierto(null);
  }

  function cerrarModal() {
    setModalAbierto(false);
    setPlatilloEditar(null);
    setFormulario(formularioVacio);
    setError('');
  }

  function guardarPlatillo(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nombre = formulario.nombre.trim();
    const precio = Number(formulario.precio);
    const tiempo = Number(formulario.tiempoPreparacion);

    if (!nombre || !formulario.categoria) {
      setError('Completa los campos obligatorios.');
      return;
    }

    if (!Number.isFinite(precio) || precio <= 0) {
      setError('Ingresa un precio válido mayor a cero.');
      return;
    }

    if (!Number.isInteger(tiempo) || tiempo < 1) {
      setError('El tiempo de preparación debe ser de al menos un minuto.');
      return;
    }

    const duplicado = platillos.some(
      platillo =>
        platillo.nombre.toLowerCase() === nombre.toLowerCase() &&
        platillo.id !== platilloEditar
    );

    if (duplicado) {
      setError('Ya existe un platillo con ese nombre.');
      return;
    }

    const datos: Omit<Platillo, 'id'> = {
      nombre,
      descripcion: formulario.descripcion.trim(),
      categoria: formulario.categoria,
      precio,
      imagen: formulario.imagen.trim(),
      tiempoPreparacion: tiempo,
      estado: formulario.estado
    };

    if (platilloEditar !== null) {
      setPlatillos(actuales =>
        actuales.map(platillo =>
          platillo.id === platilloEditar
            ? { ...platillo, ...datos }
            : platillo
        )
      );
    } else {
      const nuevo: Platillo = {
        id: Math.max(0, ...platillos.map(platillo => platillo.id)) + 1,
        ...datos
      };

      setPlatillos(actuales => [nuevo, ...actuales]);
    }

    cerrarModal();
  }

  function cambiarEstado(id: number) {
    setPlatillos(actuales =>
      actuales.map(platillo =>
        platillo.id === id
          ? {
              ...platillo,
              estado:
                platillo.estado === 'Disponible'
                  ? 'No disponible'
                  : 'Disponible'
            }
          : platillo
      )
    );
    setMenuAbierto(null);
  }

  function eliminarPlatillo() {
    if (platilloEliminar === null) return;

    setPlatillos(actuales =>
      actuales.filter(platillo => platillo.id !== platilloEliminar)
    );

    setPlatilloEliminar(null);
  }

  function limpiarFiltros() {
    setBusqueda('');
    setFiltroCategoria('Todas');
    setFiltroEstado('Todos');
  }

  return (
    <section className="plt-page">
      <div className="plt-heading">
        <div>
          <span className="plt-eyebrow">ADMINISTRACIÓN / PLATILLOS</span>
          <h2>Catálogo de platillos</h2>
          <p>
            Administra los platillos, sus precios y su disponibilidad en el menú.
          </p>
        </div>

        <button className="plt-primary-btn" onClick={abrirNuevo}>
          <Plus size={18} />
          Nuevo platillo
        </button>
      </div>

      <div className="plt-stats">
        <article className="plt-stat-card">
          <div className="plt-stat-icon plt-icon-total">
            <UtensilsCrossed size={21} />
          </div>
          <div>
            <span>Total de platillos</span>
            <strong>{platillos.length}</strong>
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
            <small>Listos para ofrecer</small>
          </div>
        </article>

        <article className="plt-stat-card">
          <div className="plt-stat-icon plt-icon-unavailable">
            <AlertCircle size={21} />
          </div>
          <div>
            <span>No disponibles</span>
            <strong>{noDisponibles}</strong>
            <small>Fuera de disponibilidad</small>
          </div>
        </article>

        <article className="plt-stat-card">
          <div className="plt-stat-icon plt-icon-categories">
            <Tag size={21} />
          </div>
          <div>
            <span>Categorías</span>
            <strong>{categoriasRegistradas}</strong>
            <small>Con platillos registrados</small>
          </div>
        </article>
      </div>

      <div className="plt-catalog-card">
        <div className="plt-catalog-header">
          <div>
            <h3>Todos los platillos</h3>
            <p>Consulta y administra los productos del catálogo.</p>
          </div>
          <span className="plt-results">
            {filtrados.length} resultados
          </span>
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
              <button
                aria-label="Limpiar búsqueda"
                onClick={() => setBusqueda('')}
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="plt-filters">
            <label className="plt-select-wrap">
              <Tag size={15} />
              <select
                value={filtroCategoria}
                onChange={event => setFiltroCategoria(event.target.value)}
                aria-label="Filtrar por categoría"
              >
                <option value="Todas">Todas las categorías</option>
                {categorias.map(categoria => (
                  <option key={categoria} value={categoria}>
                    {categoria}
                  </option>
                ))}
              </select>
              <Filter size={14} />
            </label>

            <label className="plt-select-wrap">
              <CheckCircle2 size={15} />
              <select
                value={filtroEstado}
                onChange={event => setFiltroEstado(event.target.value)}
                aria-label="Filtrar por disponibilidad"
              >
                <option value="Todos">Todos los estados</option>
                <option value="Disponible">Disponibles</option>
                <option value="No disponible">No disponibles</option>
              </select>
              <Filter size={14} />
            </label>

            {(busqueda || filtroCategoria !== 'Todas' || filtroEstado !== 'Todos') && (
              <button
                className="plt-reset-btn"
                onClick={limpiarFiltros}
                title="Limpiar filtros"
              >
                <RotateCcw size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="plt-grid">
          {filtrados.map(platillo => (
            <article className="plt-card" key={platillo.id}>
              <div className="plt-image-wrap">
                {platillo.imagen ? (
                  <img
                    src={platillo.imagen}
                    alt={platillo.nombre}
                    onError={event => {
                      event.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="plt-image-placeholder">
                    <ImagePlus size={34} />
                    <span>Sin fotografía</span>
                  </div>
                )}

                <span className="plt-category-tag">
                  {platillo.categoria}
                </span>

                <div className="plt-card-menu">
                  <button
                    className="plt-more-btn"
                    aria-label={`Acciones de ${platillo.nombre}`}
                    aria-expanded={menuAbierto === platillo.id}
                    onClick={() =>
                      setMenuAbierto(
                        menuAbierto === platillo.id ? null : platillo.id
                      )
                    }
                  >
                    <MoreHorizontal size={20} />
                  </button>

                  {menuAbierto === platillo.id && (
                    <div className="plt-dropdown">
                      <button onClick={() => abrirEdicion(platillo)}>
                        <Pencil size={14} />
                        Editar platillo
                      </button>
                      <button onClick={() => cambiarEstado(platillo.id)}>
                        <Power size={14} />
                        {platillo.estado === 'Disponible'
                          ? 'Desactivar'
                          : 'Activar'}
                      </button>
                      <button
                        className="plt-delete-option"
                        onClick={() => {
                          setPlatilloEliminar(platillo.id);
                          setMenuAbierto(null);
                        }}
                      >
                        <Trash2 size={14} />
                        Eliminar
                      </button>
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
                    <Clock3 size={14} />
                    {platillo.tiempoPreparacion} min
                  </span>
                  <span
                    className={`plt-status ${
                      platillo.estado === 'Disponible'
                        ? 'is-available'
                        : 'is-unavailable'
                    }`}
                  >
                    <span />
                    {platillo.estado}
                  </span>
                </div>
              </div>

              <div className="plt-card-footer">
                <button onClick={() => abrirEdicion(platillo)}>
                  <Pencil size={14} />
                  Editar información
                </button>
              </div>
            </article>
          ))}

          {filtrados.length === 0 && (
            <div className="plt-empty">
              <UtensilsCrossed size={38} />
              <strong>No se encontraron platillos</strong>
              <span>Modifica los filtros o registra un nuevo platillo.</span>
              <button onClick={limpiarFiltros}>Limpiar filtros</button>
            </div>
          )}
        </div>

        <div className="plt-catalog-footer">
          <span>
            Mostrando <strong>{filtrados.length}</strong> de{' '}
            <strong>{platillos.length}</strong> platillos
          </span>
          <span className="plt-demo-label">Datos de demostración</span>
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
                <p>
                  Registra la información del platillo en el catálogo.
                </p>
              </div>
              <button
                className="plt-close-btn"
                onClick={cerrarModal}
                aria-label="Cerrar ventana"
              >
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
                      onChange={event =>
                        actualizarCampo('nombre', event.target.value)
                      }
                      placeholder="Ej. Enchiladas verdes"
                      autoFocus
                      required
                    />
                  </label>

                  <label className="plt-field plt-field-full">
                    <span>Descripción</span>
                    <textarea
                      value={formulario.descripcion}
                      onChange={event =>
                        actualizarCampo('descripcion', event.target.value)
                      }
                      placeholder="Describe los ingredientes o características del platillo..."
                      rows={3}
                    />
                  </label>

                  <label className="plt-field">
                    <span>Categoría <b>*</b></span>
                    <select
                      value={formulario.categoria}
                      onChange={event =>
                        actualizarCampo('categoria', event.target.value)
                      }
                    >
                      {categorias.map(categoria => (
                        <option key={categoria} value={categoria}>
                          {categoria}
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
                        onChange={event =>
                          actualizarCampo('precio', event.target.value)
                        }
                        placeholder="0.00"
                        required
                      />
                    </div>
                  </label>

                  <label className="plt-field">
                    <span>Tiempo de preparación (minutos)</span>
                    <div className="plt-input-icon">
                      <Clock3 size={16} />
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={formulario.tiempoPreparacion}
                        onChange={event =>
                          actualizarCampo('tiempoPreparacion', event.target.value)
                        }
                      />
                    </div>
                  </label>

                  <label className="plt-field">
                    <span>Disponibilidad</span>
                    <select
                      value={formulario.estado}
                      onChange={event =>
                        actualizarCampo(
                          'estado',
                          event.target.value as EstadoPlatillo
                        )
                      }
                    >
                      <option value="Disponible">Disponible</option>
                      <option value="No disponible">No disponible</option>
                    </select>
                  </label>

                  <label className="plt-field plt-field-full">
                    <span>URL de la fotografía</span>
                    <div className="plt-input-icon">
                      <ImagePlus size={16} />
                      <input
                        type="url"
                        value={formulario.imagen}
                        onChange={event =>
                          actualizarCampo('imagen', event.target.value)
                        }
                        placeholder="https://ejemplo.com/platillo.jpg"
                      />
                    </div>
                    <small>
                      Puedes agregar una URL de imagen. Más adelante podemos
                      implementar la carga de fotografías desde el equipo.
                    </small>
                  </label>
                </div>

                {formulario.imagen && (
                  <div className="plt-image-preview">
                    <span>Vista previa de la fotografía</span>
                    <img
                      src={formulario.imagen}
                      alt="Vista previa del platillo"
                      onError={event => {
                        event.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>
                )}

                <p className="plt-required-note">
                  <b>*</b> Campos obligatorios
                </p>
              </div>

              <div className="plt-modal-footer">
                <button
                  type="button"
                  className="plt-cancel-btn"
                  onClick={cerrarModal}
                >
                  Cancelar
                </button>
                <button type="submit" className="plt-primary-btn">
                  {platilloEditar !== null ? 'Guardar cambios' : 'Registrar platillo'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {platilloEliminar !== null && (
        <div
          className="plt-modal-overlay"
          onMouseDown={() => setPlatilloEliminar(null)}
        >
          <section
            className="plt-confirm-modal"
            role="alertdialog"
            aria-modal="true"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="plt-confirm-icon">
              <Trash2 size={24} />
            </div>
            <h3>¿Eliminar platillo?</h3>
            <p>
              El platillo se quitará del catálogo de demostración.
              Esta acción no se puede deshacer.
            </p>
            <div className="plt-confirm-actions">
              <button
                className="plt-cancel-btn"
                onClick={() => setPlatilloEliminar(null)}
              >
                Cancelar
              </button>
              <button
                className="plt-delete-btn"
                onClick={eliminarPlatillo}
              >
                Sí, eliminar
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
