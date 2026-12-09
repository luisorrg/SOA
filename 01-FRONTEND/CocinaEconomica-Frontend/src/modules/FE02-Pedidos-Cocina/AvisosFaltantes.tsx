import { useEffect, useState } from 'react';
import {
  calcularInsumos,
  listarPlatillosConReceta,
  obtenerExistenciasPorIngrediente,
  type PlatilloConReceta
} from '../../services/cocina.service';
import {
  AlertTriangle,
  ShieldAlert,
  SearchCheck,
  CheckCircle2,
  X
} from 'lucide-react';
import './fe02.css';

// La verificación es de solo lectura: PM-05 calcula los insumos y se comparan con
// las existencias utilizables de IV-01. No se crea ninguna preparación ni se descuenta inventario.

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


export default function AvisosFaltantes() {
  const [platilloId, setPlatilloId] = useState(10);
  const [porciones, setPorciones] = useState(40);
  const [platillos, setPlatillos] = useState<PlatilloConReceta[]>([]);
  const [verificando, setVerificando] = useState(false);

  const [alertas, setAlertas] = useState<AlertaHistorial[]>([]);

  useEffect(() => {
    listarPlatillosConReceta()
      .then(lista => {
        setPlatillos(lista);
        setPlatilloId(actual => (lista.some(p => p.id === actual) || !lista.length ? actual : lista[0].id));
      })
      .catch(() => setNotice({ type: 'warn', text: 'No se pudieron cargar las recetas de PM-05.' }));
  }, []);
  const [notice, setNotice] = useState<{
    type: 'ok' | 'error' | 'warn';
    text: string;
  } | null>(null);

  async function handleVerificarStock(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setVerificando(true);

    const platilloObj = platillos.find(p => p.id === Number(platilloId));

    try {
      const [insumos, existencias] = await Promise.all([
        calcularInsumos(Number(platilloId), Number(porciones)),
        obtenerExistenciasPorIngrediente()
      ]);

      const faltantes: FaltanteItem[] = insumos
        .map(insumo => {
          const existencia = existencias.get(Number(insumo.ingredienteId));
          const disponible = existencia?.utilizable ?? 0;
          const requerido = Number(insumo.cantidad);
          return {
            ingredienteId: Number(insumo.ingredienteId),
            ingrediente: insumo.nombreIngrediente || existencia?.ingrediente || `Ingrediente #${insumo.ingredienteId}`,
            unidad: insumo.unidad || existencia?.unidad || '',
            requerido,
            disponible,
            faltante: Number(Math.max(0, requerido - disponible).toFixed(3)),
            vencidoNoUtilizable: existencia?.vencido ?? 0
          };
        })
        .filter(item => item.faltante > 0);

      if (faltantes.length) {
        const nuevaAlerta: AlertaHistorial = {
          id: Date.now(),
          fecha: new Date().toLocaleString('es-MX'),
          platilloNombre: platilloObj?.nombre || `Platillo #${platilloId}`,
          porciones: Number(porciones),
          mensaje:
            'Inventario insuficiente para esta preparación. Los lotes vencidos no cuentan como disponibles.',
          faltantes
        };
        setAlertas(prev => [nuevaAlerta, ...prev]);
        setNotice({
          type: 'error',
          text: `Se detectaron ${faltantes.length} insumo(s) con existencias insuficientes.`
        });
        return;
      }

      setNotice({
        type: 'ok',
        text: `Hay existencias suficientes para preparar ${porciones} porciones de ${
          platilloObj?.nombre || 'este platillo'
        }.`
      });
    } catch (error) {
      setNotice({
        type: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'No se pudo verificar la disponibilidad (PM-05 / IV-01).'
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
                {platillos.length === 0 && <option value={platilloId}>Sin recetas registradas en PM-05</option>}
                {platillos.map(p => (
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