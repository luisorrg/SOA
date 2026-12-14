import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Filter,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  UserCheck,
  UserRound,
  Users,
  X
} from 'lucide-react';
import '../facturacion/facturacion.css';
import './clientes.css';
import ClienteFormModal from './ClienteFormModal';
import { getSessionUser } from '../../../services/auth.service';
import { puede } from '../../../services/permisos';
import {
  API_IV04,
  actualizarCliente,
  listarClientes,
  obtenerCatalogosFiscales,
  type CatalogosFiscales,
  type ClienteApi
} from '../../../services/ventas.service';

type FiltroEstado = 'TODOS' | 'ACTIVOS' | 'INACTIVOS' | 'FACTURABLES';

// Clientes de la API agrupada (IV-04/05/07, puerto 3010). Sus datos fiscales se usan al facturar.
export default function Clientes() {
  const [clientes, setClientes] = useState<ClienteApi[]>([]);
  const [catalogos, setCatalogos] = useState<CatalogosFiscales | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [filtro, setFiltro] = useState<FiltroEstado>('TODOS');
  const [editando, setEditando] = useState<ClienteApi | null>(null);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [cambiando, setCambiando] = useState<number | null>(null);
  // CONSULTA solo lee: IV-04 permite dar de alta y editar a ADMIN y CAJERO.
  const editable = puede('clientes.editar', getSessionUser()?.rol);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setClientes(await listarClientes());
    } catch (err) {
      setError(err instanceof Error ? `${err.message} (clientes en ${API_IV04})` : 'No se pudieron consultar los clientes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
    obtenerCatalogosFiscales().then(setCatalogos).catch(() => setCatalogos(null));
  }, [cargar]);

  const regimen = (clave: string | null) =>
    catalogos?.regimenesFiscales.find(item => item.clave === clave)?.descripcion ?? clave ?? '';

  const filtrados = useMemo(() => {
    const texto = query.trim().toLowerCase();
    return clientes.filter(cliente => {
      const coincide = !texto || [cliente.nombre, cliente.razonSocial, cliente.rfc, cliente.correo, cliente.telefono]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(texto);

      const estado =
        filtro === 'TODOS' ||
        (filtro === 'ACTIVOS' && cliente.activo) ||
        (filtro === 'INACTIVOS' && !cliente.activo) ||
        (filtro === 'FACTURABLES' && cliente.activo && cliente.datosFiscalesCompletos);

      return coincide && estado;
    });
  }, [clientes, query, filtro]);

  const activos = clientes.filter(cliente => cliente.activo).length;
  const facturables = clientes.filter(cliente => cliente.activo && cliente.datosFiscalesCompletos).length;

  function abrirNuevo() {
    setEditando(null);
    setMostrarFormulario(true);
  }

  function abrirEdicion(cliente: ClienteApi) {
    setEditando(cliente);
    setMostrarFormulario(true);
  }

  async function alGuardar(cliente: ClienteApi) {
    setMostrarFormulario(false);
    setNotice(editando ? `Cliente "${cliente.nombre}" actualizado.` : `Cliente "${cliente.nombre}" registrado.`);
    setEditando(null);
    await cargar();
  }

  async function cambiarEstado(cliente: ClienteApi) {
    setCambiando(cliente.id);
    setError('');
    try {
      await actualizarCliente(cliente.id, { activo: !cliente.activo });
      setNotice(`Cliente "${cliente.nombre}" ${cliente.activo ? 'desactivado' : 'activado'}.`);
      await cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado del cliente.');
    } finally {
      setCambiando(null);
    }
  }

  return (
    <div className="fe04-billing fe04-clients">
      <div className="fe04-billing-heading">
        <div>
          <h2>Clientes</h2>
          <p>Registra a los clientes frecuentes y sus datos fiscales para ligarlos a las ventas y emitirles factura.</p>
        </div>
        <div className="fe04-billing-actions">
          <button className="fe04-billing-secondary" onClick={() => void cargar()} disabled={loading}>
            <RefreshCw size={16} />
            Actualizar
          </button>
          {editable && (
            <button className="fe04-billing-primary" onClick={abrirNuevo}>
              <Plus size={17} />
              Nuevo cliente
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="fe04-billing-notice">
          <CheckCircle2 size={17} />
          <span>{notice}</span>
          <button onClick={() => setNotice('')} aria-label="Cerrar aviso"><X size={15} /></button>
        </div>
      )}

      {error && <div className="fe04-billing-error fe04-clients-page-error">{error}</div>}

      <div className="fe04-billing-stats fe04-clients-stats">
        <article className="fe04-billing-stat">
          <span className="fe04-billing-stat-icon"><Users size={20} /></span>
          <div>
            <small>Clientes registrados</small>
            <strong>{clientes.length}</strong>
            <em>{loading ? 'Cargando…' : 'Datos en tiempo real · IV-04'}</em>
          </div>
        </article>
        <article className="fe04-billing-stat">
          <span className="fe04-billing-stat-icon green"><UserCheck size={20} /></span>
          <div>
            <small>Activos</small>
            <strong>{activos}</strong>
            <em>Disponibles en ventas</em>
          </div>
        </article>
        <article className="fe04-billing-stat">
          <span className="fe04-billing-stat-icon gold"><CheckCircle2 size={20} /></span>
          <div>
            <small>Listos para facturar</small>
            <strong>{facturables}</strong>
            <em>Con RFC, régimen y C.P.</em>
          </div>
        </article>
      </div>

      <section className="fe04-billing-panel">
        <div className="fe04-billing-panel-heading">
          <div>
            <h3>Directorio de clientes</h3>
            <p>Los clientes inactivos se conservan en el historial de ventas y facturas.</p>
          </div>
          <span className="fe04-billing-count">{filtrados.length} resultados</span>
        </div>

        <div className="fe04-billing-toolbar">
          <label className="fe04-billing-search">
            <Search size={17} />
            <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar por nombre, RFC, correo o teléfono..." />
          </label>
          <label className="fe04-billing-filter">
            <Filter size={16} />
            <select value={filtro} onChange={event => setFiltro(event.target.value as FiltroEstado)}>
              <option value="TODOS">Todos</option>
              <option value="ACTIVOS">Activos</option>
              <option value="INACTIVOS">Inactivos</option>
              <option value="FACTURABLES">Listos para facturar</option>
            </select>
          </label>
        </div>

        <div className="fe04-billing-table-wrap">
          <table className="fe04-billing-table">
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Contacto</th>
                <th>RFC / Régimen</th>
                <th>C.P.</th>
                <th>Ventas</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map(cliente => (
                <tr key={cliente.id} className={cliente.activo ? '' : 'fe04-clients-inactive'}>
                  <td>
                    <div className="fe04-clients-name">
                      <span className="fe04-clients-avatar"><UserRound size={16} /></span>
                      <div>
                        <strong>{cliente.nombre}</strong>
                        <small>{cliente.razonSocial ?? 'Sin razón social'}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <strong>{cliente.telefono ?? '—'}</strong>
                    <small>{cliente.correo ?? 'Sin correo'}</small>
                  </td>
                  <td>
                    <strong>{cliente.rfc ?? '—'}</strong>
                    <small>{cliente.regimenFiscal ? `${cliente.regimenFiscal} · ${regimen(cliente.regimenFiscal)}` : 'Sin régimen'}</small>
                  </td>
                  <td>{cliente.codigoPostal ?? '—'}</td>
                  <td>{cliente.ventas}</td>
                  <td>
                    <span className={`fe04-billing-status ${cliente.activo ? (cliente.datosFiscalesCompletos ? 'emitida' : 'borrador') : 'cancelado'}`}>
                      {!cliente.activo ? 'Inactivo' : cliente.datosFiscalesCompletos ? 'Facturable' : 'Sin datos fiscales'}
                    </span>
                  </td>
                  <td>
                    {editable && <div className="fe04-clients-row-actions">
                      <button className="fe04-billing-icon-btn" title="Editar" onClick={() => abrirEdicion(cliente)}>
                        <Pencil size={16} />
                      </button>
                      <button
                        className="fe04-billing-icon-btn"
                        title={cliente.activo ? 'Desactivar' : 'Activar'}
                        onClick={() => void cambiarEstado(cliente)}
                        disabled={cambiando === cliente.id}
                      >
                        <Power size={16} />
                      </button>
                    </div>}
                  </td>
                </tr>
              ))}

              {!loading && filtrados.length === 0 && (
                <tr>
                  <td colSpan={7} className="fe04-billing-empty">
                    {clientes.length === 0 ? 'Aún no hay clientes. Registra el primero con "Nuevo cliente".' : 'No se encontraron clientes.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {mostrarFormulario && (
        <ClienteFormModal
          cliente={editando}
          catalogos={catalogos}
          onClose={() => { setMostrarFormulario(false); setEditando(null); }}
          onSaved={cliente => void alGuardar(cliente)}
        />
      )}
    </div>
  );
}
