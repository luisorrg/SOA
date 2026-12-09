import { useEffect, useMemo, useState } from 'react';
import {
  Search, Plus, Users, UserCheck, UserX, ShieldCheck, MoreHorizontal,
  Pencil, Power, X, Mail, Phone, UserRound, ChevronDown, Filter,
  RotateCcw, KeyRound, RefreshCw
} from 'lucide-react';
import {
  actualizarUsuario, cambiarEstadoUsuario, cambiarRolUsuario, crearUsuario,
  listarUsuarios, type UsuarioApi
} from '../../../services/usuarios.service';
import './usuarios.css';

type EstadoUsuario = 'Activo' | 'Inactivo';
type Usuario = {
  id: number; nombre: string; apellido: string; usuario: string; correo: string;
  telefono: string; perfil: string; rolId: number; estado: EstadoUsuario; iniciales: string;
};
type FormularioUsuario = {
  nombre: string; apellido: string; usuario: string; correo: string; telefono: string;
  perfil: string; estado: EstadoUsuario; password: string;
};

const ROLES = [
  { id: 1, api: 'ADMIN', label: 'Administrador' },
  { id: 2, api: 'CAJERO', label: 'Cajero' },
  { id: 3, api: 'COCINA', label: 'Cocinero' },
  { id: 5, api: 'CONSULTA', label: 'Consulta' },
];
const perfiles = ROLES.map(r => r.label);
const formularioVacio: FormularioUsuario = {
  nombre: '', apellido: '', usuario: '', correo: '', telefono: '',
  perfil: 'Cajero', estado: 'Activo', password: ''
};

function obtenerIniciales(nombre: string, apellido: string) {
  return `${nombre.charAt(0)}${apellido.charAt(0)}`.toUpperCase();
}
function dividirNombre(nombreCompleto: string) {
  const partes = nombreCompleto.trim().split(/\s+/);
  return { nombre: partes.shift() ?? '', apellido: partes.join(' ') };
}
function mapearUsuario(row: UsuarioApi): Usuario {
  const partes = dividirNombre(row.nombre ?? '');
  const rol = ROLES.find(r => r.api === String(row.rol).toUpperCase());
  const activo = row.activo === true || Number(row.activo) === 1 || row.estado === 'activo';
  return {
    id: Number(row.id), ...partes, usuario: row.usuario ?? '', correo: row.correo ?? '',
    telefono: row.telefono ?? '', perfil: rol?.label ?? row.rol ?? 'Sin perfil',
    rolId: Number(row.rolId), estado: activo ? 'Activo' : 'Inactivo',
    iniciales: obtenerIniciales(partes.nombre, partes.apellido || partes.nombre),
  };
}
function obtenerRolId(perfil: string) {
  return ROLES.find(r => r.label === perfil)?.id ?? 2;
}

export default function Usuarios() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [filtroPerfil, setFiltroPerfil] = useState('Todos');
  const [modalAbierto, setModalAbierto] = useState(false);
  const [usuarioEditar, setUsuarioEditar] = useState<number | null>(null);
  const [menuAbierto, setMenuAbierto] = useState<number | null>(null);
  const [formulario, setFormulario] = useState<FormularioUsuario>(formularioVacio);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');

  async function cargarUsuarios() {
    setCargando(true);
    setError('');
    try {
      const rows = await listarUsuarios();
      setUsuarios(rows.map(mapearUsuario));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No fue posible consultar los usuarios.');
    } finally {
      setCargando(false);
    }
  }
  useEffect(() => { void cargarUsuarios(); }, []);

  const usuariosFiltrados = useMemo(() => {
    const texto = busqueda.toLowerCase().trim();
    return usuarios.filter(usuario => {
      const coincideBusqueda = `${usuario.nombre} ${usuario.apellido} ${usuario.usuario}`.toLowerCase().includes(texto)
        || usuario.correo.toLowerCase().includes(texto) || usuario.perfil.toLowerCase().includes(texto);
      return coincideBusqueda
        && (filtroEstado === 'Todos' || usuario.estado === filtroEstado)
        && (filtroPerfil === 'Todos' || usuario.perfil === filtroPerfil);
    });
  }, [usuarios, busqueda, filtroEstado, filtroPerfil]);

  const totalActivos = usuarios.filter(u => u.estado === 'Activo').length;
  const totalInactivos = usuarios.length - totalActivos;

  function abrirNuevoUsuario() {
    setUsuarioEditar(null); setFormulario(formularioVacio); setError(''); setMensaje('');
    setModalAbierto(true); setMenuAbierto(null);
  }
  function abrirEdicion(usuario: Usuario) {
    setUsuarioEditar(usuario.id);
    setFormulario({ nombre: usuario.nombre, apellido: usuario.apellido, usuario: usuario.usuario,
      correo: usuario.correo, telefono: usuario.telefono, perfil: usuario.perfil,
      estado: usuario.estado, password: '' });
    setError(''); setMensaje(''); setModalAbierto(true); setMenuAbierto(null);
  }
  function cerrarModal() {
    if (guardando) return;
    setModalAbierto(false); setUsuarioEditar(null); setFormulario(formularioVacio); setError('');
  }
  function actualizarCampo(campo: keyof FormularioUsuario, valor: string) {
    setFormulario(actual => ({ ...actual, [campo]: valor }));
  }

  async function guardarUsuario(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setMensaje('');
    const nombre = formulario.nombre.trim();
    const apellido = formulario.apellido.trim();
    const correo = formulario.correo.trim().toLowerCase();
    const usuario = formulario.usuario.trim().toLowerCase() || correo.split('@')[0];
    if (!nombre || !apellido || !correo) { setError('Completa los campos obligatorios.'); return; }
    if (usuarioEditar === null && formulario.password.length < 8) {
      setError('La contraseña es obligatoria y debe tener al menos 8 caracteres.'); return;
    }
    if (usuarioEditar === null && !formulario.password) { setError('Debes asignar una contraseña al nuevo usuario.'); return; }

    setGuardando(true);
    try {
      const nombreCompleto = `${nombre} ${apellido}`.trim();
      if (usuarioEditar === null) {
        await crearUsuario({ nombre: nombreCompleto, usuario, correo, telefono: formulario.telefono.trim(),
          password: formulario.password, rolId: obtenerRolId(formulario.perfil) });
        setMensaje('Usuario creado correctamente.');
      } else {
        await actualizarUsuario(usuarioEditar, { nombre: nombreCompleto, usuario, correo, telefono: formulario.telefono.trim() });
        const anterior = usuarios.find(u => u.id === usuarioEditar);
        const nuevoRolId = obtenerRolId(formulario.perfil);
        if (anterior && anterior.rolId !== nuevoRolId) await cambiarRolUsuario(usuarioEditar, nuevoRolId);
        const estadoDeseado = formulario.estado === 'Activo' ? 'activo' : 'inactivo';
        if (anterior && anterior.estado !== formulario.estado) await cambiarEstadoUsuario(usuarioEditar, estadoDeseado);
        setMensaje('Usuario actualizado correctamente.');
      }
      setModalAbierto(false); setUsuarioEditar(null); setFormulario(formularioVacio);
      await cargarUsuarios();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No fue posible guardar el usuario.');
    } finally { setGuardando(false); }
  }

  async function cambiarEstado(id: number) {
    const usuario = usuarios.find(u => u.id === id);
    if (!usuario) return;
    setError(''); setMensaje(''); setMenuAbierto(null);
    try {
      await cambiarEstadoUsuario(id, usuario.estado === 'Activo' ? 'inactivo' : 'activo');
      await cargarUsuarios();
      setMensaje('Estado actualizado correctamente.');
    } catch (e) { setError(e instanceof Error ? e.message : 'No fue posible cambiar el estado.'); }
  }
  function limpiarFiltros() { setBusqueda(''); setFiltroEstado('Todos'); setFiltroPerfil('Todos'); }

  return (
    <section className="usr-page">
      <div className="usr-heading">
        <div><span className="usr-eyebrow">ADMINISTRACIÓN / USUARIOS</span><h2>Gestión de usuarios</h2>
          <p>Administra las cuentas, perfiles y accesos del personal de Cocina Económica.</p></div>
        <button className="usr-primary-btn" onClick={abrirNuevoUsuario}><Plus size={18} /><span>Nuevo usuario</span></button>
      </div>

      {error && !modalAbierto && <div className="usr-form-error" role="alert">{error}</div>}
      {mensaje && !modalAbierto && <div className="usr-success-message" role="status">{mensaje}</div>}

      <div className="usr-stats">
        <article className="usr-stat-card"><div className="usr-stat-icon usr-icon-total"><Users size={21}/></div><div><span>Total de usuarios</span><strong>{usuarios.length}</strong><small>Registros en MySQL</small></div></article>
        <article className="usr-stat-card"><div className="usr-stat-icon usr-icon-active"><UserCheck size={21}/></div><div><span>Usuarios activos</span><strong>{totalActivos}</strong><small>Cuentas habilitadas</small></div></article>
        <article className="usr-stat-card"><div className="usr-stat-icon usr-icon-inactive"><UserX size={21}/></div><div><span>Usuarios inactivos</span><strong>{totalInactivos}</strong><small>Cuentas deshabilitadas</small></div></article>
        <article className="usr-stat-card"><div className="usr-stat-icon usr-icon-roles"><ShieldCheck size={21}/></div><div><span>Perfiles asignados</span><strong>{new Set(usuarios.map(u => u.perfil)).size}</strong><small>Roles registrados</small></div></article>
      </div>

      <div className="usr-content-card">
        <div className="usr-content-header"><div><h3>Personal registrado</h3><p>Información consultada desde PM-07 y MySQL.</p></div>
          <span className="usr-results-count">{usuariosFiltrados.length} resultados</span></div>
        <div className="usr-toolbar">
          <div className="usr-search"><Search size={18}/><input type="search" placeholder="Buscar por nombre, usuario, correo o perfil..." value={busqueda} onChange={e => setBusqueda(e.target.value)}/>
            {busqueda && <button type="button" aria-label="Limpiar búsqueda" onClick={() => setBusqueda('')}><X size={16}/></button>}</div>
          <div className="usr-filters">
            <label className="usr-select-wrap"><Filter size={16}/><select value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)} aria-label="Filtrar por estado"><option value="Todos">Todos los estados</option><option value="Activo">Activos</option><option value="Inactivo">Inactivos</option></select><ChevronDown size={15}/></label>
            <label className="usr-select-wrap"><ShieldCheck size={16}/><select value={filtroPerfil} onChange={e => setFiltroPerfil(e.target.value)} aria-label="Filtrar por perfil"><option value="Todos">Todos los perfiles</option>{perfiles.map(p => <option key={p} value={p}>{p}</option>)}</select><ChevronDown size={15}/></label>
            {(busqueda || filtroEstado !== 'Todos' || filtroPerfil !== 'Todos') && <button className="usr-reset-btn" onClick={limpiarFiltros} title="Limpiar filtros"><RotateCcw size={16}/></button>}
            <button className="usr-reset-btn" onClick={() => void cargarUsuarios()} title="Actualizar lista"><RefreshCw size={16}/></button>
          </div>
        </div>
        <div className="usr-table-container"><table className="usr-table"><thead><tr><th>USUARIO</th><th>CONTACTO</th><th>PERFIL</th><th>ESTADO</th><th className="usr-actions-heading">ACCIONES</th></tr></thead>
          <tbody>
            {cargando && <tr><td colSpan={5}>Consultando usuarios en PM-07...</td></tr>}
            {!cargando && usuariosFiltrados.map(u => <tr key={u.id}>
              <td><div className="usr-person"><div className="usr-avatar">{u.iniciales}</div><div><strong>{u.nombre} {u.apellido}</strong><small>@{u.usuario} · ID #{String(u.id).padStart(3,'0')}</small></div></div></td>
              <td><div className="usr-contact"><span><Mail size={14}/>{u.correo}</span><span><Phone size={14}/>{u.telefono || 'Sin teléfono'}</span></div></td>
              <td><span className="usr-role"><ShieldCheck size={14}/>{u.perfil}</span></td>
              <td><span className={`usr-status ${u.estado === 'Activo' ? 'is-active' : 'is-inactive'}`}><span/>{u.estado}</span></td>
              <td className="usr-actions-cell"><div className="usr-menu-container">
                <button className="usr-more-btn" onClick={() => setMenuAbierto(menuAbierto === u.id ? null : u.id)} aria-label={`Acciones de ${u.nombre}`} aria-expanded={menuAbierto === u.id}><MoreHorizontal size={20}/></button>
                {menuAbierto === u.id && <div className="usr-dropdown"><button onClick={() => abrirEdicion(u)}><Pencil size={15}/>Editar usuario</button><button onClick={() => void cambiarEstado(u.id)}><Power size={15}/>{u.estado === 'Activo' ? 'Desactivar' : 'Activar'}</button></div>}
              </div></td>
            </tr>)}
            {!cargando && usuariosFiltrados.length === 0 && <tr><td colSpan={5}><div className="usr-empty"><Users size={34}/><strong>No se encontraron usuarios</strong><span>La lista se consulta directamente desde la base de datos.</span><button onClick={limpiarFiltros}>Limpiar filtros</button></div></td></tr>}
          </tbody></table></div>
        <div className="usr-table-footer"><span>Mostrando <strong>{usuariosFiltrados.length}</strong> de <strong>{usuarios.length}</strong> usuarios</span><span>Datos de base de datos</span></div>
      </div>

      {modalAbierto && <div className="usr-modal-overlay" onMouseDown={cerrarModal}><section className="usr-modal" role="dialog" aria-modal="true" aria-labelledby="usr-modal-title" onMouseDown={e => e.stopPropagation()}>
        <div className="usr-modal-header"><div className="usr-modal-title-icon"><UserRound size={21}/></div><div><h3 id="usr-modal-title">{usuarioEditar !== null ? 'Editar usuario' : 'Nuevo usuario'}</h3><p>{usuarioEditar !== null ? 'Actualiza la información de la cuenta.' : 'Registra una cuenta real en el sistema.'}</p></div>
          <button className="usr-close-btn" onClick={cerrarModal} aria-label="Cerrar ventana"><X size={20}/></button></div>
        <form onSubmit={guardarUsuario}><div className="usr-modal-body">{error && <div className="usr-form-error">{error}</div>}
          <div className="usr-form-grid">
            <label className="usr-field"><span>Nombre <b>*</b></span><input value={formulario.nombre} onChange={e => actualizarCampo('nombre',e.target.value)} placeholder="Ej. María" autoFocus required/></label>
            <label className="usr-field"><span>Apellidos <b>*</b></span><input value={formulario.apellido} onChange={e => actualizarCampo('apellido',e.target.value)} placeholder="Ej. González" required/></label>
            <label className="usr-field usr-field-full"><span>Correo electrónico <b>*</b></span><input type="email" value={formulario.correo} onChange={e => actualizarCampo('correo',e.target.value)} placeholder="usuario@cocina.com" required/></label>
            <label className="usr-field"><span>Nombre de usuario</span><input value={formulario.usuario} onChange={e => actualizarCampo('usuario',e.target.value)} placeholder="Se genera desde el correo si se deja vacío"/></label>
            <label className="usr-field"><span>Teléfono</span><input type="tel" value={formulario.telefono} onChange={e => actualizarCampo('telefono',e.target.value)} placeholder="668 000 0000"/></label>
            {usuarioEditar === null && <label className="usr-field usr-field-full"><span>Contraseña <b>*</b></span><div className="usr-password-field"><KeyRound size={16}/><input type="password" autoComplete="new-password" minLength={8} value={formulario.password} onChange={e => actualizarCampo('password',e.target.value)} placeholder="Mínimo 8 caracteres" required/></div></label>}
            <label className="usr-field"><span>Perfil de usuario <b>*</b></span><select value={formulario.perfil} onChange={e => actualizarCampo('perfil',e.target.value)}>{perfiles.map(p => <option key={p} value={p}>{p}</option>)}</select></label>
            {usuarioEditar !== null && <label className="usr-field"><span>Estado de la cuenta</span><select value={formulario.estado} onChange={e => actualizarCampo('estado',e.target.value as EstadoUsuario)}><option value="Activo">Activo</option><option value="Inactivo">Inactivo</option></select></label>}
          </div>
          <p className="usr-required-note"><b>*</b> Campos obligatorios. La contraseña se almacena cifrada en PM-07.</p>
        </div><div className="usr-modal-footer"><button type="button" className="usr-cancel-btn" onClick={cerrarModal} disabled={guardando}>Cancelar</button><button type="submit" className="usr-primary-btn" disabled={guardando}>{guardando ? 'Guardando...' : usuarioEditar !== null ? 'Guardar cambios' : 'Registrar usuario'}</button></div></form>
      </section></div>}
    </section>
  );
}
