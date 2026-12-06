
import { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Users,
  UserCheck,
  UserX,
  ShieldCheck,
  MoreHorizontal,
  Pencil,
  Trash2,
  Power,
  X,
  Mail,
  Phone,
  UserRound,
  ChevronDown,
  Filter,
  RotateCcw
} from 'lucide-react';
import './usuarios.css';

type EstadoUsuario = 'Activo' | 'Inactivo';

type Usuario = {
  id: number;
  nombre: string;
  apellido: string;
  correo: string;
  telefono: string;
  perfil: string;
  estado: EstadoUsuario;
  iniciales: string;
};

type FormularioUsuario = {
  nombre: string;
  apellido: string;
  correo: string;
  telefono: string;
  perfil: string;
  estado: EstadoUsuario;
};

const usuariosIniciales: Usuario[] = [
  {
    id: 1,
    nombre: 'María',
    apellido: 'González',
    correo: 'maria.gonzalez@cocina.com',
    telefono: '668 123 4567',
    perfil: 'Administrador',
    estado: 'Activo',
    iniciales: 'MG'
  },
  {
    id: 2,
    nombre: 'Carlos',
    apellido: 'Ramírez',
    correo: 'carlos.ramirez@cocina.com',
    telefono: '668 234 5678',
    perfil: 'Cocinero',
    estado: 'Activo',
    iniciales: 'CR'
  },
  {
    id: 3,
    nombre: 'Andrea',
    apellido: 'López',
    correo: 'andrea.lopez@cocina.com',
    telefono: '668 345 6789',
    perfil: 'Cajero',
    estado: 'Activo',
    iniciales: 'AL'
  },
  {
    id: 4,
    nombre: 'José',
    apellido: 'Hernández',
    correo: 'jose.hernandez@cocina.com',
    telefono: '668 456 7890',
    perfil: 'Almacén',
    estado: 'Inactivo',
    iniciales: 'JH'
  },
  {
    id: 5,
    nombre: 'Fernanda',
    apellido: 'Torres',
    correo: 'fernanda.torres@cocina.com',
    telefono: '668 567 8901',
    perfil: 'Cajero',
    estado: 'Activo',
    iniciales: 'FT'
  },
  {
    id: 6,
    nombre: 'Luis',
    apellido: 'Mendoza',
    correo: 'luis.mendoza@cocina.com',
    telefono: '668 678 9012',
    perfil: 'Cocinero',
    estado: 'Inactivo',
    iniciales: 'LM'
  }
];

const formularioVacio: FormularioUsuario = {
  nombre: '',
  apellido: '',
  correo: '',
  telefono: '',
  perfil: 'Cajero',
  estado: 'Activo'
};

const perfiles = ['Administrador', 'Cocinero', 'Cajero', 'Almacén'];

function obtenerIniciales(nombre: string, apellido: string) {
  return `${nombre.charAt(0)}${apellido.charAt(0)}`.toUpperCase();
}

export default function Usuarios() {
  const [usuarios, setUsuarios] = useState<Usuario[]>(usuariosIniciales);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [filtroPerfil, setFiltroPerfil] = useState('Todos');
  const [modalAbierto, setModalAbierto] = useState(false);
  const [usuarioEditar, setUsuarioEditar] = useState<number | null>(null);
  const [usuarioEliminar, setUsuarioEliminar] = useState<number | null>(null);
  const [menuAbierto, setMenuAbierto] = useState<number | null>(null);
  const [formulario, setFormulario] =
    useState<FormularioUsuario>(formularioVacio);
  const [error, setError] = useState('');

  const usuariosFiltrados = useMemo(() => {
    const texto = busqueda.toLowerCase().trim();

    return usuarios.filter(usuario => {
      const coincideBusqueda =
        `${usuario.nombre} ${usuario.apellido}`.toLowerCase().includes(texto) ||
        usuario.correo.toLowerCase().includes(texto) ||
        usuario.perfil.toLowerCase().includes(texto);

      const coincideEstado =
        filtroEstado === 'Todos' || usuario.estado === filtroEstado;

      const coincidePerfil =
        filtroPerfil === 'Todos' || usuario.perfil === filtroPerfil;

      return coincideBusqueda && coincideEstado && coincidePerfil;
    });
  }, [usuarios, busqueda, filtroEstado, filtroPerfil]);

  const totalActivos = usuarios.filter(
    usuario => usuario.estado === 'Activo'
  ).length;

  const totalInactivos = usuarios.filter(
    usuario => usuario.estado === 'Inactivo'
  ).length;

  function abrirNuevoUsuario() {
    setUsuarioEditar(null);
    setFormulario(formularioVacio);
    setError('');
    setModalAbierto(true);
    setMenuAbierto(null);
  }

  function abrirEdicion(usuario: Usuario) {
    setUsuarioEditar(usuario.id);
    setFormulario({
      nombre: usuario.nombre,
      apellido: usuario.apellido,
      correo: usuario.correo,
      telefono: usuario.telefono,
      perfil: usuario.perfil,
      estado: usuario.estado
    });
    setError('');
    setModalAbierto(true);
    setMenuAbierto(null);
  }

  function cerrarModal() {
    setModalAbierto(false);
    setUsuarioEditar(null);
    setFormulario(formularioVacio);
    setError('');
  }

  function actualizarCampo(
    campo: keyof FormularioUsuario,
    valor: string
  ) {
    setFormulario(actual => ({
      ...actual,
      [campo]: valor
    }));
  }

  function guardarUsuario(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nombre = formulario.nombre.trim();
    const apellido = formulario.apellido.trim();
    const correo = formulario.correo.trim().toLowerCase();

    if (!nombre || !apellido || !correo) {
      setError('Completa todos los campos obligatorios.');
      return;
    }

    const correoExiste = usuarios.some(
      usuario =>
        usuario.correo.toLowerCase() === correo &&
        usuario.id !== usuarioEditar
    );

    if (correoExiste) {
      setError('Ya existe un usuario registrado con ese correo.');
      return;
    }

    if (usuarioEditar !== null) {
      setUsuarios(actuales =>
        actuales.map(usuario =>
          usuario.id === usuarioEditar
            ? {
                ...usuario,
                ...formulario,
                nombre,
                apellido,
                correo,
                iniciales: obtenerIniciales(nombre, apellido)
              }
            : usuario
        )
      );
    } else {
      const nuevoUsuario: Usuario = {
        id: Math.max(0, ...usuarios.map(usuario => usuario.id)) + 1,
        ...formulario,
        nombre,
        apellido,
        correo,
        iniciales: obtenerIniciales(nombre, apellido)
      };

      setUsuarios(actuales => [nuevoUsuario, ...actuales]);
    }

    cerrarModal();
  }

  function cambiarEstado(id: number) {
    setUsuarios(actuales =>
      actuales.map(usuario =>
        usuario.id === id
          ? {
              ...usuario,
              estado: usuario.estado === 'Activo' ? 'Inactivo' : 'Activo'
            }
          : usuario
      )
    );

    setMenuAbierto(null);
  }

  function eliminarUsuario() {
    if (usuarioEliminar === null) return;

    setUsuarios(actuales =>
      actuales.filter(usuario => usuario.id !== usuarioEliminar)
    );

    setUsuarioEliminar(null);
    setMenuAbierto(null);
  }

  function limpiarFiltros() {
    setBusqueda('');
    setFiltroEstado('Todos');
    setFiltroPerfil('Todos');
  }

  return (
    <section className="usr-page">
      <div className="usr-heading">
        <div>
          <span className="usr-eyebrow">ADMINISTRACIÓN / USUARIOS</span>
          <h2>Gestión de usuarios</h2>
          <p>
            Administra las cuentas, perfiles y accesos del personal
            de Cocina Económica.
          </p>
        </div>

        <button className="usr-primary-btn" onClick={abrirNuevoUsuario}>
          <Plus size={18} />
          <span>Nuevo usuario</span>
        </button>
      </div>

      <div className="usr-stats">
        <article className="usr-stat-card">
          <div className="usr-stat-icon usr-icon-total">
            <Users size={21} />
          </div>
          <div>
            <span>Total de usuarios</span>
            <strong>{usuarios.length}</strong>
            <small>Usuarios registrados</small>
          </div>
        </article>

        <article className="usr-stat-card">
          <div className="usr-stat-icon usr-icon-active">
            <UserCheck size={21} />
          </div>
          <div>
            <span>Usuarios activos</span>
            <strong>{totalActivos}</strong>
            <small>Cuentas habilitadas</small>
          </div>
        </article>

        <article className="usr-stat-card">
          <div className="usr-stat-icon usr-icon-inactive">
            <UserX size={21} />
          </div>
          <div>
            <span>Usuarios inactivos</span>
            <strong>{totalInactivos}</strong>
            <small>Cuentas deshabilitadas</small>
          </div>
        </article>

        <article className="usr-stat-card">
          <div className="usr-stat-icon usr-icon-roles">
            <ShieldCheck size={21} />
          </div>
          <div>
            <span>Perfiles disponibles</span>
            <strong>{new Set(usuarios.map(u => u.perfil)).size}</strong>
            <small>Perfiles asignados</small>
          </div>
        </article>
      </div>

      <div className="usr-content-card">
        <div className="usr-content-header">
          <div>
            <h3>Personal registrado</h3>
            <p>Consulta y administra las cuentas del sistema.</p>
          </div>

          <span className="usr-results-count">
            {usuariosFiltrados.length} resultados
          </span>
        </div>

        <div className="usr-toolbar">
          <div className="usr-search">
            <Search size={18} />
            <input
              type="search"
              placeholder="Buscar por nombre, correo o perfil..."
              value={busqueda}
              onChange={event => setBusqueda(event.target.value)}
            />
            {busqueda && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => setBusqueda('')}
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="usr-filters">
            <label className="usr-select-wrap">
              <Filter size={16} />
              <select
                value={filtroEstado}
                onChange={event => setFiltroEstado(event.target.value)}
                aria-label="Filtrar por estado"
              >
                <option value="Todos">Todos los estados</option>
                <option value="Activo">Activos</option>
                <option value="Inactivo">Inactivos</option>
              </select>
              <ChevronDown size={15} />
            </label>

            <label className="usr-select-wrap">
              <ShieldCheck size={16} />
              <select
                value={filtroPerfil}
                onChange={event => setFiltroPerfil(event.target.value)}
                aria-label="Filtrar por perfil"
              >
                <option value="Todos">Todos los perfiles</option>
                {perfiles.map(perfil => (
                  <option key={perfil} value={perfil}>
                    {perfil}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} />
            </label>

            {(busqueda || filtroEstado !== 'Todos' || filtroPerfil !== 'Todos') && (
              <button
                className="usr-reset-btn"
                onClick={limpiarFiltros}
                title="Limpiar filtros"
              >
                <RotateCcw size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="usr-table-container">
          <table className="usr-table">
            <thead>
              <tr>
                <th>USUARIO</th>
                <th>CONTACTO</th>
                <th>PERFIL</th>
                <th>ESTADO</th>
                <th className="usr-actions-heading">ACCIONES</th>
              </tr>
            </thead>

            <tbody>
              {usuariosFiltrados.map(usuario => (
                <tr key={usuario.id}>
                  <td>
                    <div className="usr-person">
                      <div className="usr-avatar">
                        {usuario.iniciales}
                      </div>
                      <div>
                        <strong>
                          {usuario.nombre} {usuario.apellido}
                        </strong>
                        <small>ID de usuario: #{String(usuario.id).padStart(3, '0')}</small>
                      </div>
                    </div>
                  </td>

                  <td>
                    <div className="usr-contact">
                      <span>
                        <Mail size={14} />
                        {usuario.correo}
                      </span>
                      <span>
                        <Phone size={14} />
                        {usuario.telefono || 'Sin teléfono'}
                      </span>
                    </div>
                  </td>

                  <td>
                    <span className="usr-role">
                      <ShieldCheck size={14} />
                      {usuario.perfil}
                    </span>
                  </td>

                  <td>
                    <span
                      className={`usr-status ${
                        usuario.estado === 'Activo' ? 'is-active' : 'is-inactive'
                      }`}
                    >
                      <span />
                      {usuario.estado}
                    </span>
                  </td>

                  <td className="usr-actions-cell">
                    <div className="usr-menu-container">
                      <button
                        className="usr-more-btn"
                        onClick={() =>
                          setMenuAbierto(
                            menuAbierto === usuario.id ? null : usuario.id
                          )
                        }
                        aria-label={`Acciones de ${usuario.nombre}`}
                        aria-expanded={menuAbierto === usuario.id}
                      >
                        <MoreHorizontal size={20} />
                      </button>

                      {menuAbierto === usuario.id && (
                        <div className="usr-dropdown">
                          <button onClick={() => abrirEdicion(usuario)}>
                            <Pencil size={15} />
                            Editar usuario
                          </button>

                          <button onClick={() => cambiarEstado(usuario.id)}>
                            <Power size={15} />
                            {usuario.estado === 'Activo' ? 'Desactivar' : 'Activar'}
                          </button>

                          <button
                            className="usr-delete-option"
                            onClick={() => {
                              setUsuarioEliminar(usuario.id);
                              setMenuAbierto(null);
                            }}
                          >
                            <Trash2 size={15} />
                            Eliminar usuario
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}

              {usuariosFiltrados.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <div className="usr-empty">
                      <Users size={34} />
                      <strong>No se encontraron usuarios</strong>
                      <span>Prueba modificando los filtros o la búsqueda.</span>
                      <button onClick={limpiarFiltros}>Limpiar filtros</button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="usr-table-footer">
          <span>
            Mostrando <strong>{usuariosFiltrados.length}</strong> de{' '}
            <strong>{usuarios.length}</strong> usuarios
          </span>
          <span className="usr-demo-label">Datos de demostración</span>
        </div>
      </div>

      {modalAbierto && (
        <div className="usr-modal-overlay" onMouseDown={cerrarModal}>
          <section
            className="usr-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="usr-modal-title"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="usr-modal-header">
              <div className="usr-modal-title-icon">
                <UserRound size={21} />
              </div>
              <div>
                <h3 id="usr-modal-title">
                  {usuarioEditar !== null ? 'Editar usuario' : 'Nuevo usuario'}
                </h3>
                <p>
                  {usuarioEditar !== null
                    ? 'Actualiza la información de la cuenta.'
                    : 'Completa los datos para registrar una cuenta.'}
                </p>
              </div>
              <button
                className="usr-close-btn"
                onClick={cerrarModal}
                aria-label="Cerrar ventana"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={guardarUsuario}>
              <div className="usr-modal-body">
                {error && <div className="usr-form-error">{error}</div>}

                <div className="usr-form-grid">
                  <label className="usr-field">
                    <span>Nombre <b>*</b></span>
                    <input
                      value={formulario.nombre}
                      onChange={event =>
                        actualizarCampo('nombre', event.target.value)
                      }
                      placeholder="Ej. María"
                      autoFocus
                      required
                    />
                  </label>

                  <label className="usr-field">
                    <span>Apellidos <b>*</b></span>
                    <input
                      value={formulario.apellido}
                      onChange={event =>
                        actualizarCampo('apellido', event.target.value)
                      }
                      placeholder="Ej. González"
                      required
                    />
                  </label>

                  <label className="usr-field usr-field-full">
                    <span>Correo electrónico <b>*</b></span>
                    <input
                      type="email"
                      value={formulario.correo}
                      onChange={event =>
                        actualizarCampo('correo', event.target.value)
                      }
                      placeholder="usuario@cocina.com"
                      required
                    />
                  </label>

                  <label className="usr-field">
                    <span>Teléfono</span>
                    <input
                      type="tel"
                      value={formulario.telefono}
                      onChange={event =>
                        actualizarCampo('telefono', event.target.value)
                      }
                      placeholder="668 000 0000"
                    />
                  </label>

                  <label className="usr-field">
                    <span>Perfil de usuario <b>*</b></span>
                    <select
                      value={formulario.perfil}
                      onChange={event =>
                        actualizarCampo('perfil', event.target.value)
                      }
                    >
                      {perfiles.map(perfil => (
                        <option key={perfil} value={perfil}>
                          {perfil}
                        </option>
                      ))}
                    </select>
                  </label>

                  {usuarioEditar !== null && (
                    <label className="usr-field usr-field-full">
                      <span>Estado de la cuenta</span>
                      <select
                        value={formulario.estado}
                        onChange={event =>
                          actualizarCampo(
                            'estado',
                            event.target.value as EstadoUsuario
                          )
                        }
                      >
                        <option value="Activo">Activo</option>
                        <option value="Inactivo">Inactivo</option>
                      </select>
                    </label>
                  )}
                </div>

                <p className="usr-required-note">
                  <b>*</b> Campos obligatorios
                </p>
              </div>

              <div className="usr-modal-footer">
                <button
                  type="button"
                  className="usr-cancel-btn"
                  onClick={cerrarModal}
                >
                  Cancelar
                </button>
                <button type="submit" className="usr-primary-btn">
                  {usuarioEditar !== null ? 'Guardar cambios' : 'Registrar usuario'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {usuarioEliminar !== null && (
        <div className="usr-modal-overlay" onMouseDown={() => setUsuarioEliminar(null)}>
          <section
            className="usr-confirm-modal"
            role="alertdialog"
            aria-modal="true"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="usr-confirm-icon">
              <Trash2 size={24} />
            </div>
            <h3>¿Eliminar usuario?</h3>
            <p>
              Esta acción eliminará el registro de la lista de demostración.
              No podrás recuperarlo después.
            </p>
            <div className="usr-confirm-actions">
              <button
                className="usr-cancel-btn"
                onClick={() => setUsuarioEliminar(null)}
              >
                Cancelar
              </button>
              <button className="usr-delete-btn" onClick={eliminarUsuario}>
                Sí, eliminar
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
