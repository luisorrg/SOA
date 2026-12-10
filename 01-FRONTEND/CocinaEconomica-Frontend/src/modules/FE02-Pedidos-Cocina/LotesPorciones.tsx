import { authFetch } from '../../services/api';
import { getSessionUser } from '../../services/auth.service';
import {
  hoyCompacto,
  listarPlatillosConReceta,
  normalizarCalculo,
  normalizarPreparacion,
  type PlatilloConReceta
} from '../../services/cocina.service';
import { useEffect, useState } from 'react';
import {
  Layers,
  Calculator,
  Flame,
  CheckCircle2,
  Clock,
  PackageCheck,
  X,
  RefreshCw
} from 'lucide-react';
import './fe02.css';

const PM05_URL = (import.meta.env.VITE_PM05_URL || 'http://localhost:3006/api') + '/recetas';
const PM06_URL = (import.meta.env.VITE_PM06_URL || 'http://localhost:3007/api') + '/preparaciones';

type InsumoCalculado = {
  ingredienteId: number;
  nombreIngrediente: string;
  cantidadRequeridaBase: number;
  unidadBase: string;
};

type CalculoReceta = {
  platilloId: number;
  nombrePlatillo: string;
  rendimientoBase: number;
  porcionesSolicitadas: number;
  factorEscala: number;
  insumosRequeridos: InsumoCalculado[];
};

type LotePreparacion = {
  id: number;
  referencia: string;
  platilloId: number;
  nombrePlatillo?: string;
  porciones: number;
  momento: 'INMEDIATO' | 'AL_ENTREGAR';
  estado: 'DESCONTADO' | 'PENDIENTE';
};


export default function LotesPorciones() {
  const [referencia, setReferencia] = useState(
    `LOTE-${hoyCompacto()}-${Math.floor(10 + Math.random() * 89)}`
  );
  // Quien opera es el usuario de la sesión (PM-07); IV-02 valida su rol.
  const usuarioId = getSessionUser()?.id ?? 0;
  const [platillosReceta, setPlatillosReceta] = useState<PlatilloConReceta[]>([]);
  const [platilloId, setPlatilloId] = useState(10);
  const [porciones, setPorciones] = useState(40);
  const [momento, setMomento] = useState<'INMEDIATO' | 'AL_ENTREGAR'>('INMEDIATO');

  const [calculo, setCalculo] = useState<CalculoReceta | null>(null);
  const [errorCalculo, setErrorCalculo] = useState('');
  const [calculando, setCalculando] = useState(false);

  const [lotes, setLotes] = useState<LotePreparacion[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{
    type: 'ok' | 'error' | 'warn';
    text: string;
  } | null>(null);

  async function cargarLotes() {
    try {
      const res = await authFetch(PM06_URL);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) setLotes(data.map(normalizarPreparacion));
    } catch {
      // Sin conexión activa
    }
  }

  async function calcularRendimiento() {
    setErrorCalculo('');
    setCalculo(null);
    if (porciones < 1) {
      setErrorCalculo('El número de porciones debe ser mayor o igual a 1.');
      return;
    }

    setCalculando(true);
    try {
      const res = await authFetch(
        `${PM05_URL}/platillo/${platilloId}/calcular?porciones=${porciones}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorCalculo(
          data.message ||
            'Este platillo no cuenta con receta registrada o es una bebida.'
        );
        return;
      }
      setCalculo(normalizarCalculo(data));
    } catch {
      setErrorCalculo(
        'No se pudo obtener el cálculo de ingredientes. Verifica la conexión.'
      );
    } finally {
      setCalculando(false);
    }
  }

  useEffect(() => {
    cargarLotes();
    listarPlatillosConReceta()
      .then(lista => {
        setPlatillosReceta(lista);
        // Si el platillo seleccionado no tiene receta, se elige el primero disponible.
        setPlatilloId(actual => (lista.some(p => p.id === actual) || !lista.length ? actual : lista[0].id));
      })
      .catch(() => setPlatillosReceta([]));
  }, []);

  useEffect(() => {
    calcularRendimiento();
  }, [platilloId, porciones]);

  async function handleCrearLote(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);

    const refLimpia = referencia.trim();
    if (!/^[A-Za-z0-9._:-]+$/.test(refLimpia)) {
      setNotice({
        type: 'error',
        text: 'El código de lote solo admite letras, números y los símbolos . _ - :'
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch(PM06_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referencia: refLimpia,
          usuarioId,
          platilloId: Number(platilloId),
          porciones: Number(porciones),
          momento
        })
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 409 && data.codigo === 'STOCK_INSUFICIENTE') {
        setNotice({
          type: 'error',
          text: `Inventario insuficiente para el lote ${refLimpia}. Revisa el desglose en la sección "Avisos de faltantes".`
        });
        return;
      }

      if (!res.ok) {
        const msg = Array.isArray(data.message)
          ? data.message.join(', ')
          : data.message || 'No se pudo registrar el lote.';
        setNotice({ type: 'error', text: msg });
        return;
      }

      setNotice({
        type: 'ok',
        text: `Lote ${refLimpia} (${porciones} porciones) registrado correctamente.`
      });
      setReferencia(`LOTE-${hoyCompacto()}-${Math.floor(10 + Math.random() * 89)}`);
      cargarLotes();
    } catch {
      setNotice({
        type: 'error',
        text: 'No fue posible conectar con el servicio de cocina.'
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmarDescuento(id: number) {
    setNotice(null);
    try {
      const res = await authFetch(`${PM06_URL}/${id}/descontar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuarioId })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({
          type: 'error',
          text: data.message || `No se pudo descontar el lote #${id}.`
        });
        return;
      }
      setNotice({
        type: 'ok',
        text: `Insumos del lote #${id} descontados del inventario.`
      });
      cargarLotes();
    } catch {
      setNotice({
        type: 'error',
        text: 'Error de conexión al confirmar el descuento.'
      });
    }
  }

  const totalPorciones = lotes.reduce((acc, l) => acc + Number(l.porciones || 0), 0);

  return (
    <div className="fe02-wrap">
      <div className="fe02-heading">
        <div>
          <span className="fe02-eyebrow">PRODUCCIÓN Y RENDIMIENTOS</span>
          <h2>Lotes y porciones</h2>
          <p>
            Calcula el rendimiento escalado por porción y administra los lotes de producción en cocina.
          </p>
        </div>

        <button className="fe02-secondary" onClick={cargarLotes}>
          <RefreshCw size={15} />
          Actualizar lotes
        </button>
      </div>

      {notice && (
        <div className={`fe02-notice ${notice.type === 'ok' ? '' : notice.type}`}>
          <span>{notice.text}</span>
          <button onClick={() => setNotice(null)}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* INDICADORES */}
      <div className="fe02-stat-grid">
        <article className="fe02-stat-card">
          <span className="fe02-stat-icon">
            <Layers size={19} />
          </span>
          <div>
            <small>Lotes programados</small>
            <strong>{lotes.length}</strong>
            <em>Total en jornada</em>
          </div>
        </article>

        <article className="fe02-stat-card">
          <span className="fe02-stat-icon gold">
            <Flame size={19} />
          </span>
          <div>
            <small>Porciones totales</small>
            <strong>{totalPorciones}</strong>
            <em>Unidades producidas</em>
          </div>
        </article>

        <article className="fe02-stat-card">
          <span className="fe02-stat-icon green">
            <PackageCheck size={19} />
          </span>
          <div>
            <small>Lotes descontados</small>
            <strong>{lotes.filter(l => l.estado === 'DESCONTADO').length}</strong>
            <em>Consumo aplicado</em>
          </div>
        </article>

        <article className="fe02-stat-card">
          <span className="fe02-stat-icon clay">
            <Clock size={19} />
          </span>
          <div>
            <small>Pendientes de entrega</small>
            <strong>{lotes.filter(l => l.estado === 'PENDIENTE').length}</strong>
            <em>Descuento diferido</em>
          </div>
        </article>
      </div>

      <div className="fe02-split">
        {/* CALCULADORA DE PORCIONES + ALTA DE LOTE */}
        <section className="fe02-panel">
          <div className="fe02-panel-heading">
            <div>
              <h3>Calculadora de porciones y lote</h3>
              <p>Ajusta las porciones para escalar automáticamente los ingredientes.</p>
            </div>
            <span className="fe02-count">Recetario</span>
          </div>

          <form onSubmit={handleCrearLote}>
            <div className="fe02-form-grid">
              <label className="fe02-field">
                Código del lote
                <input
                  type="text"
                  value={referencia}
                  onChange={e => setReferencia(e.target.value)}
                  required
                />
              </label>

              <label className="fe02-field">
                Cantidad de porciones
                <input
                  type="number"
                  min={1}
                  value={porciones}
                  onChange={e => setPorciones(Number(e.target.value))}
                  required
                />
              </label>

              <label className="fe02-field">
                Platillo
                <select
                  value={platilloId}
                  onChange={e => setPlatilloId(Number(e.target.value))}
                >
                  {platillosReceta.length === 0 && (
                    <option value={platilloId}>Sin recetas registradas en PM-05</option>
                  )}
                  {platillosReceta.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} (rinde {p.rendimiento})
                    </option>
                  ))}
                </select>
              </label>

              <label className="fe02-field">
                Momento de consumo
                <select
                  value={momento}
                  onChange={e =>
                    setMomento(e.target.value as 'INMEDIATO' | 'AL_ENTREGAR')
                  }
                >
                  <option value="INMEDIATO">Inmediato al registrar</option>
                  <option value="AL_ENTREGAR">Al entregar pedido</option>
                </select>
              </label>
            </div>

            <div className="fe02-partidas-box">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '10px'
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '11px',
                    fontWeight: 800,
                    color: '#354638'
                  }}
                >
                  <Calculator size={14} /> Desglose de insumos escalados
                </span>
                {calculo && (
                  <span className="fe02-count">
                    Factor {calculo.factorEscala}x (base: {calculo.rendimientoBase} porc.)
                  </span>
                )}
              </div>

              {calculando && (
                <p style={{ fontSize: '11px', color: '#858b81', margin: 0 }}>
                  Calculando insumos necesarios...
                </p>
              )}

              {errorCalculo && (
                <p style={{ fontSize: '11px', color: '#9a4538', margin: 0 }}>
                  {errorCalculo}
                </p>
              )}

              {calculo && (
                <div className="fe02-table-wrap">
                  <table className="fe02-table">
                    <thead>
                      <tr>
                        <th>Ingrediente</th>
                        <th>Cantidad requerida</th>
                        <th>Unidad</th>
                      </tr>
                    </thead>
                    <tbody>
                      {calculo.insumosRequeridos.map(ins => (
                        <tr key={ins.ingredienteId}>
                          <td>
                            <strong>{ins.nombreIngrediente}</strong>
                          </td>
                          <td className="fe02-amount">
                            {ins.cantidadRequeridaBase}
                          </td>
                          <td>{ins.unidadBase}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <button
              type="submit"
              className="fe02-primary"
              style={{ width: '100%' }}
              disabled={submitting}
            >
              <Layers size={16} />
              {submitting ? 'Registrando lote...' : 'Registrar lote de porciones'}
            </button>
          </form>
        </section>

        {/* LISTADO DE LOTES */}
        <section className="fe02-panel">
          <div className="fe02-panel-heading">
            <div>
              <h3>Control de lotes activos</h3>
              <p>Consulta las porciones producidas y confirma descuentos pendientes.</p>
            </div>
            <span className="fe02-count">{lotes.length} registros</span>
          </div>

          <div className="fe02-table-wrap">
            <table className="fe02-table">
              <thead>
                <tr>
                  <th>Referencia</th>
                  <th>Platillo</th>
                  <th>Porciones</th>
                  <th>Modalidad</th>
                  <th>Estado</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {lotes.map(l => (
                  <tr key={l.id}>
                    <td>
                      <strong className="fe02-folio">{l.referencia}</strong>
                      <small>Lote #{l.id}</small>
                    </td>
                    <td>
                      <strong>{l.nombrePlatillo || `Platillo #${l.platilloId}`}</strong>
                    </td>
                    <td className="fe02-amount">{l.porciones} porc.</td>
                    <td>{l.momento === 'INMEDIATO' ? 'Inmediato' : 'Al entregar'}</td>
                    <td>
                      <span className={`fe02-status ${l.estado.toLowerCase()}`}>
                        {l.estado}
                      </span>
                    </td>
                    <td>
                      {l.estado === 'PENDIENTE' ? (
                        <button
                          className="fe02-secondary"
                          style={{ padding: '6px 10px', fontSize: '11px' }}
                          onClick={() => confirmarDescuento(l.id)}
                        >
                          <CheckCircle2 size={14} /> Descontar
                        </button>
                      ) : (
                        <span style={{ fontSize: '10px', color: '#858b81' }}>
                          Aplicado
                        </span>
                      )}
                    </td>
                  </tr>
                ))}

                {!lotes.length && (
                  <tr>
                    <td colSpan={6} className="fe02-empty">
                      No hay lotes registrados todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}