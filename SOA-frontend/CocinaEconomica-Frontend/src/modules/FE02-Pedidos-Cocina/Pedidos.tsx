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

const PM03_URL = 'http://127.0.0.1:3003/api/pedidos';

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

const PLATILLOS_DISPONIBLES: PlatilloCatalogo[] = [
  { id: 10, nombre: 'Tacos al pastor (orden)', precio: 85 },
  { id: 11, nombre: 'Hamburguesa sencilla', precio: 75 },
  { id: 12, nombre: 'Guisado de res con papas', precio: 90 },
  { id: 13, nombre: 'Agua de jamaica (1L)', precio: 20 },
  { id: 21, nombre: 'Refresco de cola 600ml', precio: 25 }
];

const PEDIDOS_DEMO: Pedido[] = [
  {
    id: 1,
    folio: 'P-20261205-0001',
    estado: 'PENDIENTE',
    fecha_menu: '2026-12-05',
    nombre_cliente: 'Cliente mostrador',
    modalidad: 'PARA_LLEVAR',
    canal: 'WHATSAPP',
    observaciones: 'Sin cebolla',
    partidas: [
      {
        platillo_id: 10,
        nombre: 'Tacos al pastor (orden)',
        cantidad: 2,
        precio_unitario: 85,
        importe: 170,
        observaciones: null
      },
      {
        platillo_id: 13,
        nombre: 'Agua de jamaica (1L)',
        cantidad: 2,
        precio_unitario: 20,
        importe: 40,
        observaciones: 'Sin hielo'
      }
    ],
    total: 210,
    moneda: 'MXN'
  }
];

const money = (value: number) =>
  Number(value || 0).toLocaleString('es-MX', {
    style: 'currency',
    currency: 'MXN'
  });

export default function Pedidos() {
  const [pedidos, setPedidos] = useState<Pedido[]>(PEDIDOS_DEMO);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [query, setQuery] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [selected, setSelected] = useState<Pedido | null>(null);

  const [notice, setNotice] = useState<{
    type: 'ok' | 'error' | 'warn';
    text: string;
  } | null>(null);

  const [usuarioId] = useState(2);
  const [fechaMenu, setFechaMenu] = useState('2026-12-05');
  const [nombreCliente, setNombreCliente] = useState('');
  const [modalidad, setModalidad] = useState<'COMER_AQUI' | 'PARA_LLEVAR'>('COMER_AQUI');
  const [canal, setCanal] = useState<'MOSTRADOR' | 'TELEFONO' | 'WHATSAPP'>('MOSTRADOR');
  const [observaciones, setObservaciones] = useState('');
  const [partidas, setPartidas] = useState<
    Array<{ platillo_id: number; cantidad: number; observaciones: string }>
  >([{ platillo_id: 10, cantidad: 1, observaciones: '' }]);

  async function cargarPedidos() {
    setLoading(true);
    try {
      const res = await fetch(`${PM03_URL}?limite=50`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (Array.isArray(data)) {
        setPedidos(data);
      }
    } catch {
      setNotice({
        type: 'warn',
        text: 'Mostrando pedidos locales guardados. Verifica la conexión con el servidor para sincronizar.'
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    cargarPedidos();
  }, []);

  const totalEstimado = useMemo(() => {
    return partidas.reduce((acc, item) => {
      const platillo = PLATILLOS_DISPONIBLES.find(p => p.id === Number(item.platillo_id));
      return acc + (platillo ? platillo.precio * Number(item.cantidad || 0) : 0);
    }, 0);
  }, [partidas]);

  function agregarPartida() {
    const usados = new Set(partidas.map(p => Number(p.platillo_id)));
    const siguiente = PLATILLOS_DISPONIBLES.find(p => !usados.has(p.id));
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
      const res = await fetch(PM03_URL, {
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

      setPedidos(prev => [data, ...prev]);
      setNotice({
        type: 'ok',
        text: `Pedido ${data.folio} registrado correctamente por ${money(data.total)}.`
      });
      setNombreCliente('');
      setObservaciones('');
      setPartidas([{ platillo_id: 10, cantidad: 1, observaciones: '' }]);
    } catch {
      setNotice({
        type: 'error',
        text: 'No fue posible conectar con el servidor de pedidos. Intenta nuevamente.'
      });
    } finally {
      setSubmitting(false);
    }
  }

  function cambiarEstadoPedido(id: number, nuevoEstado: EstadoPedido) {
    setPedidos(prev =>
      prev.map(p => (p.id === id ? { ...p, estado: nuevoEstado } : p))
    );
    setNotice({
      type: 'ok',
      text: `Estado del pedido actualizado a ${nuevoEstado.replace('_', ' ')}.`
    });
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
                />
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

              {partidas.map((item, idx) => (
                <div key={idx} className="fe02-partida-row">
                  <select
                    value={item.platillo_id}
                    onChange={e =>
                      actualizarPartida(idx, 'platillo_id', Number(e.target.value))
                    }
                  >
                    {PLATILLOS_DISPONIBLES.map(pl => (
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
                          cambiarEstadoPedido(ped.id, e.target.value as EstadoPedido)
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
                        onClick={() => setSelected(ped)}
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