
import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  UtensilsCrossed,
  Clock3,
  Pencil,
  Trash2,
  X,
  Check,
  Send,
  FileText,
  Eye,
  MoreHorizontal,
  ChefHat,
  Coffee,
  Sun,
  Moon,
  RotateCcw,
  AlertCircle
} from 'lucide-react';
import './menu.css';

type CategoriaMenu = 'Desayuno' | 'Comida' | 'Cena';
type EstadoMenu = 'Borrador' | 'Publicado';

type PlatilloCatalogo = {
  id: number;
  nombre: string;
  categoria: string;
  precio: number;
  imagen: string;
};

type PlatilloMenu = PlatilloCatalogo & {
  tipo: CategoriaMenu;
};

type MenuDiaData = {
  id: number;
  fecha: string;
  nombre: string;
  estado: EstadoMenu;
  platillos: PlatilloMenu[];
};

const catalogoDemo: PlatilloCatalogo[] = [
  {
    id: 1,
    nombre: 'Chilaquiles verdes',
    categoria: 'Desayunos',
    precio: 85,
    imagen: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?auto=format&fit=crop&w=500&q=80'
  },
  {
    id: 2,
    nombre: 'Enchiladas rojas',
    categoria: 'Comidas',
    precio: 110,
    imagen: 'https://images.unsplash.com/photo-1534352956036-cd81e27dd615?auto=format&fit=crop&w=500&q=80'
  },
  {
    id: 3,
    nombre: 'Tacos dorados',
    categoria: 'Comidas',
    precio: 95,
    imagen: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=500&q=80'
  },
  {
    id: 4,
    nombre: 'Agua de horchata',
    categoria: 'Bebidas',
    precio: 28,
    imagen: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=500&q=80'
  },
  {
    id: 5,
    nombre: 'Flan napolitano',
    categoria: 'Postres',
    precio: 45,
    imagen: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?auto=format&fit=crop&w=500&q=80'
  },
  {
    id: 6,
    nombre: 'Molletes',
    categoria: 'Desayunos',
    precio: 70,
    imagen: 'https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=500&q=80'
  },
  {
    id: 7,
    nombre: 'Agua de jamaica',
    categoria: 'Bebidas',
    precio: 25,
    imagen: ''
  },
  {
    id: 8,
    nombre: 'Arroz con leche',
    categoria: 'Postres',
    precio: 38,
    imagen: ''
  }
];

const tiposMenu: CategoriaMenu[] = ['Desayuno', 'Comida', 'Cena'];

const iconosTipo = {
  Desayuno: Coffee,
  Comida: Sun,
  Cena: Moon
};

const fechaLocal = (fecha: Date) => {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
};

const formatoPrecio = (precio: number) =>
  precio.toLocaleString('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2
  });

const formatoFecha = (fecha: string) =>
  new Date(`${fecha}T12:00:00`).toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

const menusIniciales: MenuDiaData[] = [
  {
    id: 1,
    fecha: fechaLocal(new Date()),
    nombre: 'Menú especial del día',
    estado: 'Publicado',
    platillos: [
      { ...catalogoDemo[0], tipo: 'Desayuno' },
      { ...catalogoDemo[1], tipo: 'Comida' },
      { ...catalogoDemo[3], tipo: 'Comida' },
      { ...catalogoDemo[4], tipo: 'Cena' }
    ]
  },
  {
    id: 2,
    fecha: fechaLocal(new Date(Date.now() + 86400000)),
    nombre: 'Menú de mañana',
    estado: 'Borrador',
    platillos: [
      { ...catalogoDemo[5], tipo: 'Desayuno' },
      { ...catalogoDemo[2], tipo: 'Comida' },
      { ...catalogoDemo[6], tipo: 'Comida' }
    ]
  }
];

export default function MenuDia() {
  const [menus, setMenus] = useState<MenuDiaData[]>(menusIniciales);
  const [fechaSeleccionada, setFechaSeleccionada] = useState(fechaLocal(new Date()));
  const [modalAbierto, setModalAbierto] = useState(false);
  const [menuEditar, setMenuEditar] = useState<number | null>(null);
  const [menuEliminar, setMenuEliminar] = useState<number | null>(null);
  const [menuAcciones, setMenuAcciones] = useState<number | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [tipoFiltro, setTipoFiltro] = useState<CategoriaMenu | 'Todos'>('Todos');
  const [nombreMenu, setNombreMenu] = useState('');
  const [platillosSeleccionados, setPlatillosSeleccionados] =
    useState<PlatilloMenu[]>([]);
  const [tipoAgregar, setTipoAgregar] = useState<CategoriaMenu>('Comida');
  const [error, setError] = useState('');

  const menusFiltrados = useMemo(
    () => menus.filter(menu => menu.fecha === fechaSeleccionada),
    [menus, fechaSeleccionada]
  );

  const menuActual = menusFiltrados[0];

  const platillosVisibles = useMemo(() => {
    const texto = busqueda.toLowerCase().trim();

    return catalogoDemo.filter(platillo => {
      const coincideNombre = platillo.nombre.toLowerCase().includes(texto);
      const coincideTipo =
        tipoFiltro === 'Todos' ||
        platillo.categoria === tipoFiltro ||
        (tipoFiltro === 'Comida' && ['Comidas', 'Bebidas', 'Postres'].includes(platillo.categoria));

      return coincideNombre && coincideTipo;
    });
  }, [busqueda, tipoFiltro]);

  const totalPlatillos = menus.reduce(
    (total, menu) => total + menu.platillos.length,
    0
  );

  const publicados = menus.filter(menu => menu.estado === 'Publicado').length;
  const borradores = menus.filter(menu => menu.estado === 'Borrador').length;

  const totalMenu = platillosSeleccionados.reduce(
    (total, platillo) => total + platillo.precio,
    0
  );

  function cambiarFecha(dias: number) {
    const fecha = new Date(`${fechaSeleccionada}T12:00:00`);
    fecha.setDate(fecha.getDate() + dias);
    setFechaSeleccionada(fechaLocal(fecha));
  }

  function abrirNuevoMenu() {
    setMenuEditar(null);
    setNombreMenu('Menú del día');
    setPlatillosSeleccionados([]);
    setError('');
    setModalAbierto(true);
  }

  function abrirEdicion(menu: MenuDiaData) {
    setMenuEditar(menu.id);
    setFechaSeleccionada(menu.fecha);
    setNombreMenu(menu.nombre);
    setPlatillosSeleccionados(menu.platillos.map(p => ({ ...p })));
    setError('');
    setModalAbierto(true);
    setMenuAcciones(null);
  }

  function cerrarModal() {
    setModalAbierto(false);
    setMenuEditar(null);
    setPlatillosSeleccionados([]);
    setError('');
  }

  function agregarPlatillo(platillo: PlatilloCatalogo) {
    const yaExiste = platillosSeleccionados.some(
      item => item.id === platillo.id && item.tipo === tipoAgregar
    );

    if (yaExiste) {
      setError('Este platillo ya está agregado en esa sección.');
      return;
    }

    setPlatillosSeleccionados(actuales => [
      ...actuales,
      { ...platillo, tipo: tipoAgregar }
    ]);
    setError('');
  }

  function quitarPlatillo(id: number, tipo: CategoriaMenu) {
    setPlatillosSeleccionados(actuales =>
      actuales.filter(item => !(item.id === id && item.tipo === tipo))
    );
  }

  function guardarMenu(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (platillosSeleccionados.length === 0) {
      setError('Agrega al menos un platillo al menú.');
      return;
    }

    const nombreLimpio = nombreMenu.trim();

    if (!nombreLimpio) {
      setError('Escribe un nombre para el menú.');
      return;
    }

    const existeEnFecha = menus.some(
      menu => menu.fecha === fechaSeleccionada && menu.id !== menuEditar
    );

    if (existeEnFecha) {
      setError('Ya existe un menú para esta fecha. Edita el menú existente.');
      return;
    }

    if (menuEditar !== null) {
      setMenus(actuales =>
        actuales.map(menu =>
          menu.id === menuEditar
            ? {
                ...menu,
                fecha: fechaSeleccionada,
                nombre: nombreLimpio,
                platillos: platillosSeleccionados
              }
            : menu
        )
      );
    } else {
      const nuevo: MenuDiaData = {
        id: Math.max(0, ...menus.map(menu => menu.id)) + 1,
        fecha: fechaSeleccionada,
        nombre: nombreLimpio,
        estado: 'Borrador',
        platillos: platillosSeleccionados
      };

      setMenus(actuales => [...actuales, nuevo]);
    }

    cerrarModal();
  }

  function cambiarEstado(menu: MenuDiaData) {
    setMenus(actuales =>
      actuales.map(item =>
        item.id === menu.id
          ? {
              ...item,
              estado: item.estado === 'Publicado' ? 'Borrador' : 'Publicado'
            }
          : item
      )
    );
    setMenuAcciones(null);
  }

  function eliminarMenu() {
    if (menuEliminar === null) return;

    setMenus(actuales => actuales.filter(menu => menu.id !== menuEliminar));
    setMenuEliminar(null);
  }

  function irAHoy() {
    setFechaSeleccionada(fechaLocal(new Date()));
  }

  function seleccionarPlatilloDesdeLista(platillo: PlatilloCatalogo) {
    agregarPlatillo(platillo);
  }

  return (
    <section className="mnu-page">
      <div className="mnu-heading">
        <div>
          <span className="mnu-eyebrow">ADMINISTRACIÓN / MENÚ DEL DÍA</span>
          <h2>Planeación de menús</h2>
          <p>
            Organiza los platillos que estarán disponibles para cada día.
          </p>
        </div>

        <button className="mnu-primary-btn" onClick={abrirNuevoMenu}>
          <Plus size={18} />
          Crear menú
        </button>
      </div>

      <div className="mnu-stats">
        <article className="mnu-stat-card">
          <div className="mnu-stat-icon mnu-icon-total">
            <CalendarDays size={21} />
          </div>
          <div>
            <span>Menús registrados</span>
            <strong>{menus.length}</strong>
            <small>Fechas planificadas</small>
          </div>
        </article>

        <article className="mnu-stat-card">
          <div className="mnu-stat-icon mnu-icon-published">
            <Check size={21} />
          </div>
          <div>
            <span>Menús publicados</span>
            <strong>{publicados}</strong>
            <small>Disponibles para consulta</small>
          </div>
        </article>

        <article className="mnu-stat-card">
          <div className="mnu-stat-icon mnu-icon-draft">
            <FileText size={21} />
          </div>
          <div>
            <span>Borradores</span>
            <strong>{borradores}</strong>
            <small>Pendientes de publicar</small>
          </div>
        </article>

        <article className="mnu-stat-card">
          <div className="mnu-stat-icon mnu-icon-dishes">
            <UtensilsCrossed size={21} />
          </div>
          <div>
            <span>Platillos programados</span>
            <strong>{totalPlatillos}</strong>
            <small>En todos los menús</small>
          </div>
        </article>
      </div>

      <div className="mnu-date-card">
        <div className="mnu-date-left">
          <div className="mnu-date-icon">
            <CalendarDays size={22} />
          </div>
          <div>
            <span>FECHA DE CONSULTA</span>
            <h3>{formatoFecha(fechaSeleccionada)}</h3>
          </div>
        </div>

        <div className="mnu-date-controls">
          <button onClick={() => cambiarFecha(-1)} aria-label="Día anterior">
            <ChevronLeft size={19} />
          </button>
          <button className="mnu-today-btn" onClick={irAHoy}>
            Hoy
          </button>
          <button onClick={() => cambiarFecha(1)} aria-label="Día siguiente">
            <ChevronRight size={19} />
          </button>
          <input
            type="date"
            value={fechaSeleccionada}
            onChange={event => setFechaSeleccionada(event.target.value)}
            aria-label="Seleccionar fecha"
          />
        </div>
      </div>

      {menuActual ? (
        <div className="mnu-menu-content">
          <div className="mnu-menu-top">
            <div>
              <span className="mnu-section-label">MENÚ PROGRAMADO</span>
              <h3>{menuActual.nombre}</h3>
              <p>{formatoFecha(menuActual.fecha)}</p>
            </div>

            <div className="mnu-menu-actions">
              <span
                className={`mnu-status ${
                  menuActual.estado === 'Publicado' ? 'published' : 'draft'
                }`}
              >
                <span />
                {menuActual.estado}
              </span>

              <div className="mnu-action-menu">
                <button
                  className="mnu-more-btn"
                  onClick={() =>
                    setMenuAcciones(
                      menuAcciones === menuActual.id ? null : menuActual.id
                    )
                  }
                  aria-label="Acciones del menú"
                >
                  <MoreHorizontal size={20} />
                </button>

                {menuAcciones === menuActual.id && (
                  <div className="mnu-dropdown">
                    <button onClick={() => abrirEdicion(menuActual)}>
                      <Pencil size={14} />
                      Editar menú
                    </button>
                    <button onClick={() => cambiarEstado(menuActual)}>
                      <Send size={14} />
                      {menuActual.estado === 'Publicado'
                        ? 'Volver a borrador'
                        : 'Publicar menú'}
                    </button>
                    <button
                      className="mnu-delete-option"
                      onClick={() => {
                        setMenuEliminar(menuActual.id);
                        setMenuAcciones(null);
                      }}
                    >
                      <Trash2 size={14} />
                      Eliminar menú
                    </button>
                  </div>
                )}
              </div>

              <button
                className="mnu-edit-btn"
                onClick={() => abrirEdicion(menuActual)}
              >
                <Pencil size={15} />
                Editar
              </button>
            </div>
          </div>

          <div className="mnu-summary">
            <div>
              <UtensilsCrossed size={17} />
              <span>Platillos incluidos</span>
              <strong>{menuActual.platillos.length}</strong>
            </div>
            <div>
              <Clock3 size={17} />
              <span>Secciones del menú</span>
              <strong>
                {tiposMenu.filter(tipo =>
                  menuActual.platillos.some(p => p.tipo === tipo)
                ).length}
              </strong>
            </div>
            <div>
              <Eye size={17} />
              <span>Estado de publicación</span>
              <strong>{menuActual.estado}</strong>
            </div>
          </div>

          <div className="mnu-sections">
            {tiposMenu.map(tipo => {
              const Icono = iconosTipo[tipo];
              const platillos = menuActual.platillos.filter(
                platillo => platillo.tipo === tipo
              );

              return (
                <section className="mnu-meal-section" key={tipo}>
                  <div className="mnu-meal-heading">
                    <div className={`mnu-meal-icon ${tipo.toLowerCase()}`}>
                      <Icono size={19} />
                    </div>
                    <div>
                      <h4>{tipo}</h4>
                      <span>
                        {platillos.length}{' '}
                        {platillos.length === 1 ? 'platillo' : 'platillos'}
                      </span>
                    </div>
                  </div>

                  {platillos.length > 0 ? (
                    <div className="mnu-dish-list">
                      {platillos.map(platillo => (
                        <article className="mnu-dish-card" key={`${tipo}-${platillo.id}`}>
                          {platillo.imagen ? (
                            <img src={platillo.imagen} alt={platillo.nombre} />
                          ) : (
                            <div className="mnu-dish-placeholder">
                              <UtensilsCrossed size={22} />
                            </div>
                          )}
                          <div className="mnu-dish-info">
                            <strong>{platillo.nombre}</strong>
                            <span>{platillo.categoria}</span>
                          </div>
                          <strong className="mnu-dish-price">
                            {formatoPrecio(platillo.precio)}
                          </strong>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="mnu-meal-empty">
                      No hay platillos programados para esta sección.
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          <div className="mnu-menu-footer">
            <span>
              Menú de demostración · Los precios son referenciales.
            </span>
            <strong>
              {menuActual.platillos.length} platillos programados
            </strong>
          </div>
        </div>
      ) : (
        <div className="mnu-empty-day">
          <div className="mnu-empty-icon">
            <CalendarDays size={34} />
          </div>
          <h3>No hay un menú programado</h3>
          <p>
            Todavía no existe un menú para esta fecha. Puedes crear uno y
            seleccionar los platillos que deseas ofrecer.
          </p>
          <button className="mnu-primary-btn" onClick={abrirNuevoMenu}>
            <Plus size={17} />
            Crear menú para este día
          </button>
        </div>
      )}

      {modalAbierto && (
        <div className="mnu-modal-overlay" onMouseDown={cerrarModal}>
          <section
            className="mnu-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mnu-modal-title"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="mnu-modal-header">
              <div className="mnu-modal-icon">
                <ChefHat size={22} />
              </div>
              <div>
                <h3 id="mnu-modal-title">
                  {menuEditar !== null ? 'Editar menú' : 'Crear menú del día'}
                </h3>
                <p>Organiza las secciones y agrega los platillos.</p>
              </div>
              <button
                className="mnu-close-btn"
                onClick={cerrarModal}
                aria-label="Cerrar"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={guardarMenu}>
              <div className="mnu-modal-body">
                {error && <div className="mnu-form-error">{error}</div>}

                <div className="mnu-basic-fields">
                  <label className="mnu-field">
                    <span>Nombre del menú <b>*</b></span>
                    <input
                      value={nombreMenu}
                      onChange={event => setNombreMenu(event.target.value)}
                      placeholder="Ej. Menú especial"
                      required
                    />
                  </label>

                  <label className="mnu-field">
                    <span>Fecha del menú <b>*</b></span>
                    <input
                      type="date"
                      value={fechaSeleccionada}
                      onChange={event => setFechaSeleccionada(event.target.value)}
                      required
                    />
                  </label>
                </div>

                <div className="mnu-selector-heading">
                  <div>
                    <h4>Agregar platillos</h4>
                    <p>Selecciona la sección y agrega los platillos disponibles.</p>
                  </div>
                  <span>{platillosSeleccionados.length} seleccionados</span>
                </div>

                <div className="mnu-add-controls">
                  <label className="mnu-field">
                    <span>Sección del menú</span>
                    <select
                      value={tipoAgregar}
                      onChange={event =>
                        setTipoAgregar(event.target.value as CategoriaMenu)
                      }
                    >
                      {tiposMenu.map(tipo => (
                        <option key={tipo} value={tipo}>{tipo}</option>
                      ))}
                    </select>
                  </label>

                  <div className="mnu-search">
                    <Search size={17} />
                    <input
                      value={busqueda}
                      onChange={event => setBusqueda(event.target.value)}
                      placeholder="Buscar platillo..."
                    />
                  </div>
                </div>

                <div className="mnu-catalog-list">
                  {platillosVisibles.map(platillo => {
                    const agregado = platillosSeleccionados.some(
                      item => item.id === platillo.id && item.tipo === tipoAgregar
                    );

                    return (
                      <article className="mnu-catalog-item" key={platillo.id}>
                        {platillo.imagen ? (
                          <img src={platillo.imagen} alt={platillo.nombre} />
                        ) : (
                          <div className="mnu-catalog-placeholder">
                            <UtensilsCrossed size={19} />
                          </div>
                        )}
                        <div className="mnu-catalog-info">
                          <strong>{platillo.nombre}</strong>
                          <span>{platillo.categoria}</span>
                        </div>
                        <strong className="mnu-catalog-price">
                          {formatoPrecio(platillo.precio)}
                        </strong>
                        <button
                          type="button"
                          className={`mnu-add-btn ${agregado ? 'added' : ''}`}
                          onClick={() => seleccionarPlatilloDesdeLista(platillo)}
                          disabled={agregado}
                        >
                          {agregado ? <Check size={15} /> : <Plus size={15} />}
                          {agregado ? 'Agregado' : 'Agregar'}
                        </button>
                      </article>
                    );
                  })}

                  {platillosVisibles.length === 0 && (
                    <div className="mnu-catalog-empty">
                      No se encontraron platillos.
                    </div>
                  )}
                </div>

                <div className="mnu-selected-heading">
                  <h4>Platillos del menú</h4>
                  <strong>{platillosSeleccionados.length}</strong>
                </div>

                {platillosSeleccionados.length > 0 ? (
                  <div className="mnu-selected-list">
                    {tiposMenu.map(tipo => {
                      const seleccionados = platillosSeleccionados.filter(
                        platillo => platillo.tipo === tipo
                      );

                      if (!seleccionados.length) return null;

                      return (
                        <div className="mnu-selected-group" key={tipo}>
                          <span className="mnu-selected-type">{tipo}</span>
                          {seleccionados.map(platillo => (
                            <div
                              className="mnu-selected-item"
                              key={`${tipo}-${platillo.id}`}
                            >
                              <span>{platillo.nombre}</span>
                              <strong>{formatoPrecio(platillo.precio)}</strong>
                              <button
                                type="button"
                                onClick={() => quitarPlatillo(platillo.id, tipo)}
                                aria-label={`Quitar ${platillo.nombre}`}
                              >
                                <X size={15} />
                              </button>
                            </div>
                          ))}
                        </div>
                      );
                    })}

                    <div className="mnu-total">
                      <span>Suma de precios individuales</span>
                      <strong>{formatoPrecio(totalMenu)}</strong>
                    </div>
                  </div>
                ) : (
                  <div className="mnu-selected-empty">
                    <UtensilsCrossed size={21} />
                    <span>Aún no has agregado platillos al menú.</span>
                  </div>
                )}

                <p className="mnu-required-note">
                  <b>*</b> Campos obligatorios.
                </p>
              </div>

              <div className="mnu-modal-footer">
                <button
                  type="button"
                  className="mnu-cancel-btn"
                  onClick={cerrarModal}
                >
                  Cancelar
                </button>
                <button type="submit" className="mnu-primary-btn">
                  {menuEditar !== null ? 'Guardar cambios' : 'Guardar borrador'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {menuEliminar !== null && (
        <div
          className="mnu-modal-overlay"
          onMouseDown={() => setMenuEliminar(null)}
        >
          <section
            className="mnu-confirm-modal"
            role="alertdialog"
            aria-modal="true"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="mnu-confirm-icon">
              <Trash2 size={24} />
            </div>
            <h3>¿Eliminar este menú?</h3>
            <p>
              Se eliminará la programación de esta fecha de los datos de
              demostración. Esta acción no se puede deshacer.
            </p>
            <div className="mnu-confirm-actions">
              <button
                className="mnu-cancel-btn"
                onClick={() => setMenuEliminar(null)}
              >
                Cancelar
              </button>
              <button className="mnu-delete-btn" onClick={eliminarMenu}>
                Sí, eliminar
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
