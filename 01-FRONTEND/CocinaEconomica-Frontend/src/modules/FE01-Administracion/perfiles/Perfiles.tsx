import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  ShieldCheck,
  Users,
  Check,
  ChevronDown,
  RotateCcw,
  Power,
  RefreshCw,
  UserRound
} from 'lucide-react';
import './perfiles.css';
import { API_PM07, apiRequest } from '../../../services/api';
import { listarUsuarios, type UsuarioApi } from '../../../services/usuarios.service';

// FE-01 · Perfiles conectados a PM-07 (tabla `roles`). Los permisos de cada
// perfil los aplica cada microservicio con sus guards; aquí se administran los
// perfiles, su estado y las cuentas que los usan.

type PerfilApi = {
  id: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  usuarios: number;
  usuariosActivos: number;
};

const NOMBRES: Record<string, string> = {
  ADMIN: 'Administración',
  CAJERO: 'Caja',
  COCINA: 'Cocina',
  ALMACEN: 'Almacén',
  CONSULTA: 'Consulta'
};

function mensajeError(error: unknown): string {
  return error instanceof Error ? error.message : 'No se pudo comunicar con PM-07.';
}

export default function Perfiles() {
  const [perfiles, setPerfiles] = useState<PerfilApi[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioApi[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [perfilSeleccionado, setPerfilSeleccionado] = useState<number | null>(null);
  const [procesando, setProcesando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const [roles, cuentas] = await Promise.all([
        apiRequest<PerfilApi[]>(API_PM07, '/api/roles'),
        listarUsuarios().catch(() => [] as UsuarioApi[])
      ]);
      setPerfiles(roles);
      setUsuarios(cuentas);
      setPerfilSeleccionado(actual => actual ?? roles[0]?.id ?? null);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const filtrados = useMemo(() => {
    const texto = busqueda.toLowerCase().trim();
    return perfiles.filter(perfil => {
      const nombre = `${perfil.nombre} ${NOMBRES[perfil.nombre] ?? ''} ${perfil.descripcion ?? ''}`.toLowerCase();
      const coincideEstado =
        filtroEstado === 'Todos' ||
        (filtroEstado === 'Activo' ? perfil.activo : !perfil.activo);
      return nombre.includes(texto) && coincideEstado;
    });
  }, [perfiles, busqueda, filtroEstado]);

  const seleccionado = perfiles.find(perfil => perfil.id === perfilSeleccionado) ?? null;
  const cuentasDelPerfil = seleccionado
    ? usuarios.filter(usuario => Number(usuario.rolId) === seleccionado.id)
    : [];

  async function alternarEstado(perfil: PerfilApi) {
    setProcesando(true);
    setError('');
    setAviso('');
    try {
      await apiRequest(API_PM07, `/api/roles/${perfil.id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado: perfil.activo ? 'inactivo' : 'activo' })
      });
      setAviso(`El perfil ${NOMBRES[perfil.nombre] ?? perfil.nombre} quedó ${perfil.activo ? 'inactivo' : 'activo'}.`);
      await cargar();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setProcesando(false);
    }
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
          <p>Consulta los perfiles del sistema, su estado y las cuentas asignadas a cada uno.</p>
        </div>

        <button className="prf-primary-btn" onClick={() => void cargar()} disabled={cargando}>
          <RefreshCw size={18} />
          Actualizar
        </button>
      </div>

      {error && (
        <p className="prf-error" role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p className="prf-error" role="status" style={{ background: '#eef5ea', color: '#4f6b43', borderColor: '#d6e5cf' }}>
          {aviso}
        </p>
      )}

      <div className="prf-stats">
        <article className="prf-stat-card">
          <div className="prf-stat-icon prf-stat-purple">
            <ShieldCheck size={21} />
          </div>
          <div>
            <span>Perfiles registrados</span>
            <strong>{perfiles.length}</strong>
            <small>En la base de datos</small>
          </div>
        </article>

        <article className="prf-stat-card">
          <div className="prf-stat-icon prf-stat-green">
            <Check size={21} />
          </div>
          <div>
            <span>Perfiles activos</span>
            <strong>{perfiles.filter(perfil => perfil.activo).length}</strong>
            <small>Disponibles para asignar</small>
          </div>
        </article>

        <article className="prf-stat-card">
          <div className="prf-stat-icon prf-stat-gold">
            <Users size={21} />
          </div>
          <div>
            <span>Cuentas registradas</span>
            <strong>{perfiles.reduce((total, perfil) => total + perfil.usuarios, 0)}</strong>
            <small>En todos los perfiles</small>
          </div>
        </article>

        <article className="prf-stat-card">
          <div className="prf-stat-icon prf-stat-terracotta">
            <UserRound size={21} />
          </div>
          <div>
            <span>Cuentas activas</span>
            <strong>{perfiles.reduce((total, perfil) => total + perfil.usuariosActivos, 0)}</strong>
            <small>Pueden iniciar sesión</small>
          </div>
        </article>
      </div>

      <div className="prf-workspace">
        <aside className="prf-list-card">
          <div className="prf-list-header">
            <div>
              <h3>Perfiles del sistema</h3>
              <p>Selecciona un perfil para ver sus cuentas.</p>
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
              <select value={filtroEstado} onChange={event => setFiltroEstado(event.target.value)}>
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
                className={`prf-profile-item ${perfilSeleccionado === perfil.id ? 'selected' : ''}`}
              >
                <button className="prf-profile-select" onClick={() => setPerfilSeleccionado(perfil.id)}>
                  <span className="prf-profile-avatar">
                    <ShieldCheck size={19} />
                  </span>
                  <span className="prf-profile-info">
                    <strong>{NOMBRES[perfil.nombre] ?? perfil.nombre}</strong>
                    <small>{perfil.usuarios} usuarios asignados</small>
                  </span>
                  <span className={`prf-mini-status ${perfil.activo ? 'active' : 'inactive'}`} />
                </button>
              </article>
            ))}

            {filtrados.length === 0 && (
              <div className="prf-empty-list">
                {cargando ? 'Cargando perfiles…' : 'No hay perfiles que coincidan.'}
              </div>
            )}
          </div>

          <div className="prf-list-footer">
            <span>
              {filtrados.length} de {perfiles.length} perfiles
            </span>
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
                    <span className="prf-detail-label">PERFIL {seleccionado.nombre}</span>
                    <h3>{NOMBRES[seleccionado.nombre] ?? seleccionado.nombre}</h3>
                    <p>{seleccionado.descripcion || 'Sin descripción.'}</p>
                  </div>
                </div>

                <div className="prf-detail-buttons">
                  <span className={`prf-status ${seleccionado.activo ? 'active' : 'inactive'}`}>
                    <span />
                    {seleccionado.activo ? 'Activo' : 'Inactivo'}
                  </span>
                  {seleccionado.nombre !== 'ADMIN' && (
                    <button
                      className="prf-edit-btn"
                      onClick={() => void alternarEstado(seleccionado)}
                      disabled={procesando}
                    >
                      <Power size={15} />
                      {seleccionado.activo ? 'Desactivar perfil' : 'Activar perfil'}
                    </button>
                  )}
                </div>
              </div>

              <div className="prf-detail-metrics">
                <div>
                  <Users size={17} />
                  <span>Usuarios asignados</span>
                  <strong>{seleccionado.usuarios}</strong>
                </div>
                <div>
                  <Check size={17} />
                  <span>Cuentas activas</span>
                  <strong>{seleccionado.usuariosActivos}</strong>
                </div>
                <div>
                  <UserRound size={17} />
                  <span>Cuentas inactivas</span>
                  <strong>{seleccionado.usuarios - seleccionado.usuariosActivos}</strong>
                </div>
              </div>

              <div className="prf-permissions-heading">
                <div>
                  <h4>Cuentas con este perfil</h4>
                  <p>El rol de cada cuenta se cambia desde Administración → Usuarios.</p>
                </div>
              </div>

              <div className="prf-permissions-table-wrap">
                <table className="prf-permissions-table">
                  <thead>
                    <tr>
                      <th>NOMBRE</th>
                      <th>USUARIO</th>
                      <th>CORREO</th>
                      <th>ESTADO</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cuentasDelPerfil.map(cuenta => (
                      <tr key={cuenta.id}>
                        <td>{cuenta.nombre}</td>
                        <td>@{cuenta.usuario}</td>
                        <td>{cuenta.correo}</td>
                        <td>{Number(cuenta.activo) === 1 || cuenta.activo === true ? 'Activa' : 'Inactiva'}</td>
                      </tr>
                    ))}
                    {cuentasDelPerfil.length === 0 && (
                      <tr>
                        <td colSpan={4}>No hay cuentas con este perfil.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="prf-detail-footer">
                <span>
                  Cada microservicio valida el rol del usuario en sus propias reglas (guards de PM-07,
                  IV-02, PM-04 e IV-04/05/07).
                </span>
                <span className="prf-demo-label">PM-07 · {API_PM07}</span>
              </div>
            </>
          ) : (
            <div className="prf-no-selection">
              <ShieldCheck size={42} />
              <h3>{cargando ? 'Cargando perfiles…' : 'Selecciona un perfil'}</h3>
              <p>Elige un perfil de la lista para consultar sus cuentas.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
