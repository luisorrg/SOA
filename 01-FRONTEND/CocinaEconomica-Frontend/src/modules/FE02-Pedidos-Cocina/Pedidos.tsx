import { authFetch } from '../../services/api';
import { esVerdadero, listarPlatillos } from '../../services/platillos.service';
import { getSessionUser } from '../../services/auth.service';
import { listarClientes } from '../../services/ventas.service';
import { useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Plus,
  Trash2,
  Eye,
  Search,
  Filter,
  Clock,
  CheckCircle2,
  Utensils,
  X,
  RefreshCw
} from 'lucide-react';
import './fe02.css';

// PM-03 (registro de pedidos) escucha en 3004; 3003 es PM-02 (menú del día).
const PM03_URL = `${(import.meta.env.VITE_PM03_URL || 'http://127.0.0.1:3004').replace(/\/$/, '')}/api/pedidos`;
const PM02_URL = `${(import.meta.env.VITE_PM02_URL || 'http://127.0.0.1:3003').replace(/\/$/, '')}/api/menus`;

type MenuPm02 = {
  id: number;
  fecha: string;
  estado: 'BORRADOR' | 'PUBLICADO';
  platillos?: Array<{ id: number }>;
};

const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// PM-04 (estados de pedidos) escucha en 3005; sus rutas no llevan prefijo /api.
const PM04_URL = `${(import.meta.env.VITE_PM04_URL || 'http://localhost:3005').replace(/\/$/, '')}/pedidos`;

// La base usa PENDIENTE; PM-04 llama REGISTRADO a ese mismo estado.
const A_PM04: Record<string, string> = { PENDIENTE: 'REGISTRADO' };

function normalizarPedido(fila: Record<string, any>): Pedido {
  return {
    ...fila,
    id: Number(fila.id),
    fecha_menu: String(fila.fecha_menu ?? fila.registrado_en ?? '').slice(0, 10),
    modalidad: fila.modalidad ?? 'PARA_LLEVAR',
    canal: fila.canal ?? 'MOSTRADOR',
    partidas: Array.isArray(fila.partidas) ? fila.partidas : [],
    total: Number(fila.total ?? 0)
  } as Pedido;
}

type EstadoPedido =
  | 'PENDIENTE'
  | 'EN_PREPARACION'
  | 'LISTO'
  | 'ENTREGADO'
  | 'CANCELADO';

type PartidaItem = {
  platillo_id: number;
  nombre?: string;
  cantidad: number;
  precio_unitario?: number;
  importe?: number;
  observaciones?: string | null;
};

type Pedido = {
  id: number;
  folio: string;
  estado: EstadoPedido;
  fecha_menu: string;
  nombre_cliente?: string;
  modalidad: 'COMER_AQUI' | 'PARA_LLEVAR';
  canal: 'MOSTRADOR' | 'TELEFONO' | 'WHATSAPP';
  observaciones?: string;
  partidas: PartidaItem[];
  total: number;
  moneda?: string;
};

type PlatilloCatalogo = {
  id: number;
  nombre: string;
  precio: number;
};



const money = (value: number) =>
  Number(value || 0).toLocaleString('es-MX', {
    style: 'currency',
    currency: 'MXN'
  });

export default function Pedidos() {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [query, setQuery] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [selected, setSelected] = useState<Pedido | null>(null);

  const [notice, setNotice] = useState<{
    type: 'ok' | 'error' | 'warn';
    text: string;
  } | null>(null);

  // Platillos vendibles (activos y disponibles) desde PM-01: GET /api/platillos?soloVendibles=true
  const [platillosCatalogo, setPlatillosCatalogo] = useState<PlatilloCatalogo[]>([]);
  // Menús de PM-02: el selector solo ofrece los platillos del menú PUBLICADO de la fecha (OBS-02).
  const [menus, setMenus] = useState<MenuPm02[] | null>(null);
  // Clientes registrados (IV-04) para sugerir el nombre exacto y que la venta lo reconozca.
  const [clientesRegistrados, setClientesRegistrados] = useState<string[]>([]);

  // usuario_id del pedido = usuario de la sesión PM-07.
  const usuarioId = getSessionUser()?.id ?? 0;
  // Por omisión, el menú de hoy (los datos de prueba traen un menú publicado el 2026-12-01).
  const [fechaMenu, setFechaMenu] = useState(hoyLocal);
  const [nombreCliente, setNombreCliente] = useState('');
  const [modalidad, setModalidad] = useState<'COMER_AQUI' | 'PARA_LLEVAR'>('COMER_AQUI');
  const [canal, setCanal] = useState<'MOSTRADOR' | 'TELEFONO' | 'WHATSAPP'>('MOSTRADOR');
  const [observaciones, setObservaciones] = useState('');
  const [partidas, setPartidas] = useState<
    Array<{ platillo_id: number; cantidad: number; observaciones: string }>
  >([]);

  async function cargarPedidos() {
    setLoading(true);
    try {
      const res = await authFetch(`${PM03_URL}?limite=50`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (Array.isArray(data)) {
        setPedidos(data.map(normalizarPedido));
      }
    } catch {
      setNotice({
        type: 'warn',
        text: 'No se pudo consultar PM-03 (puerto 3004). Verifica que el servicio de pedidos esté encendido.'
      });
    } finally {
      setLoading(false);
    }
  }

  async function cargarCatalogo() {
    try {
      const data = await listarPlatillos({ soloVendibles: true });
      setPlatillosCatalogo(
        data
          .filter(p => esVerdadero(p.activo) && esVerdadero(p.disponible))
          .map(p => ({ id: Number(p.id), nombre: p.nombre, precio: Number(p.precio) }))
      );
    } catch {
      setNotice({
        type: 'warn',
        text: 'No se pudo cargar el catálogo de platillos (PM-01, puerto 3011). Verifica que el servicio esté encendido.'
      });
    }
  }

  async function cargarMenus() {
    try {
      const res = await authFetch(PM02_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setMenus(Array.isArray(data) ? data : []);
    } catch {
      // Sin PM-02 se ofrece el catálogo; PM-03 sigue rechazando platillos ajenos al menú.
      setMenus(null);
      setNotice({
        type: 'warn',
        text: 'No se pudo consultar el menú del día (PM-02, puerto 3003): se muestra todo el catálogo y PM-03 validará el menú al registrar.'
      });
    }
  }

  useEffect(() => {
    cargarPedidos();
    cargarCatalogo();
    void cargarMenus();
    listarClientes()
      .then(lista => setClientesRegistrados(lista.filter(c => c.activo).map(c => c.nombre)))
      .catch(() => setClientesRegistrados([]));
  }, []);

  const menuDeLaFecha = useMemo(
    () => menus?.find(m => String(m.fecha).slice(0, 10) === fechaMenu && m.estado === 'PUBLICADO') ?? null,
    [menus, fechaMenu]
  );

  // Platillos que se pueden pedir: los del menú publicado que además están vendibles en PM-01.
  const platillosDisponibles = useMemo(() => {
    if (menus === null) return platillosCatalogo;
    if (!menuDeLaFecha) return [];
    const delMenu = new Set((menuDeLaFecha.platillos ?? []).map(p => Number(p.id)));
    return platillosCatalogo.filter(p => delMenu.has(p.id));
  }, [menus, menuDeLaFecha, platillosCatalogo]);

  // Al cambiar la fecha se quitan los platillos que no están en ese menú.
  useEffect(() => {
    const permitidos = new Set(platillosDisponibles.map(p => p.id));
    setPartidas(prev => {
      const validas = prev.filter(item => permitidos.has(Number(item.platillo_id)));
      if (validas.length) return validas;
      return platillosDisponibles.length
        ? [{ platillo_id: platillosDisponibles[0].id, cantidad: 1, observaciones: '' }]
        : [];
    });
  }, [platillosDisponibles]);

  const totalEstimado = useMemo(() => {
    return partidas.reduce((acc, item) => {
      const platillo = platillosCatalogo.find(p => p.id === Number(item.platillo_id));
      return acc + (platillo ? platillo.precio * Number(item.cantidad || 0) : 0);
    }, 0);
  }, [partidas, platillosCatalogo]);

  function agregarPartida() {
    const usados = new Set(partidas.map(p => Number(p.platillo_id)));
    const siguiente = platillosDisponibles.find(p => !usados.has(p.id));
    if (!siguiente) {
      setNotice({
        type: 'warn',
        text: 'Ya agregaste todos los platillos disponibles en el menú.'
      });
      return;
    }
    setPartidas(prev => [
      ...prev,
      { platillo_id: siguiente.id, cantidad: 1, observaciones: '' }
    ]);
  }

  function actualizarPartida(
    index: number,
    campo: 'platillo_id' | 'cantidad' | 'observaciones',
    valor: string | number
  ) {
    setPartidas(prev =>
      prev.map((item, i) => (i === index ? { ...item, [campo]: valor } : item))
    );
  }

  function eliminarPartida(index: number) {
    if (partidas.length === 1) return;
    setPartidas(prev => prev.filter((_, i) => i !== index));
  }

  async function handleRegistrarPedido(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);

    if (partidas.length === 0) {
      setNotice({
        type: 'error',
        text: 'Agrega al menos un platillo del menú publicado de la fecha seleccionada.'
      });
      return;
    }

    const ids = partidas.map(p => Number(p.platillo_id));
    if (new Set(ids).size !== ids.length) {
      setNotice({
        type: 'error',
        text: 'No se permiten platillos repetidos en el mismo pedido. Ajusta la cantidad en una sola fila.'
      });
      return;
    }

    if (partidas.some(p => !Number.isInteger(Number(p.cantidad)) || Number(p.cantidad) < 1)) {
      setNotice({
        type: 'error',
        text: 'Todas las cantidades deben ser números enteros mayores o iguales a 1.'
      });
      return;
    }

    const payload = {
      usuario_id: usuarioId,
      fecha_menu: fechaMenu || undefined,
      nombre_cliente: nombreCliente.trim() || 'Cliente mostrador',
      modalidad,
      canal,
      observaciones: observaciones.trim() || undefined,
      partidas: partidas.map(p => ({
        platillo_id: Number(p.platillo_id),
        cantidad: Number(p.cantidad),
        ...(p.observaciones.trim() ? { observaciones: p.observaciones.trim() } : {})
      }))
    };

    setSubmitting(true);
    try {
      const res = await authFetch(PM03_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const msg = Array.isArray(data.message)
          ? data.message.join(', ')
          : data.message || 'No se pudo registrar el pedido. Verifica el menú y la disponibilidad.';
        setNotice({ type: 'error', text: msg });
        return;
      }

      setPedidos(prev => [normalizarPedido(data), ...prev]);
      setNotice({
        type: 'ok',
        text: `Pedido ${data.folio} registrado correctamente por ${money(data.total)}.`
      });
      setNombreCliente('');
      setObservaciones('');
      setPartidas(platillosDisponibles.length ? [{ platillo_id: platillosDisponibles[0].id, cantidad: 1, observaciones: '' }] : []);
    } catch {
      setNotice({
        type: 'error',
        text: 'No fue posible conectar con el servidor de pedidos. Intenta nuevamente.'
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function cambiarEstadoPedido(id: number, nuevoEstado: EstadoPedido) {
    const usuario = getSessionUser();
    if (!usuario) {
      setNotice({ type: 'error', text: 'No hay una sesión activa.' });
      return;
    }
    let motivo: string | undefined;
    if (nuevoEstado === 'CANCELADO') {
      motivo = window.prompt('Motivo de la cancelación (obligatorio):')?.trim();
      if (!motivo || motivo.length < 3) {
        setNotice({ type: 'warn', text: 'La cancelación requiere un motivo de al menos 3 caracteres.' });
        return;
      }
    }
    try {
      const res = await authFetch(`${PM04_URL}/${id}/estado`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-usuario-id': String(usuario.id),
          'x-usuario-rol': usuario.rol
        },
        body: JSON.stringify({
          estado: A_PM04[nuevoEstado] ?? nuevoEstado,
          ...(motivo ? { motivo } : {}),
          claveIdempotencia: `fe02-${id}-${Date.now()}`
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({
          type: 'error',
          text: data.mensaje || data.message || `PM-04 rechazó el cambio (HTTP ${res.status}).`
        });
        return;
      }
      setPedidos(prev => prev.map(p => (p.id === id ? { ...p, estado: nuevoEstado } : p)));
      setNotice({
        type: 'ok',
        text: `Estado del pedido actualizado a ${nuevoEstado.replace('_', ' ')}.`
      });
    } catch {
      setNotice({
        type: 'error',
        text: 'No se pudo conectar con PM-04 (puerto 3005) para cambiar el estado.'
      });
    }
  }

  async function verDetalle(pedido: Pedido) {
    setSelected(pedido);
    try {
      const res = await authFetch(`${PM03_URL}/${pedido.id}`);
      if (!res.ok) return;
      const data = await res.json();
      setSelected(normalizarPedido({ ...pedido, ...data }));
    } catch {
      // Se conserva el resumen de la lista.
    }
  }

  const filtrados = useMemo(() => {
    return pedidos.filter(p => {
      const matchTexto = [p.folio, p.nombre_cliente || '', p.modalidad, p.canal]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase());
      const matchEstado = filtroEstado === 'TODOS' || p.estado === filtroEstado;
      return matchTexto && matchEstado;
    });
  }, [pedidos, query, filtroEstado]);

  const pendientesCount = pedidos.filter(p => p.estado === 'PENDIENTE').length;
  const preparacionCount = pedidos.filter(p => p.estado === 'EN_PREPARACION').length;
  const listosCount = pedidos.filter(
    p => p.estado === 'LISTO' || p.estado === 'ENTREGADO'
  ).length;

  return (
    <div className="fe02-wrap">
      <div className="fe02-heading">
        <div>
          <span className="fe02-eyebrow">PEDIDOS Y COCINA</span>
          <h2>Captura y seguimiento de pedidos</h2>
          <p>
            Registra órdenes del menú del día y consulta su avance desde cocina hasta entrega.
          </p>
        </div>

        <button className="fe02-secondary" onClick={cargarPedidos} disabled={loading}>
          <RefreshCw size={15} />
          {loading ? 'Actualizando...' : 'Actualizar lista'}
        </button>
      </div>

      {notice && (
        <div className={`fe02-notice ${notice.type === 'ok' ? '' : notice.type}`}>
          <span>{notice.text}</span>
          <button onClick={() => setNotice(null)} aria-label="Cerrar aviso">
            <X size={15} />
          </button>
        </div>
      )}

      {/* INDICADORES */}
      <div className="fe02-stat-grid">
        <article className="fe02-stat-card">
          <span className="fe02-stat-icon">
            <ClipboardList size={19} />
          </span>
          <div>
            <small>Pedidos registrados</small>
            <strong>{pedidos.length}</strong>
            <em>Total en turno</em>
          </div>
        </article>

        <article className="fe02-stat-card">
          <span className="fe02-stat-icon clay">
            <Clock size={19} />
          </span>
          <div>
            <small>Pendientes</small>
            <strong>{pendientesCount}</strong>
            <em>Por preparar</em>
          </div>
        </article>

        <article className="fe02-stat-card">
          <span className="fe02-stat-icon gold">
            <Utensils size={19} />
          </span>
          <div>
            <small>En preparación</small>
            <strong>{preparacionCount}</strong>
            <em>En curso en cocina</em>
          </div>
        </article>

        <article className="fe02-stat-card">
          <span className="fe02-stat-icon green">
            <CheckCircle2 size={19} />
          </span>
          <div>
            <small>Listos / Entregados</small>
            <strong>{listosCount}</strong>
            <em>Completados</em>
          </div>
        </article>
      </div>

      <div className="fe02-split">
        {/* PANEL IZQUIERDO: FORMULARIO DE CAPTURA */}
        <section className="fe02-panel">
          <div className="fe02-panel-heading">
            <div>
              <h3>Nuevo pedido</h3>
              <p>Selecciona los platillos del menú vigente y las indicaciones del cliente.</p>
            </div>
            <span className="fe02-count">Orden activa</span>
          </div>

          <form onSubmit={handleRegistrarPedido}>
            <div className="fe02-form-grid">
              <label className="fe02-field">
                Fecha del menú
                <input
                  type="date"
                  value={fechaMenu}
                  onChange={e => setFechaMenu(e.target.value)}
                />
              </label>

              <label className="fe02-field">
                Nombre del cliente (opcional)
                <input
                  type="text"
                  value={nombreCliente}
                  onChange={e => setNombreCliente(e.target.value)}
                  placeholder="Ej. Cliente mostrador"
                  list="fe02-clientes-registrados"
                />
                <datalist id="fe02-clientes-registrados">
                  {clientesRegistrados.map(nombre => (
                    <option key={nombre} value={nombre} />
                  ))}
                </datalist>
              </label>

              <label className="fe02-field">
                Modalidad
                <select
                  value={modalidad}
                  onChange={e =>
                    setModalidad(e.target.value as 'COMER_AQUI' | 'PARA_LLEVAR')
                  }
                >
                  <option value="COMER_AQUI">Comer aquí</option>
                  <option value="PARA_LLEVAR">Para llevar</option>
                </select>
              </label>

              <label className="fe02-field">
                Canal de recepción
                <select
                  value={canal}
                  onChange={e =>
                    setCanal(e.target.value as 'MOSTRADOR' | 'TELEFONO' | 'WHATSAPP')
                  }
                >
                  <option value="MOSTRADOR">Mostrador</option>
                  <option value="TELEFONO">Teléfono</option>
                  <option value="WHATSAPP">WhatsApp</option>
                </select>
              </label>
            </div>

            <label className="fe02-field">
              Observaciones generales
              <input
                type="text"
                value={observaciones}
                onChange={e => setObservaciones(e.target.value)}
                placeholder="Ej. Sin cebolla, cubiertos desechables..."
              />
            </label>

            <div className="fe02-partidas-box">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '10px'
                }}
              >
                <strong style={{ fontSize: '11px', color: '#354638' }}>
                  Platillos solicitados ({partidas.length})
                </strong>
                <button
                  type="button"
                  className="fe02-secondary"
                  style={{ padding: '6px 10px', fontSize: '11px' }}
                  onClick={agregarPartida}
                >
                  <Plus size={14} /> Agregar platillo
                </button>
              </div>

              {menus !== null && !menuDeLaFecha && (
                <p style={{ margin: '0 0 10px', fontSize: '11px', fontWeight: 700, color: '#a96040' }}>
                  No hay un menú publicado para esta fecha. Publica el menú en Administración → Menú del día
                  o elige otra fecha.
                </p>
              )}

              {partidas.map((item, idx) => (
                <div key={idx} className="fe02-partida-row">
                  <select
                    value={item.platillo_id}
                    onChange={e =>
                      actualizarPartida(idx, 'platillo_id', Number(e.target.value))
                    }
                  >
                    {platillosDisponibles.map(pl => (
                      <option key={pl.id} value={pl.id}>
                        {pl.nombre} ({money(pl.precio)})
                      </option>
                    ))}
                  </select>

                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={item.cantidad}
                    onChange={e =>
                      actualizarPartida(idx, 'cantidad', Number(e.target.value))
                    }
                    title="Cantidad"
                  />

                  <input
                    type="text"
                    value={item.observaciones}
                    onChange={e =>
                      actualizarPartida(idx, 'observaciones', e.target.value)
                    }
                    placeholder="Nota (ej. Sin hielo)"
                  />

                  <button
                    type="button"
                    className="fe02-danger-btn"
                    onClick={() => eliminarPartida(idx)}
                    disabled={partidas.length === 1}
                    title="Quitar platillo"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}

              <div className="fe02-total-bar">
                <span style={{ fontSize: '11px', color: '#747b70' }}>
                  Total del pedido:
                </span>
                <strong>{money(totalEstimado)}</strong>
              </div>
            </div>

            <button
              type="submit"
              className="fe02-primary"
              style={{ width: '100%' }}
              disabled={submitting}
            >
              <Plus size={16} />
              {submitting ? 'Registrando pedido...' : 'Registrar pedido'}
            </button>
          </form>
        </section>

        {/* PANEL DERECHO: SEGUIMIENTO DE PEDIDOS */}
        <section className="fe02-panel">
          <div className="fe02-panel-heading">
            <div>
              <h3>Seguimiento de pedidos</h3>
              <p>Consulta folios generados y actualiza su estado operativo.</p>
            </div>
            <span className="fe02-count">{filtrados.length} resultados</span>
          </div>

          <div className="fe02-toolbar">
            <label className="fe02-search">
              <Search size={16} />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Buscar por folio, cliente o canal..."
              />
            </label>

            <label className="fe02-filter">
              <Filter size={15} />
              <select
                value={filtroEstado}
                onChange={e => setFiltroEstado(e.target.value)}
              >
                <option value="TODOS">Todos los estados</option>
                <option value="PENDIENTE">Pendiente</option>
                <option value="EN_PREPARACION">En preparación</option>
                <option value="LISTO">Listo</option>
                <option value="ENTREGADO">Entregado</option>
                <option value="CANCELADO">Cancelado</option>
              </select>
            </label>
          </div>

          <div className="fe02-table-wrap">
            <table className="fe02-table">
              <thead>
                <tr>
                  <th>Folio</th>
                  <th>Cliente / Canal</th>
                  <th>Total</th>
                  <th>Estado</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map(ped => (
                  <tr key={ped.id}>
                    <td>
                      <strong className="fe02-folio">{ped.folio}</strong>
                      <small>{ped.fecha_menu}</small>
                    </td>
                    <td>
                      <strong>{ped.nombre_cliente || 'Cliente mostrador'}</strong>
                      <small>
                        {ped.modalidad.replace('_', ' ')} · {ped.canal}
                      </small>
                    </td>
                    <td className="fe02-amount">{money(ped.total)}</td>
                    <td>
                      <select
                        className={`fe02-status ${ped.estado.toLowerCase()}`}
                        style={{ border: '0', cursor: 'pointer', outline: 'none' }}
                        value={ped.estado}
                        onChange={e =>
                          void cambiarEstadoPedido(ped.id, e.target.value as EstadoPedido)
                        }
                      >
                        <option value="PENDIENTE">PENDIENTE</option>
                        <option value="EN_PREPARACION">EN PREPARACIÓN</option>
                        <option value="LISTO">LISTO</option>
                        <option value="ENTREGADO">ENTREGADO</option>
                        <option value="CANCELADO">CANCELADO</option>
                      </select>
                    </td>
                    <td>
                      <button
                        className="fe02-icon-btn"
                        onClick={() => void verDetalle(ped)}
                        title="Ver platillos del pedido"
                      >
                        <Eye size={16} />
                      </button>
                    </td>
                  </tr>
                ))}

                {!filtrados.length && (
                  <tr>
                    <td colSpan={5} className="fe02-empty">
                      No hay pedidos que coincidan con el filtro actual.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* MODAL DETALLE DE PEDIDO */}
      {selected && (
        <div className="fe02-overlay" onClick={() => setSelected(null)}>
          <section className="fe02-modal" onClick={e => e.stopPropagation()}>
            <div className="fe02-modal-head">
              <div>
                <span className="fe02-eyebrow">DETALLE DE PEDIDO</span>
                <h3>{selected.folio}</h3>
              </div>
              <button className="fe02-close" onClick={() => setSelected(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="fe02-detail-grid">
              <div>
                <small>Cliente</small>
                <strong>{selected.nombre_cliente || 'Cliente mostrador'}</strong>
              </div>
              <div>
                <small>Estado</small>
                <strong>{selected.estado.replace('_', ' ')}</strong>
              </div>
              <div>
                <small>Modalidad / Canal</small>
                <strong>
                  {selected.modalidad.replace('_', ' ')} · {selected.canal}
                </strong>
              </div>
              <div>
                <small>Fecha de menú</small>
                <strong>{selected.fecha_menu}</strong>
              </div>
            </div>

            {selected.observaciones && (
              <p style={{ fontSize: '12px', color: '#596257', marginBottom: '12px' }}>
                <b>Observaciones:</b> {selected.observaciones}
              </p>
            )}

            <div className="fe02-table-wrap">
              <table className="fe02-table">
                <thead>
                  <tr>
                    <th>Platillo</th>
                    <th>Cant.</th>
                    <th>Precio</th>
                    <th>Importe</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.partidas.map((part, i) => (
                    <tr key={i}>
                      <td>
                        <strong>{part.nombre || `Platillo #${part.platillo_id}`}</strong>
                        {part.observaciones && <small>{part.observaciones}</small>}
                      </td>
                      <td>{part.cantidad}</td>
                      <td>{money(part.precio_unitario || 0)}</td>
                      <td className="fe02-amount">{money(part.importe || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="fe02-total-bar" style={{ marginTop: '16px' }}>
              <span>Total del pedido ({selected.moneda || 'MXN'})</span>
              <strong>{money(selected.total)}</strong>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}