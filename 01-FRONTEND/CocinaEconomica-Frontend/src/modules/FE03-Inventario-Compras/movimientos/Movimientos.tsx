
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  ArrowDownToLine,
  ArrowUpFromLine,
  RefreshCw,
  ArrowLeftRight,
  CalendarDays,
  Package,
  Eye,
  X,
  Filter,
  ChevronDown,
  Clock,
  UserRound,
  FileText,
  Boxes,
  SlidersHorizontal,
  CheckCircle2,
} from 'lucide-react';

import './movimientos.css';
import { obtenerMovimientos, type AnyRow, type ResultadoAjuste } from '../FE03InventarioCompras';
import AjusteInventario from './AjusteInventario';
import { getSessionUser } from '../../../services/auth.service';
import { puede } from '../../../services/permisos';

type TipoMovimiento = 'Entrada' | 'Salida' | 'Ajuste';

interface Movimiento {
  id: number;
  folio: string;
  fecha: string;
  hora: string;
  ingrediente: string;
  lote: string;
  tipo: TipoMovimiento;
  cantidad: number;
  /** Cambio con signo (los ajustes pueden subir o bajar el saldo). */
  delta: number;
  unidad: string;
  usuario: string;
  motivo: string;
  observaciones: string;
}

// Datos reales: kardex de IV-02 (GET /api/movimientos).
const MOTIVO_POR_TIPO: Record<string, string> = {
  ENTRADA: 'Entrada de mercancía',
  CONSUMO: 'Consumo en producción',
  MERMA: 'Merma',
  CADUCIDAD: 'Baja por caducidad',
  AJUSTE: 'Ajuste de inventario',
};

const ORIGEN: Record<string, string> = {
  INVENTARIO_INICIAL: 'Inventario inicial',
  RECEPCION: 'Recepción de compra',
  PREPARACION_LOTE: 'Preparación por lote',
  PREPARACION_PEDIDO: 'Preparación de pedido',
  VENTA: 'Venta',
  CONTEO: 'Conteo físico',
};

function aMovimiento(fila: AnyRow): Movimiento {
  const fecha = new Date(String(fila.fecha ?? ''));
  const valida = !Number.isNaN(fecha.getTime());
  const dos = (n: number) => String(n).padStart(2, '0');
  const tipoApi = String(fila.tipo ?? '');
  const tipo: TipoMovimiento =
    tipoApi === 'ENTRADA' ? 'Entrada' : tipoApi === 'AJUSTE' ? 'Ajuste' : 'Salida';
  const origen = ORIGEN[String(fila.origenTipo)] ?? String(fila.origenTipo ?? '');
  return {
    id: Number(fila.id),
    folio: `MOV-${String(fila.id).padStart(6, '0')}`,
    fecha: valida ? `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}` : '',
    hora: valida ? `${dos(fecha.getHours())}:${dos(fecha.getMinutes())}` : '',
    ingrediente: String(fila.ingrediente ?? `Ingrediente #${fila.ingredienteId}`),
    lote: String(fila.loteCodigo || `LOTE-${fila.loteId}`),
    tipo,
    cantidad: Math.abs(Number(fila.cantidad ?? 0)),
    delta: Number(fila.cantidad ?? 0),
    unidad: String(fila.unidad ?? ''),
    usuario: String(fila.usuario ?? `Usuario #${fila.usuarioId}`),
    motivo: fila.motivo ? String(fila.motivo) : MOTIVO_POR_TIPO[tipoApi] ?? tipoApi,
    observaciones:
      `${MOTIVO_POR_TIPO[tipoApi] ?? tipoApi} · ${origen} ${fila.origenId ?? ''} · ` +
      `saldo ${fila.saldoAnterior} → ${fila.saldoNuevo} ${fila.unidad ?? ''}` +
      (fila.autorizadoPorNombre ? ` · autorizó ${fila.autorizadoPorNombre}` : ''),
  };
}

const formatearFecha = (fecha: string) =>
  new Date(`${fecha}T00:00:00`).toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

function Movimientos() {
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');

  const cargarMovimientos = useCallback(async () => {
    setCargando(true);
    setErrorCarga('');
    try {
      const filas = await obtenerMovimientos('?limite=200');
      setMovimientos(filas.map(aMovimiento));
    } catch (error) {
      setErrorCarga(error instanceof Error ? error.message : 'No se pudo consultar IV-02.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarMovimientos();
  }, [cargarMovimientos]);
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('Todos');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [seleccionado, setSeleccionado] = useState<Movimiento | null>(null);
  const [mostrarAjuste, setMostrarAjuste] = useState(false);
  const [aviso, setAviso] = useState('');
  const puedeAjustar = puede('inventario.ajustar', getSessionUser()?.rol);

  async function alRegistrarAjuste(resultado: ResultadoAjuste) {
    setMostrarAjuste(false);
    const m = resultado.movimiento;
    setAviso(
      `Ajuste MOV-${String(resultado.movimientoId).padStart(6, '0')} registrado en el lote ${m.loteCodigo}: ` +
      `${Number(m.saldoAnterior)} → ${Number(m.saldoNuevo)} ${m.unidad}.`
    );
    setFiltroTipo('Todos');
    await cargarMovimientos();
  }

  const movimientosFiltrados = useMemo(() => {
    return movimientos.filter(movimiento => {
      const texto = busqueda.toLowerCase();

      const coincideBusqueda =
        movimiento.folio.toLowerCase().includes(texto) ||
        movimiento.ingrediente.toLowerCase().includes(texto) ||
        movimiento.lote.toLowerCase().includes(texto) ||
        movimiento.usuario.toLowerCase().includes(texto);

      const coincideTipo =
        filtroTipo === 'Todos' || movimiento.tipo === filtroTipo;

      const coincideFechaInicio =
        !fechaInicio || movimiento.fecha >= fechaInicio;

      const coincideFechaFin =
        !fechaFin || movimiento.fecha <= fechaFin;

      return (
        coincideBusqueda &&
        coincideTipo &&
        coincideFechaInicio &&
        coincideFechaFin
      );
    });
  }, [movimientos, busqueda, filtroTipo, fechaInicio, fechaFin]);

  const estadisticas = useMemo(() => ({
    total: movimientosFiltrados.length,
    entradas: movimientosFiltrados.filter(m => m.tipo === 'Entrada').length,
    salidas: movimientosFiltrados.filter(m => m.tipo === 'Salida').length,
    ajustes: movimientosFiltrados.filter(m => m.tipo === 'Ajuste').length,
  }), [movimientosFiltrados]);

  const limpiarFiltros = () => {
    setBusqueda('');
    setFiltroTipo('Todos');
    setFechaInicio('');
    setFechaFin('');
  };

  const iconoTipo = (tipo: TipoMovimiento) => {
    if (tipo === 'Entrada') return <ArrowDownToLine size={16} />;
    if (tipo === 'Salida') return <ArrowUpFromLine size={16} />;
    return <RefreshCw size={16} />;
  };

  const claseTipo = (tipo: TipoMovimiento) => {
    if (tipo === 'Entrada') return 'mov-tipo-entrada';
    if (tipo === 'Salida') return 'mov-tipo-salida';
    return 'mov-tipo-ajuste';
  };

  return (
    <div className="mov-page">

      {/* ENCABEZADO */}
      <header className="mov-header">
        <div>
          <div className="mov-breadcrumb">
            Inventario y compras <span>/</span> Movimientos
          </div>

          <h1>Movimientos de inventario</h1>

          <p>
            Consulta y supervisa las entradas, salidas y ajustes
            realizados en el inventario.
          </p>

          <div className="mov-title-line" />
        </div>

        <div className="mov-header-actions">
          {puedeAjustar && (
            <button type="button" className="mov-adjust-btn" onClick={() => setMostrarAjuste(true)}>
              <SlidersHorizontal size={16} />
              Registrar ajuste
            </button>
          )}
          <div className="mov-header-icon">
            <ArrowLeftRight size={27} />
          </div>
        </div>
      </header>

      {aviso && (
        <div className="mov-adjust-notice">
          <CheckCircle2 size={17} />
          <span>{aviso}</span>
          <button type="button" onClick={() => setAviso('')} aria-label="Cerrar aviso"><X size={15} /></button>
        </div>
      )}

      {mostrarAjuste && (
        <AjusteInventario onClose={() => setMostrarAjuste(false)} onSaved={r => void alRegistrarAjuste(r)} />
      )}

      {/* TARJETAS DE RESUMEN */}
      <section className="mov-stats">

        <article className="mov-stat-card">
          <div className="mov-stat-icon total">
            <Boxes size={21} />
          </div>
          <div>
            <span>Total de movimientos</span>
            <strong>{estadisticas.total}</strong>
            <small>Registros encontrados</small>
          </div>
        </article>

        <article className="mov-stat-card">
          <div className="mov-stat-icon entrada">
            <ArrowDownToLine size={21} />
          </div>
          <div>
            <span>Entradas</span>
            <strong>{estadisticas.entradas}</strong>
            <small>Ingresos de mercancía</small>
          </div>
        </article>

        <article className="mov-stat-card">
          <div className="mov-stat-icon salida">
            <ArrowUpFromLine size={21} />
          </div>
          <div>
            <span>Salidas</span>
            <strong>{estadisticas.salidas}</strong>
            <small>Consumo de inventario</small>
          </div>
        </article>

        <article className="mov-stat-card">
          <div className="mov-stat-icon ajuste">
            <RefreshCw size={21} />
          </div>
          <div>
            <span>Ajustes</span>
            <strong>{estadisticas.ajustes}</strong>
            <small>Correcciones registradas</small>
          </div>
        </article>

      </section>

      {/* INFORMACIÓN */}
      <div className="mov-info-banner">
        <div className="mov-info-icon">
          <Clock size={19} />
        </div>
        <div>
          <strong>Historial de movimientos</strong>
          <p>
            Consulta la trazabilidad de los ingredientes y revisa
            quién realizó cada operación.
          </p>
        </div>
      </div>

      {/* CONTENIDO PRINCIPAL */}
      <section className="mov-table-section">

        <div className="mov-section-heading">
          <div>
            <h2>Historial de movimientos</h2>
            <p>Registro de operaciones del inventario.</p>
          </div>

          <span className="mov-count">
            {movimientosFiltrados.length} registros
          </span>
        </div>

        {/* FILTROS */}
        <div className="mov-filters">

          <div className="mov-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Buscar folio, ingrediente, lote o usuario..."
              value={busqueda}
              onChange={e => setBusqueda(e.target.value)}
            />
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                aria-label="Limpiar búsqueda"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="mov-select-wrapper">
            <Filter size={16} />
            <select
              value={filtroTipo}
              onChange={e => setFiltroTipo(e.target.value)}
            >
              <option value="Todos">Todos los tipos</option>
              <option value="Entrada">Entradas</option>
              <option value="Salida">Salidas</option>
              <option value="Ajuste">Ajustes</option>
            </select>
            <ChevronDown size={15} />
          </div>

          <div className="mov-date-filter">
            <CalendarDays size={16} />
            <input
              type="date"
              aria-label="Fecha inicial"
              value={fechaInicio}
              onChange={e => setFechaInicio(e.target.value)}
            />
          </div>

          <div className="mov-date-filter">
            <CalendarDays size={16} />
            <input
              type="date"
              aria-label="Fecha final"
              value={fechaFin}
              onChange={e => setFechaFin(e.target.value)}
            />
          </div>

          <button
            className="mov-clear-btn"
            type="button"
            onClick={limpiarFiltros}
          >
            Limpiar
          </button>

        </div>

        {/* TABLA */}
        <div className="mov-table-container">
          <table className="mov-table">
            <thead>
              <tr>
                <th>FOLIO</th>
                <th>FECHA Y HORA</th>
                <th>INGREDIENTE</th>
                <th>TIPO</th>
                <th>CANTIDAD</th>
                <th>LOTE</th>
                <th>RESPONSABLE</th>
                <th>DETALLES</th>
              </tr>
            </thead>

            <tbody>
              {movimientosFiltrados.map(movimiento => (
                <tr key={movimiento.id}>
                  <td>
                    <span className="mov-folio">
                      {movimiento.folio}
                    </span>
                  </td>

                  <td>
                    <div className="mov-date-cell">
                      <strong>{formatearFecha(movimiento.fecha)}</strong>
                      <span>{movimiento.hora} h</span>
                    </div>
                  </td>

                  <td>
                    <div className="mov-product-cell">
                      <div className="mov-product-icon">
                        <Package size={17} />
                      </div>
                      <strong>{movimiento.ingrediente}</strong>
                    </div>
                  </td>

                  <td>
                    <span className={`mov-type ${claseTipo(movimiento.tipo)}`}>
                      {iconoTipo(movimiento.tipo)}
                      {movimiento.tipo}
                    </span>
                  </td>

                  <td>
                    <strong className="mov-quantity">
                      {movimiento.delta >= 0 ? '+' : '−'}
                      {movimiento.cantidad} {movimiento.unidad}
                    </strong>
                  </td>

                  <td>
                    <span className="mov-lot">{movimiento.lote}</span>
                  </td>

                  <td>
                    <div className="mov-user-cell">
                      <UserRound size={15} />
                      <span>{movimiento.usuario}</span>
                    </div>
                  </td>

                  <td>
                    <button
                      className="mov-detail-btn"
                      type="button"
                      title="Consultar detalles"
                      onClick={() => setSeleccionado(movimiento)}
                    >
                      <Eye size={17} />
                    </button>
                  </td>
                </tr>
              ))}

              {movimientosFiltrados.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    <div className="mov-empty">
                      <ArrowLeftRight size={35} />
                      <strong>
                        {cargando ? 'Cargando movimientos…' : errorCarga ? 'No se pudo consultar IV-02' : 'No se encontraron movimientos'}
                      </strong>
                      <span>{errorCarga || 'Modifica los filtros para consultar otros registros.'}</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mov-table-footer">
          <span>
            Mostrando {movimientosFiltrados.length} de {movimientos.length} movimientos
          </span>
          <span>
            {cargando ? 'Cargando…' : errorCarga ? `Error: ${errorCarga}` : 'Datos en tiempo real · IV-02 (últimos 200)'}
          </span>
        </div>

      </section>

      {/* MODAL DE DETALLES */}
      {seleccionado && (
        <div
          className="mov-modal-overlay"
          onClick={() => setSeleccionado(null)}
        >
          <div
            className="mov-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="mov-modal-header">
              <div>
                <span>INFORMACIÓN DEL REGISTRO</span>
                <h2>Detalle del movimiento</h2>
              </div>

              <button
                type="button"
                onClick={() => setSeleccionado(null)}
                aria-label="Cerrar"
              >
                <X size={21} />
              </button>
            </div>

            <div className="mov-modal-folio">
              <div className="mov-modal-folio-icon">
                {iconoTipo(seleccionado.tipo)}
              </div>
              <div>
                <strong>{seleccionado.folio}</strong>
                <span>{seleccionado.ingrediente}</span>
              </div>
              <span className={`mov-type ${claseTipo(seleccionado.tipo)}`}>
                {seleccionado.tipo}
              </span>
            </div>

            <div className="mov-detail-grid">
              <div>
                <span>Fecha</span>
                <strong>{formatearFecha(seleccionado.fecha)}</strong>
              </div>
              <div>
                <span>Hora</span>
                <strong>{seleccionado.hora} h</strong>
              </div>
              <div>
                <span>Cantidad</span>
                <strong>{seleccionado.cantidad} {seleccionado.unidad}</strong>
              </div>
              <div>
                <span>Lote relacionado</span>
                <strong>{seleccionado.lote}</strong>
              </div>
              <div>
                <span>Responsable</span>
                <strong>{seleccionado.usuario}</strong>
              </div>
              <div>
                <span>Tipo de movimiento</span>
                <strong>{seleccionado.tipo}</strong>
              </div>
            </div>

            <div className="mov-detail-description">
              <div className="mov-description-heading">
                <FileText size={17} />
                <strong>Motivo del movimiento</strong>
              </div>
              <p>{seleccionado.motivo}</p>

              <div className="mov-description-heading">
                <FileText size={17} />
                <strong>Observaciones</strong>
              </div>
              <p>{seleccionado.observaciones || 'Sin observaciones.'}</p>
            </div>

            <div className="mov-modal-footer">
              <button
                type="button"
                onClick={() => setSeleccionado(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default Movimientos;
