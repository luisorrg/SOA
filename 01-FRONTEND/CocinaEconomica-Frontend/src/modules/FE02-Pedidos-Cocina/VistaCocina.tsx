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
  Flame,
  Calculator,
  AlertTriangle,
  CheckCircle2,
  PackageCheck,
  Clock,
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

type FaltanteItem = {
  ingredienteId: number;
  ingrediente: string;
  unidad: string;
  requerido: number;
  disponible: number;
  faltante: number;
  vencidoNoUtilizable?: number;
};

type RegistroPreparacion = {
  id: number;
  referencia: string;
  platilloId: number;
  nombrePlatillo?: string;
  porciones: number;
  momento: 'INMEDIATO' | 'AL_ENTREGAR';
  estado: 'DESCONTADO' | 'PENDIENTE';
  fecha?: string;
};


export default function VistaCocina() {
  const [referencia, setReferencia] = useState(
    `LOT-${hoyCompacto()}-${Math.floor(10 + Math.random() * 89)}`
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

  const [lotes, setLotes] = useState<RegistroPreparacion[]>([]);
  const [faltantesError, setFaltantesError] = useState<{
    message: string;
    faltantes: FaltanteItem[];
  } | null>(null);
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

  async function calcularInsumos() {
    setErrorCalculo('');
    setCalculo(null);
    if (porciones < 1) {
      setErrorCalculo('Las porciones deben ser mayores a 0.');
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
            'Este platillo no tiene receta asociada o es una bebida de venta directa.'
        );
        return;
      }

      setCalculo(normalizarCalculo(data));
    } catch {
      setErrorCalculo(
        'No se pudo obtener el cálculo de ingredientes. Verifica la conexión con cocina.'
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
    calcularInsumos();
  }, [platilloId, porciones]);

  async function handleRegistrarLote(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setFaltantesError(null);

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
        setFaltantesError({
          message:
            data.message ||
            'Inventario insuficiente: no se descontaron ingredientes del almacén.',
          faltantes: Array.isArray(data.faltantes) ? data.faltantes : []
        });
        return;
      }

      if (!res.ok) {
        const msg = Array.isArray(data.message)
          ? data.message.join(', ')
          : data.message || 'No se pudo registrar el lote de preparación.';
        setNotice({ type: 'error', text: msg });
        return;
      }

      setNotice({
        type: 'ok',
        text: data.yaRegistrada
          ? `El lote ${refLimpia} ya estaba registrado previamente.`
          : `Lote ${refLimpia} registrado (${
              momento === 'INMEDIATO'
                ? 'insumos descontados del inventario'
                : 'pendiente de descuento al entregar'
            }).`
      });

      setReferencia(`LOT-${hoyCompacto()}-${Math.floor(10 + Math.random() * 89)}`);
      cargarLotes();
    } catch {
      setNotice({
        type: 'error',
        text: 'No fue posible conectar con el servicio de cocina. Intenta nuevamente.'
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDescontarPendiente(id: number) {
    setNotice(null);
    setFaltantesError(null);
    try {
      const res = await authFetch(`${PM06_URL}/${id}/descontar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuarioId })
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 409 && data.codigo === 'STOCK_INSUFICIENTE') {
        setFaltantesError({
          message: data.message || 'Inventario insuficiente al intentar descontar.',
          faltantes: data.faltantes || []
        });
        return;
      }

      if (!res.ok) {
        setNotice({
          type: 'error',
          text: data.message || `No se pudo confirmar el descuento del lote #${id}.`
        });
        return;
      }

      setNotice({
        type: 'ok',
        text: `Descuento de inventario confirmado para el lote #${id}.`
      });
      cargarLotes();
    } catch {
      setNotice({
        type: 'error',
        text: 'Error de conexión al confirmar el descuento en inventario.'
      });
    }
  }

  return (
    <div className="fe02-wrap">
      <div className="fe02-heading">
        <div>
          <span className="fe02-eyebrow">COCINA Y PRODUCCIÓN</span>
          <h2>Vista de cocina y lotes de preparación</h2>
          <p>
            Calcula los insumos necesarios por porción y registra la producción diaria en almacén.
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
            <Flame size={19} />
          </span>
          <div>
            <small>Lotes registrados</small>
            <strong>{lotes.length}</strong>
            <em>Producción del día</em>
          </div>
        </article>

        <article className="fe02-stat-card">
          <span className="fe02-stat-icon green">
            <PackageCheck size={19} />
          </span>
          <div>
            <small>Descontados</small>
            <strong>{lotes.filter(l => l.estado === 'DESCONTADO').length}</strong>
            <em>Inventario actualizado</em>
          </div>
        </article>

        <article className="fe02-stat-card">
          <span className="fe02-stat-icon gold">
            <Clock size={19} />
          </span>
          <div>
            <small>Pendientes de descuento</small>
            <strong>{lotes.filter(l => l.estado === 'PENDIENTE').length}</strong>
            <em>Modalidad al entregar</em>
          </div>
        </article>

        <article className="fe02-stat-card">
          <span className="fe02-stat-icon clay">
            <AlertTriangle size={19} />
          </span>
          <div>
            <small>Alertas de faltantes</small>
            <strong>{faltantesError ? faltantesError.faltantes.length : 0}</strong>
            <em>Insumos insuficientes</em>
          </div>
        </article>
      </div>

      <div className="fe02-split">
        {/* PANEL IZQUIERDO: REGISTRO DE LOTE Y CÁLCULO DE RECETA */}
        <section className="fe02-panel">
          <div className="fe02-panel-heading">
            <div>
              <h3>Registrar lote de preparación</h3>
              <p>Verifica los ingredientes requeridos antes de confirmar la producción.</p>
            </div>
            <span className="fe02-count">Receta y consumo</span>
          </div>

          <form onSubmit={handleRegistrarLote}>
            <div className="fe02-form-grid">
              <label className="fe02-field">
                Código o referencia del lote
                <input
                  type="text"
                  value={referencia}
                  onChange={e => setReferencia(e.target.value)}
                  placeholder="Ej. LOT-20261205-01"
                  required
                />
              </label>

              <label className="fe02-field">
                Porciones a preparar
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
                Momento de descuento
                <select
                  value={momento}
                  onChange={e =>
                    setMomento(e.target.value as 'INMEDIATO' | 'AL_ENTREGAR')
                  }
                >
                  <option value="INMEDIATO">Inmediato (al registrar)</option>
                  <option value="AL_ENTREGAR">Al entregar (diferido)</option>
                </select>
              </label>
            </div>

            {/* VISTA PREVIA DE INSUMOS ESCALADOS */}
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
                  <Calculator size={14} /> Insumos calculados por porción
                </span>
                {calculo && (
                  <span className="fe02-count">
                    Escala: {calculo.factorEscala}x (base {calculo.rendimientoBase} porc.)
                  </span>
                )}
              </div>

              {calculando && (
                <p style={{ fontSize: '11px', color: '#858b81', margin: 0 }}>
                  Calculando rendimiento de receta...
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
              <Flame size={16} />
              {submitting ? 'Procesando lote...' : 'Confirmar lote de preparación'}
            </button>
          </form>

          {/* ALERTA ROJA DETALLADA DE FALTANTES */}
          {faltantesError && (
            <div className="fe02-faltantes-card">
              <div className="fe02-faltantes-head">
                <AlertTriangle size={18} />
                <h4>Inventario insuficiente para preparar este lote</h4>
              </div>
              <p>{faltantesError.message}</p>

              {faltantesError.faltantes.length > 0 && (
                <div className="fe02-table-wrap">
                  <table className="fe02-table">
                    <thead>
                      <tr>
                        <th>Insumo</th>
                        <th>Requerido</th>
                        <th>Disponible</th>
                        <th>Faltante</th>
                        <th>Vencido</th>
                      </tr>
                    </thead>
                    <tbody>
                      {faltantesError.faltantes.map(f => (
                        <tr key={f.ingredienteId}>
                          <td>
                            <strong>{f.ingrediente}</strong>
                          </td>
                          <td>
                            {f.requerido} {f.unidad}
                          </td>
                          <td>
                            {f.disponible} {f.unidad}
                          </td>
                          <td style={{ color: '#9a4538', fontWeight: 800 }}>
                            -{f.faltante} {f.unidad}
                          </td>
                          <td>
                            {f.vencidoNoUtilizable ?? 0} {f.unidad}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>

        {/* PANEL DERECHO: HISTORIAL DE LOTES DE COCINA */}
        <section className="fe02-panel">
          <div className="fe02-panel-heading">
            <div>
              <h3>Historial de preparación</h3>
              <p>Lotes registrados y descuentos pendientes de confirmar.</p>
            </div>
            <span className="fe02-count">{lotes.length} lotes</span>
          </div>

          <div className="fe02-table-wrap">
            <table className="fe02-table">
              <thead>
                <tr>
                  <th>Referencia</th>
                  <th>Platillo</th>
                  <th>Porciones</th>
                  <th>Momento</th>
                  <th>Estado</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {lotes.map(lote => (
                  <tr key={lote.id}>
                    <td>
                      <strong className="fe02-folio">{lote.referencia}</strong>
                      <small>Registro #{lote.id}</small>
                    </td>
                    <td>
                      <strong>
                        {lote.nombrePlatillo || `Platillo #${lote.platilloId}`}
                      </strong>
                    </td>
                    <td className="fe02-amount">{lote.porciones} porc.</td>
                    <td>{lote.momento === 'INMEDIATO' ? 'Inmediato' : 'Al entregar'}</td>
                    <td>
                      <span className={`fe02-status ${lote.estado.toLowerCase()}`}>
                        {lote.estado}
                      </span>
                    </td>
                    <td>
                      {lote.estado === 'PENDIENTE' ? (
                        <button
                          className="fe02-secondary"
                          style={{ padding: '6px 10px', fontSize: '11px' }}
                          onClick={() => handleDescontarPendiente(lote.id)}
                        >
                          <CheckCircle2 size={14} /> Descontar
                        </button>
                      ) : (
                        <span style={{ fontSize: '10px', color: '#858b81' }}>
                          Completado
                        </span>
                      )}
                    </td>
                  </tr>
                ))}

                {!lotes.length && (
                  <tr>
                    <td colSpan={6} className="fe02-empty">
                      Aún no hay lotes de preparación registrados en esta jornada.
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