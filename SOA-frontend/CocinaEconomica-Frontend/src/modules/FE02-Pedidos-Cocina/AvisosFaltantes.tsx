import { useState } from 'react';
import {
  AlertTriangle,
  ShieldAlert,
  SearchCheck,
  CheckCircle2,
  X
} from 'lucide-react';
import './fe02.css';

const PM06_URL = 'http://localhost:3006/api/preparaciones';

type FaltanteItem = {
  ingredienteId: number;
  ingrediente: string;
  unidad: string;
  requerido: number;
  disponible: number;
  faltante: number;
  vencidoNoUtilizable?: number;
};

type AlertaHistorial = {
  id: number;
  fecha: string;
  platilloNombre: string;
  porciones: number;
  mensaje: string;
  faltantes: FaltanteItem[];
};

const PLATILLOS_PRUEBA = [
  { id: 10, nombre: 'Tacos al pastor (rinde 40)' },
  { id: 11, nombre: 'Hamburguesa sencilla (rinde 30)' },
  { id: 1, nombre: 'Guisado de Res con Papas (rinde 4)' }
];

const ALERTAS_INICIALES: AlertaHistorial[] = [
  {
    id: 1,
    fecha: '2026-12-05 20:30',
    platilloNombre: 'Hamburguesa sencilla',
    porciones: 30,
    mensaje:
      'Inventario insuficiente: no se descontó nada del almacén. Los lotes vencidos no cuentan como disponibles.',
    faltantes: [
      {
        ingredienteId: 13,
        ingrediente: 'Queso amarillo',
        unidad: 'kg',
        requerido: 1.5,
        disponible: 1.2,
        faltante: 0.3,
        vencidoNoUtilizable: 0.5
      }
    ]
  }
];

export default function AvisosFaltantes() {
  const [platilloId, setPlatilloId] = useState(10);
  const [porciones, setPorciones] = useState(40);
  const [usuarioId] = useState(3);
  const [verificando, setVerificando] = useState(false);

  const [alertas, setAlertas] = useState<AlertaHistorial[]>(ALERTAS_INICIALES);
  const [notice, setNotice] = useState<{
    type: 'ok' | 'error' | 'warn';
    text: string;
  } | null>(null);

  async function handleVerificarStock(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setVerificando(true);

    const platilloObj = PLATILLOS_PRUEBA.find(p => p.id === Number(platilloId));
    const refUnica = `CHK-${Date.now()}`;

    try {
      const res = await fetch(PM06_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referencia: refUnica,
          usuarioId,
          platilloId: Number(platilloId),
          porciones: Number(porciones),
          momento: 'INMEDIATO'
        })
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 409 && data.codigo === 'STOCK_INSUFICIENTE') {
        const nuevaAlerta: AlertaHistorial = {
          id: Date.now(),
          fecha: new Date().toLocaleString('es-MX'),
          platilloNombre: platilloObj?.nombre || `Platillo #${platilloId}`,
          porciones: Number(porciones),
          mensaje:
            data.message ||
            'Inventario insuficiente: no se descontó nada del almacén.',
          faltantes: Array.isArray(data.faltantes) ? data.faltantes : []
        };
        setAlertas(prev => [nuevaAlerta, ...prev]);
        setNotice({
          type: 'error',
          text: `Se detectaron ${nuevaAlerta.faltantes.length} insumo(s) con existencias insuficientes.`
        });
        return;
      }

      if (!res.ok) {
        setNotice({
          type: 'error',
          text: data.message || 'No se pudo verificar la disponibilidad en inventario.'
        });
        return;
      }

      setNotice({
        type: 'ok',
        text: `Hay existencias suficientes para preparar ${porciones} porciones de ${
          platilloObj?.nombre || 'este platillo'
        }.`
      });
    } catch {
      setNotice({
        type: 'warn',
        text: 'No se pudo conectar con el servicio de inventario. Mostrando alertas registradas.'
      });
    } finally {
      setVerificando(false);
    }
  }

  const totalInsumosFaltantes = alertas.reduce(
    (acc, a) => acc + a.faltantes.length,
    0
  );

  return (
    <div className="fe02-wrap">
      <div className="fe02-heading">
        <div>
          <span className="fe02-eyebrow">CONTROL DE INSUMOS EN COCINA</span>
          <h2>Avisos de faltantes</h2>
          <p>
            Consulta los insumos insuficientes detectados al programar preparaciones y los lotes vencidos no utilizables.
          </p>
        </div>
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
          <span className="fe02-stat-icon clay">
            <ShieldAlert size={19} />
          </span>
          <div>
            <small>Alertas activas</small>
            <strong>{alertas.length}</strong>
            <em>Lotes detenidos por stock</em>
          </div>
        </article>

        <article className="fe02-stat-card">
          <span className="fe02-stat-icon gold">
            <AlertTriangle size={19} />
          </span>
          <div>
            <small>Insumos con faltante</small>
            <strong>{totalInsumosFaltantes}</strong>
            <em>Requieren reposición</em>
          </div>
        </article>

        <article className="fe02-stat-card">
          <span className="fe02-stat-icon green">
            <CheckCircle2 size={19} />
          </span>
          <div>
            <small>Integridad de almacén</small>
            <strong>Protegido</strong>
            <em>Sin descuentos parciales</em>
          </div>
        </article>

        <article className="fe02-stat-card">
          <span className="fe02-stat-icon">
            <SearchCheck size={19} />
          </span>
          <div>
            <small>Control de caducidad</small>
            <strong>Activo</strong>
            <em>Excluye lotes vencidos</em>
          </div>
        </article>
      </div>

      <div className="fe02-split">
        {/* PANEL IZQUIERDO: VERIFICADOR DE DISPONIBILIDAD */}
        <section className="fe02-panel">
          <div className="fe02-panel-heading">
            <div>
              <h3>Verificar disponibilidad de lote</h3>
              <p>Comprueba si el almacén cubre las porciones requeridas antes de cocinar.</p>
            </div>
            <span className="fe02-count">Verificación</span>
          </div>

          <form onSubmit={handleVerificarStock}>
            <label className="fe02-field">
              Platillo a producir
              <select
                value={platilloId}
                onChange={e => setPlatilloId(Number(e.target.value))}
              >
                {PLATILLOS_PRUEBA.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </label>

            <label className="fe02-field">
              Porciones requeridas
              <input
                type="number"
                min={1}
                value={porciones}
                onChange={e => setPorciones(Number(e.target.value))}
                required
              />
            </label>

            <button
              type="submit"
              className="fe02-primary"
              style={{ width: '100%', marginTop: '8px' }}
              disabled={verificando}
            >
              <SearchCheck size={16} />
              {verificando ? 'Consultando inventario...' : 'Validar existencias'}
            </button>
          </form>
        </section>

        {/* PANEL DERECHO: BITÁCORA DE FALTANTES */}
        <section className="fe02-panel">
          <div className="fe02-panel-heading">
            <div>
              <h3>Detalle de insumos faltantes</h3>
              <p>Desglose de ingredientes insuficientes para completar la producción.</p>
            </div>
            <span className="fe02-count">{alertas.length} alertas</span>
          </div>

          {alertas.map(alerta => (
            <div
              key={alerta.id}
              className="fe02-faltantes-card"
              style={{ marginTop: 0, marginBottom: '14px' }}
            >
              <div
                className="fe02-faltantes-head"
                style={{ justifyContent: 'space-between' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle size={17} />
                  <h4>
                    {alerta.platilloNombre} ({alerta.porciones} porc.)
                  </h4>
                </div>
                <span style={{ fontSize: '10px', color: '#8c4b40' }}>{alerta.fecha}</span>
              </div>

              <p>{alerta.mensaje}</p>

              <div className="fe02-table-wrap">
                <table className="fe02-table">
                  <thead>
                    <tr>
                      <th>Ingrediente</th>
                      <th>Requerido</th>
                      <th>Disponible</th>
                      <th>Faltante</th>
                      <th>Vencido</th>
                    </tr>
                  </thead>
                  <tbody>
                    {alerta.faltantes.map((f, idx) => (
                      <tr key={idx}>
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
            </div>
          ))}

          {!alertas.length && (
            <p className="fe02-empty">No se han registrado alertas de faltantes.</p>
          )}
        </section>
      </div>
    </div>
  );
}