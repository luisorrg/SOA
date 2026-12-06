
import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  ShieldCheck,
  Users,
  LockKeyhole,
  MoreHorizontal,
  Pencil,
  Trash2,
  Power,
  X,
  Check,
  ChevronDown,
  RotateCcw,
  Eye,
  FilePlus2,
  FilePenLine,
  FileX2,
  Settings2
} from 'lucide-react';
import './perfiles.css';

type Permiso = 'consultar' | 'crear' | 'editar' | 'eliminar';

type ModuloPermisos = {
  id: string;
  nombre: string;
  descripcion: string;
  permisos: Record<Permiso, boolean>;
};

type Perfil = {
  id: number;
  nombre: string;
  descripcion: string;
  estado: 'Activo' | 'Inactivo';
  usuarios: number;
  permisos: ModuloPermisos[];
};

const permisosVacios = (): ModuloPermisos[] => [
  {
    id: 'usuarios',
    nombre: 'Usuarios',
    descripcion: 'Administración de cuentas',
    permisos: { consultar: false, crear: false, editar: false, eliminar: false }
  },
  {
    id: 'perfiles',
    nombre: 'Perfiles y permisos',
    descripcion: 'Configuración de accesos',
    permisos: { consultar: false, crear: false, editar: false, eliminar: false }
  },
  {
    id: 'platillos',
    nombre: 'Platillos',
    descripcion: 'Catálogo de platillos',
    permisos: { consultar: false, crear: false, editar: false, eliminar: false }
  },
  {
    id: 'menu',
    nombre: 'Menú del día',
    descripcion: 'Planeación de menús',
    permisos: { consultar: false, crear: false, editar: false, eliminar: false }
  },
  {
    id: 'inventario',
    nombre: 'Inventario y compras',
    descripcion: 'Existencias y proveedores',
    permisos: { consultar: false, crear: false, editar: false, eliminar: false }
  },
  {
    id: 'pedidos',
    nombre: 'Pedidos y cocina',
    descripcion: 'Seguimiento de pedidos',
    permisos: { consultar: false, crear: false, editar: false, eliminar: false }
  },
  {
    id: 'ventas',
    nombre: 'Ventas y reportes',
    descripcion: 'Operaciones y reportes',
    permisos: { consultar: false, crear: false, editar: false, eliminar: false }
  }
];

const permisosCompletos = (): ModuloPermisos[] =>
  permisosVacios().map(modulo => ({
    ...modulo,
    permisos: {
      consultar: true,
      crear: true,
      editar: true,
      eliminar: true
    }
  }));

const permisosLectura = (): ModuloPermisos[] =>
  permisosVacios().map(modulo => ({
    ...modulo,
    permisos: {
      consultar: true,
      crear: false,
      editar: false,
      eliminar: false
    }
  }));

const perfilesIniciales: Perfil[] = [
  {
    id: 1,
    nombre: 'Administrador',
    descripcion: 'Acceso completo a las funciones del sistema.',
    estado: 'Activo',
    usuarios: 1,
    permisos: permisosCompletos()
  },
  {
    id: 2,
    nombre: 'Cocinero',
    descripcion: 'Acceso a las funciones de cocina y preparación.',
    estado: 'Activo',
    usuarios: 3,
    permisos: permisosVacios().map(modulo => ({
      ...modulo,
      permisos: {
        consultar: ['platillos', 'menu', 'inventario', 'pedidos'].includes(modulo.id),
        crear: ['pedidos'].includes(modulo.id),
        editar: ['pedidos'].includes(modulo.id),
        eliminar: false
      }
    }))
  },
  {
    id: 3,
    nombre: 'Cajero',
    descripcion: 'Consulta de menú y operaciones de venta.',
    estado: 'Activo',
    usuarios: 2,
    permisos: permisosVacios().map(modulo => ({
      ...modulo,
      permisos: {
        consultar: ['platillos', 'menu', 'pedidos', 'ventas'].includes(modulo.id),
        crear: ['ventas'].includes(modulo.id),
        editar: ['ventas'].includes(modulo.id),
        eliminar: false
      }
    }))
  },
  {
    id: 4,
    nombre: 'Almacén',
    descripcion: 'Control de inventario, compras y proveedores.',
    estado: 'Activo',
    usuarios: 1,
    permisos: permisosVacios().map(modulo => ({
      ...modulo,
      permisos: {
        consultar: ['inventario'].includes(modulo.id),
        crear: ['inventario'].includes(modulo.id),
        editar: ['inventario'].includes(modulo.id),
        eliminar: false
      }
    }))
  }
];

const iconosPermiso = {
  consultar: Eye,
  crear: FilePlus2,
  editar: FilePenLine,
  eliminar: FileX2
};

const etiquetasPermiso: Record<Permiso, string> = {
  consultar: 'Consultar',
  crear: 'Crear',
  editar: 'Editar',
  eliminar: 'Eliminar'
};

export default function Perfiles() {
  const [perfiles, setPerfiles] = useState<Perfil[]>(perfilesIniciales);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [perfilSeleccionado, setPerfilSeleccionado] = useState<number>(1);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [perfilEliminar, setPerfilEliminar] = useState<number | null>(null);
  const [menuAbierto, setMenuAbierto] = useState<number | null>(null);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [permisosFormulario, setPermisosFormulario] =
    useState<ModuloPermisos[]>(permisosVacios());
  const [perfilEditar, setPerfilEditar] = useState<number | null>(null);
  const [error, setError] = useState('');

  const filtrados = useMemo(() => {
    const texto = busqueda.toLowerCase().trim();

    return perfiles.filter(perfil => {
      const coincideTexto =
        perfil.nombre.toLowerCase().includes(texto) ||
        perfil.descripcion.toLowerCase().includes(texto);

      const coincideEstado =
        filtroEstado === 'Todos' || perfil.estado === filtroEstado;

      return coincideTexto && coincideEstado;
    });
  }, [perfiles, busqueda, filtroEstado]);

  const seleccionado = perfiles.find(p => p.id === perfilSeleccionado);
  const activos = perfiles.filter(p => p.estado === 'Activo').length;
  const totalPermisos = seleccionado
    ? seleccionado.permisos.reduce(
        (total, modulo) =>
          total + Object.values(modulo.permisos).filter(Boolean).length,
        0
      )
    : 0;

  function abrirNuevo() {
    setPerfilEditar(null);
    setNombre('');
    setDescripcion('');
    setPermisosFormulario(permisosVacios());
    setError('');
    setModalAbierto(true);
    setMenuAbierto(null);
  }

  function abrirEditar(perfil: Perfil) {
    setPerfilEditar(perfil.id);
    setNombre(perfil.nombre);
    setDescripcion(perfil.descripcion);
    setPermisosFormulario(
      perfil.permisos.map(modulo => ({
        ...modulo,
        permisos: { ...modulo.permisos }
      }))
    );
    setError('');
    setModalAbierto(true);
    setMenuAbierto(null);
  }

  function cerrarModal() {
    setModalAbierto(false);
    setPerfilEditar(null);
    setError('');
  }

  function cambiarPermiso(
    moduloId: string,
    permiso: Permiso,
    valor: boolean
  ) {
    setPermisosFormulario(actual =>
      actual.map(modulo =>
        modulo.id === moduloId
          ? {
              ...modulo,
              permisos: {
                ...modulo.permisos,
                [permiso]: valor
              }
            }
          : modulo
      )
    );
  }

  function cambiarModuloCompleto(moduloId: string, valor: boolean) {
    setPermisosFormulario(actual =>
      actual.map(modulo =>
        modulo.id === moduloId
          ? {
              ...modulo,
              permisos: {
                consultar: valor,
                crear: valor,
                editar: valor,
                eliminar: valor
              }
            }
          : modulo
      )
    );
  }

  function seleccionarTodos(valor: boolean) {
    setPermisosFormulario(actual =>
      actual.map(modulo => ({
        ...modulo,
        permisos: {
          consultar: valor,
          crear: valor,
          editar: valor,
          eliminar: valor
        }
      }))
    );
  }

  function guardarPerfil(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nombreLimpio = nombre.trim();

    if (!nombreLimpio) {
      setError('El nombre del perfil es obligatorio.');
      return;
    }

    const existe = perfiles.some(
      perfil =>
        perfil.nombre.toLowerCase() === nombreLimpio.toLowerCase() &&
        perfil.id !== perfilEditar
    );

    if (existe) {
      setError('Ya existe un perfil con ese nombre.');
      return;
    }

    if (perfilEditar !== null) {
      setPerfiles(actual =>
        actual.map(perfil =>
          perfil.id === perfilEditar
            ? {
                ...perfil,
                nombre: nombreLimpio,
                descripcion: descripcion.trim(),
                permisos: permisosFormulario
              }
            : perfil
        )
      );
      setPerfilSeleccionado(perfilEditar);
    } else {
      const nuevo: Perfil = {
        id: Math.max(0, ...perfiles.map(p => p.id)) + 1,
        nombre: nombreLimpio,
        descripcion: descripcion.trim(),
        estado: 'Activo',
        usuarios: 0,
        permisos: permisosFormulario
      };

      setPerfiles(actual => [...actual, nuevo]);
      setPerfilSeleccionado(nuevo.id);
    }

    cerrarModal();
  }

  function cambiarEstado(id: number) {
    setPerfiles(actual =>
      actual.map(perfil =>
        perfil.id === id
          ? {
              ...perfil,
              estado: perfil.estado === 'Activo' ? 'Inactivo' : 'Activo'
            }
          : perfil
      )
    );
    setMenuAbierto(null);
  }

  function eliminarPerfil() {
    if (perfilEliminar === null) return;

    const perfil = perfiles.find(p => p.id === perfilEliminar);

    if (perfil && perfil.usuarios > 0) {
      setError('No se puede eliminar un perfil que tiene usuarios asignados.');
      setPerfilEliminar(null);
      return;
    }

    const restantes = perfiles.filter(p => p.id !== perfilEliminar);
    setPerfiles(restantes);

    if (perfilSeleccionado === perfilEliminar && restantes.length > 0) {
      setPerfilSeleccionado(restantes[0].id);
    }

    setPerfilEliminar(null);
  }

  function limpiarFiltros() {
    setBusqueda('');
    setFiltroEstado('Todos');
  }

  return (
    <section className="prf-page">
      <div className="prf-heading">
        <div>
          <span className="prf-eyebrow">ADMINISTRACIÓN / PERFILES Y PERMISOS</span>
          <h2>Perfiles y permisos</h2>
          <p>
            Define los niveles de acceso y las acciones permitidas para cada perfil.
          </p>
        </div>

        <button className="prf-primary-btn" onClick={abrirNuevo}>
          <Plus size={18} />
          Nuevo perfil
        </button>
      </div>

      <div className="prf-stats">
        <article className="prf-stat-card">
          <div className="prf-stat-icon prf-stat-purple">
            <ShieldCheck size={21} />
          </div>
          <div>
            <span>Perfiles registrados</span>
            <strong>{perfiles.length}</strong>
            <small>Perfiles configurados</small>
          </div>
        </article>

        <article className="prf-stat-card">
          <div className="prf-stat-icon prf-stat-green">
            <Check size={21} />
          </div>
          <div>
            <span>Perfiles activos</span>
            <strong>{activos}</strong>
            <small>Disponibles en el sistema</small>
          </div>
        </article>

        <article className="prf-stat-card">
          <div className="prf-stat-icon prf-stat-gold">
            <Users size={21} />
          </div>
          <div>
            <span>Usuarios asignados</span>
            <strong>{perfiles.reduce((total, p) => total + p.usuarios, 0)}</strong>
            <small>En todos los perfiles</small>
          </div>
        </article>

        <article className="prf-stat-card">
          <div className="prf-stat-icon prf-stat-terracotta">
            <LockKeyhole size={21} />
          </div>
          <div>
            <span>Permisos configurados</span>
            <strong>{perfiles.reduce(
              (total, perfil) =>
                total +
                perfil.permisos.reduce(
                  (suma, modulo) =>
                    suma + Object.values(modulo.permisos).filter(Boolean).length,
                  0
                ),
              0
            )}</strong>
            <small>Asignaciones de acceso</small>
          </div>
        </article>
      </div>

      <div className="prf-workspace">
        <aside className="prf-list-card">
          <div className="prf-list-header">
            <div>
              <h3>Perfiles del sistema</h3>
              <p>Selecciona un perfil para ver sus permisos.</p>
            </div>
          </div>

          <div className="prf-search">
            <Search size={17} />
            <input
              value={busqueda}
              onChange={event => setBusqueda(event.target.value)}
              placeholder="Buscar perfil..."
            />
          </div>

          <div className="prf-filter-row">
            <label>
              <select
                value={filtroEstado}
                onChange={event => setFiltroEstado(event.target.value)}
              >
                <option value="Todos">Todos los estados</option>
                <option value="Activo">Activos</option>
                <option value="Inactivo">Inactivos</option>
              </select>
              <ChevronDown size={14} />
            </label>
            {(busqueda || filtroEstado !== 'Todos') && (
              <button onClick={limpiarFiltros} title="Limpiar filtros">
                <RotateCcw size={15} />
              </button>
            )}
          </div>

          <div className="prf-profile-list">
            {filtrados.map(perfil => (
              <article
                key={perfil.id}
                className={`prf-profile-item ${
                  perfilSeleccionado === perfil.id ? 'selected' : ''
                }`}
              >
                <button
                  className="prf-profile-select"
                  onClick={() => setPerfilSeleccionado(perfil.id)}
                >
                  <span className="prf-profile-avatar">
                    <ShieldCheck size={19} />
                  </span>
                  <span className="prf-profile-info">
                    <strong>{perfil.nombre}</strong>
                    <small>{perfil.usuarios} usuarios asignados</small>
                  </span>
                  <span
                    className={`prf-mini-status ${
                      perfil.estado === 'Activo' ? 'active' : 'inactive'
                    }`}
                  />
                </button>

                <div className="prf-profile-actions">
                  <button
                    onClick={() => abrirEditar(perfil)}
                    title="Editar perfil"
                    aria-label={`Editar ${perfil.nombre}`}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    onClick={() => {
                      setMenuAbierto(menuAbierto === perfil.id ? null : perfil.id);
                    }}
                    title="Más acciones"
                    aria-label={`Más acciones de ${perfil.nombre}`}
                  >
                    <MoreHorizontal size={17} />
                  </button>

                  {menuAbierto === perfil.id && (
                    <div className="prf-dropdown">
                      <button onClick={() => cambiarEstado(perfil.id)}>
                        <Power size={14} />
                        {perfil.estado === 'Activo' ? 'Desactivar' : 'Activar'}
                      </button>
                      <button
                        className="delete"
                        onClick={() => {
                          setPerfilEliminar(perfil.id);
                          setMenuAbierto(null);
                        }}
                      >
                        <Trash2 size={14} />
                        Eliminar
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}

            {filtrados.length === 0 && (
              <div className="prf-empty-list">
                <ShieldCheck size={28} />
                <strong>No hay perfiles</strong>
                <span>Intenta con otra búsqueda.</span>
              </div>
            )}
          </div>

          <div className="prf-list-footer">
            <span>{filtrados.length} perfiles encontrados</span>
          </div>
        </aside>

        <div className="prf-detail-card">
          {seleccionado ? (
            <>
              <div className="prf-detail-header">
                <div className="prf-detail-identity">
                  <div className="prf-detail-avatar">
                    <ShieldCheck size={25} />
                  </div>
                  <div>
                    <span className="prf-detail-label">PERFIL SELECCIONADO</span>
                    <h3>{seleccionado.nombre}</h3>
                    <p>{seleccionado.descripcion || 'Sin descripción.'}</p>
                  </div>
                </div>

                <div className="prf-detail-buttons">
                  <span
                    className={`prf-status ${
                      seleccionado.estado === 'Activo' ? 'active' : 'inactive'
                    }`}
                  >
                    <span />
                    {seleccionado.estado}
                  </span>
                  <button
                    className="prf-edit-btn"
                    onClick={() => abrirEditar(seleccionado)}
                  >
                    <Pencil size={15} />
                    Editar perfil
                  </button>
                </div>
              </div>

              <div className="prf-detail-metrics">
                <div>
                  <Users size={17} />
                  <span>Usuarios asignados</span>
                  <strong>{seleccionado.usuarios}</strong>
                </div>
                <div>
                  <LockKeyhole size={17} />
                  <span>Permisos habilitados</span>
                  <strong>{totalPermisos}</strong>
                </div>
                <div>
                  <Settings2 size={17} />
                  <span>Módulos configurados</span>
                  <strong>
                    {seleccionado.permisos.filter(modulo =>
                      Object.values(modulo.permisos).some(Boolean)
                    ).length}
                  </strong>
                </div>
              </div>

              <div className="prf-permissions-heading">
                <div>
                  <h4>Matriz de permisos</h4>
                  <p>Consulta las acciones permitidas en cada módulo.</p>
                </div>
                <span className="prf-readonly-tag">
                  <LockKeyhole size={13} />
                  Vista de permisos
                </span>
              </div>

              <div className="prf-permissions-table-wrap">
                <table className="prf-permissions-table">
                  <thead>
                    <tr>
                      <th>MÓDULO</th>
                      <th><Eye size={14} /> CONSULTAR</th>
                      <th><FilePlus2 size={14} /> CREAR</th>
                      <th><FilePenLine size={14} /> EDITAR</th>
                      <th><FileX2 size={14} /> ELIMINAR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seleccionado.permisos.map(modulo => (
                      <tr key={modulo.id}>
                        <td>
                          <strong>{modulo.nombre}</strong>
                          <small>{modulo.descripcion}</small>
                        </td>
                        {(['consultar', 'crear', 'editar', 'eliminar'] as Permiso[]).map(permiso => (
                          <td key={permiso}>
                            <span
                              className={`prf-permission-check ${
                                modulo.permisos[permiso] ? 'enabled' : ''
                              }`}
                              title={modulo.permisos[permiso] ? 'Permitido' : 'No permitido'}
                            >
                              {modulo.permisos[permiso] ? (
                                <Check size={15} />
                              ) : (
                                <X size={14} />
                              )}
                            </span>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="prf-detail-footer">
                <span>
                  Los cambios en los permisos se realizan desde la edición del perfil.
                </span>
                <span className="prf-demo-label">Datos de demostración</span>
              </div>
            </>
          ) : (
            <div className="prf-no-selection">
              <ShieldCheck size={42} />
              <h3>Selecciona un perfil</h3>
              <p>Elige un perfil de la lista para consultar sus permisos.</p>
            </div>
          )}
        </div>
      </div>

      {modalAbierto && (
        <div className="prf-modal-overlay" onMouseDown={cerrarModal}>
          <section
            className="prf-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="prf-modal-title"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="prf-modal-header">
              <div className="prf-modal-icon">
                <ShieldCheck size={22} />
              </div>
              <div>
                <h3 id="prf-modal-title">
                  {perfilEditar !== null ? 'Editar perfil' : 'Crear nuevo perfil'}
                </h3>
                <p>Define la información y los permisos de acceso.</p>
              </div>
              <button className="prf-close-btn" onClick={cerrarModal}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={guardarPerfil}>
              <div className="prf-modal-body">
                {error && <div className="prf-error">{error}</div>}

                <div className="prf-basic-fields">
                  <label className="prf-field">
                    <span>Nombre del perfil <b>*</b></span>
                    <input
                      value={nombre}
                      onChange={event => setNombre(event.target.value)}
                      placeholder="Ej. Supervisor"
                      required
                      autoFocus
                    />
                  </label>
                  <label className="prf-field">
                    <span>Descripción</span>
                    <input
                      value={descripcion}
                      onChange={event => setDescripcion(event.target.value)}
                      placeholder="Describe las funciones de este perfil"
                    />
                  </label>
                </div>

                <div className="prf-modal-permissions-header">
                  <div>
                    <h4>Asignación de permisos</h4>
                    <p>Selecciona las acciones permitidas por módulo.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => seleccionarTodos(true)}
                  >
                    Seleccionar todos
                  </button>
                  <button
                    type="button"
                    onClick={() => seleccionarTodos(false)}
                  >
                    Limpiar
                  </button>
                </div>

                <div className="prf-editor-table-wrap">
                  <table className="prf-editor-table">
                    <thead>
                      <tr>
                        <th>MÓDULO</th>
                        <th>CONSULTAR</th>
                        <th>CREAR</th>
                        <th>EDITAR</th>
                        <th>ELIMINAR</th>
                        <th>TODOS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {permisosFormulario.map(modulo => {
                        const todos = Object.values(modulo.permisos).every(Boolean);

                        return (
                          <tr key={modulo.id}>
                            <td>
                              <strong>{modulo.nombre}</strong>
                              <small>{modulo.descripcion}</small>
                            </td>
                            {(['consultar', 'crear', 'editar', 'eliminar'] as Permiso[]).map(permiso => {
                              const Icono = iconosPermiso[permiso];

                              return (
                                <td key={permiso}>
                                  <label className="prf-checkbox">
                                    <input
                                      type="checkbox"
                                      checked={modulo.permisos[permiso]}
                                      onChange={event =>
                                        cambiarPermiso(
                                          modulo.id,
                                          permiso,
                                          event.target.checked
                                        )
                                      }
                                      aria-label={`${etiquetasPermiso[permiso]} ${modulo.nombre}`}
                                    />
                                    <span><Icono size={13} /></span>
                                  </label>
                                </td>
                              );
                            })}
                            <td>
                              <label className="prf-checkbox">
                                <input
                                  type="checkbox"
                                  checked={todos}
                                  onChange={event =>
                                    cambiarModuloCompleto(
                                      modulo.id,
                                      event.target.checked
                                    )
                                  }
                                  aria-label={`Todos los permisos de ${modulo.nombre}`}
                                />
                                <span><Check size={13} /></span>
                              </label>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <p className="prf-required-note">
                  <b>*</b> Campo obligatorio. Los permisos se pueden modificar posteriormente.
                </p>
              </div>

              <div className="prf-modal-footer">
                <button
                  type="button"
                  className="prf-cancel-btn"
                  onClick={cerrarModal}
                >
                  Cancelar
                </button>
                <button type="submit" className="prf-primary-btn">
                  {perfilEditar !== null ? 'Guardar cambios' : 'Crear perfil'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {perfilEliminar !== null && (
        <div
          className="prf-modal-overlay"
          onMouseDown={() => setPerfilEliminar(null)}
        >
          <section
            className="prf-confirm-modal"
            role="alertdialog"
            aria-modal="true"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="prf-confirm-icon">
              <Trash2 size={24} />
            </div>
            <h3>¿Eliminar perfil?</h3>
            <p>
              Los perfiles con usuarios asignados no se pueden eliminar.
              Esta acción no se puede deshacer.
            </p>
            <div className="prf-confirm-actions">
              <button
                className="prf-cancel-btn"
                onClick={() => setPerfilEliminar(null)}
              >
                Cancelar
              </button>
              <button className="prf-delete-btn" onClick={eliminarPerfil}>
                Sí, eliminar
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
