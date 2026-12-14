import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw, X } from 'lucide-react';
import {
  obtenerIngredientes,
  obtenerLotes,
  registrarAjuste,
  type AnyRow,
  type ResultadoAjuste
} from '../FE03InventarioCompras';
import { getSessionUser } from '../../../services/auth.service';
import { listarUsuarios } from '../../../services/usuarios.service';
import { normalizarRol } from '../../../services/permisos';

type Modo = 'CONTEO' | 'DIFERENCIA';

type Props = {
  onClose: () => void;
  onSaved: (resultado: ResultadoAjuste) => void;
};

const MOTIVOS = [
  'Conteo físico de inventario',
  'Corrección de captura',
  'Producto dañado o derramado',
  'Diferencia en recepción'
];

const redondear = (valor: number) => Math.round(valor * 1000) / 1000;
const nuevaLlave = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `ajuste-${Date.now()}-${Math.random().toString(36).slice(2)}`;

// Ajuste de existencias de un lote (IV-02 · POST /api/movimientos/ajustes).
// ADMIN se autoriza a sí mismo; ALMACEN debe indicar qué ADMIN lo autoriza (RN-19).
export default function AjusteInventario({ onClose, onSaved }: Props) {
  const usuario = getSessionUser();
  const esAdmin = normalizarRol(usuario?.rol) === 'ADMIN';

  const [ingredientes, setIngredientes] = useState<AnyRow[]>([]);
  const [lotes, setLotes] = useState<AnyRow[]>([]);
  const [administradores, setAdministradores] = useState<AnyRow[]>([]);
  const [ingredienteId, setIngredienteId] = useState('');
  const [loteId, setLoteId] = useState('');
  const [modo, setModo] = useState<Modo>('CONTEO');
  const [cantidad, setCantidad] = useState('');
  const [motivo, setMotivo] = useState(MOTIVOS[0]);
  const [autorizaId, setAutorizaId] = useState('');
  const [cargandoLotes, setCargandoLotes] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  // Una llave por ajuste: si se pulsa dos veces o se reintenta, IV-02 no lo duplica.
  const [llave, setLlave] = useState(nuevaLlave);

  useEffect(() => {
    obtenerIngredientes()
      .then(lista => setIngredientes([...lista].sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)))))
      .catch(err => setError(err instanceof Error ? err.message : 'No se pudo cargar el catálogo de ingredientes (IV-01).'));

    if (!esAdmin) {
      listarUsuarios()
        .then(lista => setAdministradores(lista.filter(u => normalizarRol(u.rol) === 'ADMIN' && (u.activo === true || Number(u.activo) === 1))))
        .catch(() => setAdministradores([]));
    }
  }, [esAdmin]);

  async function elegirIngrediente(valor: string) {
    setIngredienteId(valor);
    setLoteId('');
    setLotes([]);
    if (!valor) return;
    setCargandoLotes(true);
    try {
      // Incluye lotes agotados: un conteo puede encontrar producto en un lote en cero.
      setLotes(await obtenerLotes(`?ingredienteId=${valor}&incluirAgotados=true`));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los lotes (IV-01).');
    } finally {
      setCargandoLotes(false);
    }
  }

  const lote = lotes.find(item => String(item.id) === loteId);
  const saldoActual = lote ? Number(lote.saldo) : 0;
  const valor = Number(cantidad);
  const cantidadValida = cantidad.trim() !== '' && Number.isFinite(valor);

  const saldoNuevo = useMemo(() => {
    if (!lote || !cantidadValida) return null;
    return redondear(modo === 'CONTEO' ? valor : saldoActual + valor);
  }, [lote, cantidadValida, modo, valor, saldoActual]);

  const cambio = saldoNuevo === null ? null : redondear(saldoNuevo - saldoActual);

  function validar(): string | null {
    if (!lote) return 'Selecciona el ingrediente y el lote que vas a ajustar.';
    if (!cantidadValida) return 'Escribe la cantidad.';
    if (!/^-?\d+(\.\d{1,3})?$/.test(cantidad.trim())) return 'La cantidad admite máximo 3 decimales.';
    if (modo === 'CONTEO' && valor < 0) return 'La cantidad contada no puede ser negativa.';
    if (saldoNuevo !== null && saldoNuevo < 0) return `El ajuste dejaría el lote en negativo (saldo actual ${saldoActual} ${lote.unidad}).`;
    if (cambio === 0) return `El lote ya tiene ${saldoActual} ${lote.unidad}: el ajuste no cambia nada.`;
    if (motivo.trim().length < 3) return 'Escribe el motivo del ajuste.';
    if (!esAdmin && !autorizaId) return 'Selecciona al administrador que autoriza el ajuste.';
    return null;
  }

  async function guardar() {
    const problema = validar();
    if (problema) {
      setError(problema);
      return;
    }
    if (!usuario?.id || !lote) return;

    setGuardando(true);
    setError('');
    try {
      const resultado = await registrarAjuste(
        {
          usuarioId: usuario.id,
          ...(esAdmin ? {} : { autorizadoPor: Number(autorizaId) }),
          loteId: Number(lote.id),
          ...(modo === 'CONTEO' ? { saldoReal: valor } : { diferencia: valor }),
          motivo: motivo.trim()
        },
        llave
      );
      onSaved(resultado);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el ajuste.');
      // Tras un rechazo se puede corregir y reenviar como un ajuste nuevo.
      setLlave(nuevaLlave());
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="mov-modal-overlay" onClick={onClose}>
      <div className="mov-modal mov-adjust-modal" onClick={e => e.stopPropagation()}>
        <div className="mov-modal-header">
          <div>
            <span>INVENTARIO · IV-02</span>
            <h2>Registrar ajuste de existencias</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar">
            <X size={21} />
          </button>
        </div>

        <p className="mov-adjust-copy">
          Corrige la existencia de un lote cuando el conteo físico no coincide con el sistema.
          El ajuste actualiza el saldo y queda en el historial como movimiento de tipo Ajuste.
        </p>

        <div className="mov-adjust-form">
          <label>
            Ingrediente
            <select value={ingredienteId} onChange={e => void elegirIngrediente(e.target.value)}>
              <option value="">Selecciona un ingrediente</option>
              {ingredientes.map(ing => (
                <option key={ing.id} value={ing.id}>{ing.nombre}</option>
              ))}
            </select>
          </label>

          <label>
            Lote
            <select value={loteId} onChange={e => setLoteId(e.target.value)} disabled={!ingredienteId || cargandoLotes}>
              <option value="">
                {!ingredienteId ? 'Primero elige el ingrediente' : cargandoLotes ? 'Cargando lotes…' : lotes.length ? 'Selecciona un lote' : 'Sin lotes registrados'}
              </option>
              {lotes.map(item => (
                <option key={item.id} value={item.id}>
                  {item.codigo} · {Number(item.saldo)} {item.unidad} · {String(item.estado).replace('_', ' ').toLowerCase()}
                </option>
              ))}
            </select>
          </label>

          <div className="mov-adjust-wide">
            Tipo de ajuste
            <div className="mov-adjust-modes">
              <button type="button" className={modo === 'CONTEO' ? 'active' : ''} onClick={() => setModo('CONTEO')}>
                Cantidad contada
                <small>Fija la existencia real del lote</small>
              </button>
              <button type="button" className={modo === 'DIFERENCIA' ? 'active' : ''} onClick={() => setModo('DIFERENCIA')}>
                Sumar o restar
                <small>Usa un número negativo para restar</small>
              </button>
            </div>
          </div>

          <label>
            {modo === 'CONTEO' ? 'Cantidad contada' : 'Diferencia (+ / −)'}
            <input
              type="number"
              step="0.001"
              min={modo === 'CONTEO' ? 0 : undefined}
              value={cantidad}
              onChange={e => setCantidad(e.target.value)}
              placeholder={modo === 'CONTEO' ? 'Ej. 4.5' : 'Ej. -0.25'}
            />
          </label>

          <label>
            Motivo
            <input list="mov-motivos-ajuste" value={motivo} maxLength={255} onChange={e => setMotivo(e.target.value)} />
            <datalist id="mov-motivos-ajuste">
              {MOTIVOS.map(m => <option key={m} value={m} />)}
            </datalist>
          </label>

          {!esAdmin && (
            <label className="mov-adjust-wide">
              Autoriza (administrador)
              <select value={autorizaId} onChange={e => setAutorizaId(e.target.value)} disabled={!administradores.length}>
                <option value="">{administradores.length ? 'Selecciona quién autoriza' : 'Pide a un administrador que registre el ajuste'}</option>
                {administradores.map(admin => (
                  <option key={admin.id} value={admin.id}>{admin.nombre}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        {lote && (
          <div className="mov-adjust-preview">
            <div>
              <span>Saldo actual</span>
              <strong>{saldoActual} {lote.unidad}</strong>
            </div>
            <RefreshCw size={16} />
            <div>
              <span>Saldo después del ajuste</span>
              <strong>{saldoNuevo ?? '—'} {saldoNuevo !== null ? lote.unidad : ''}</strong>
            </div>
            <div>
              <span>Cambio</span>
              <strong className={cambio !== null && cambio < 0 ? 'negativo' : 'positivo'}>
                {cambio === null ? '—' : `${cambio > 0 ? '+' : ''}${cambio} ${lote.unidad}`}
              </strong>
            </div>
          </div>
        )}

        {esAdmin && <p className="mov-adjust-note">Autoriza: {usuario?.nombre} (administrador).</p>}
        {error && <div className="mov-adjust-error">{error}</div>}

        <div className="mov-modal-footer mov-adjust-actions">
          <button type="button" className="secundario" onClick={onClose}>Cancelar</button>
          <button type="button" onClick={() => void guardar()} disabled={guardando}>
            <CheckCircle2 size={15} />
            {guardando ? 'Registrando…' : 'Registrar ajuste'}
          </button>
        </div>
      </div>
    </div>
  );
}
