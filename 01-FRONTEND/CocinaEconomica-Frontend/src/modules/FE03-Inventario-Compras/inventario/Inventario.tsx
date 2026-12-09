
import { useEffect, useMemo, useState } from 'react';
import {
  Package,
  Search,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Boxes,
  ClipboardList,
  RefreshCw,
  Plus,
  Scale,
  X,
} from 'lucide-react';

import {
  obtenerExistencias,
  registrarIngrediente,
} from '../FE03InventarioCompras';

import './inventario.css';

type AnyRow = Record<string, any>;

type NewIngredient = {
  nombre: string;
  unidadBase: string;
  controlaCaducidad: boolean;
  existenciaMinima: string;
};

const initialIngredient: NewIngredient = {
  nombre: '',
  unidadBase: 'kg',
  controlaCaducidad: true,
  existenciaMinima: '0',
};

function Inventario() {
  const [stock, setStock] = useState<AnyRow[]>([]);
  const [search, setSearch] = useState('');
  const [newIngredient, setNewIngredient] =
    useState<NewIngredient>(initialIngredient);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadInventory() {
    try {
      setLoading(true);
      setError('');

      const data = await obtenerExistencias();
      setStock(data);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el inventario.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadInventory();
  }, []);

  const filtered = useMemo(() => {
    const term = search.toLowerCase().trim();

    return stock.filter(item =>
      JSON.stringify(item).toLowerCase().includes(term)
    );
  }, [stock, search]);

  const lowStock = stock.filter(item => item.bajoMinimo).length;

  const expiring = stock.reduce(
    (total, item) => total + Number(item.porVencer || 0),
    0
  );

  const expired = stock.reduce(
    (total, item) => total + Number(item.vencido || 0),
    0
  );

  function getStatus(item: AnyRow) {
    if (item.bajoMinimo) {
      return {
        label: 'Bajo mínimo',
        className: 'inv-status-low',
        Icon: AlertTriangle,
      };
    }

    if (Number(item.vencido || 0) > 0) {
      return {
        label: 'Con vencidos',
        className: 'inv-status-expired',
        Icon: AlertTriangle,
      };
    }

    if (Number(item.porVencer || 0) > 0) {
      return {
        label: 'Por vencer',
        className: 'inv-status-warning',
        Icon: Clock3,
      };
    }

    return {
      label: 'Normal',
      className: 'inv-status-good',
      Icon: CheckCircle2,
    };
  }

  async function addIngredient(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    try {
      setSaving(true);
      setError('');
      setNotice('');

      await registrarIngrediente({
        nombre: newIngredient.nombre.trim(),
        unidadBase: newIngredient.unidadBase,
        controlaCaducidad: newIngredient.controlaCaducidad,
        existenciaMinima: Number(newIngredient.existenciaMinima),
      });

      setNotice('Ingrediente registrado correctamente.');
      setNewIngredient({ ...initialIngredient });

      await loadInventory();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el ingrediente.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="fe03-inventory">

      {/* ENCABEZADO */}
      <header className="inv-heading">
        <div>
          <span className="inv-eyebrow">GESTIÓN DE ALMACÉN</span>
          <h2>Inventario</h2>
          <p>
            Administra tus ingredientes, consulta existencias
            y mantén el control de tu almacén.
          </p>
        </div>

        <div className="inv-heading-icon">
          <Package size={29} />
        </div>
      </header>

      {/* NOTIFICACIONES */}
      {error && (
        <div className="inv-message inv-error">
          <AlertTriangle size={18} />
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>
            <X size={17} />
          </button>
        </div>
      )}

      {notice && (
        <div className="inv-message inv-success">
          <CheckCircle2 size={18} />
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')}>
            <X size={17} />
          </button>
        </div>
      )}

      {/* ESTADÍSTICAS */}
      <section className="inv-stats">
        <article className="inv-stat-card">
          <div className="inv-stat-top">
            <span className="inv-stat-icon inv-icon-total">
              <Boxes size={21} />
            </span>
            <span className="inv-stat-caption">REGISTROS</span>
          </div>
          <strong>{stock.length}</strong>
          <span className="inv-stat-label">
            Ingredientes registrados
          </span>
        </article>

        <article className="inv-stat-card">
          <div className="inv-stat-top">
            <span className="inv-stat-icon inv-icon-good">
              <CheckCircle2 size={21} />
            </span>
            <span className="inv-stat-caption">DISPONIBILIDAD</span>
          </div>
          <strong>{Math.max(stock.length - lowStock, 0)}</strong>
          <span className="inv-stat-label">
            Sin alerta de mínimo
          </span>
        </article>

        <article className="inv-stat-card">
          <div className="inv-stat-top">
            <span className="inv-stat-icon inv-icon-warning">
              <Clock3 size={21} />
            </span>
            <span className="inv-stat-caption">CADUCIDAD</span>
          </div>
          <strong>{expiring}</strong>
          <span className="inv-stat-label">
            Existencias por vencer
          </span>
        </article>

        <article className="inv-stat-card">
          <div className="inv-stat-top">
            <span className="inv-stat-icon inv-icon-danger">
              <AlertTriangle size={21} />
            </span>
            <span className="inv-stat-caption">ATENCIÓN</span>
          </div>
          <strong>{lowStock + expired}</strong>
          <span className="inv-stat-label">
            Alertas de inventario
          </span>
        </article>
      </section>

      {/* TABLA DE INVENTARIO */}
      <section className="inv-panel">
        <div className="inv-panel-heading">
          <div>
            <span className="inv-section-label">EXISTENCIAS</span>
            <h3>Control de ingredientes</h3>
            <p>
              Consulta las cantidades disponibles y el estado de cada ingrediente.
            </p>
          </div>

          <span className="inv-record-count">
            {filtered.length} registros
          </span>
        </div>

        <div className="inv-toolbar">
          <div className="inv-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Buscar ingrediente..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="inv-clear-search"
                onClick={() => setSearch('')}
              >
                <X size={16} />
              </button>
            )}
          </div>

          <button
            type="button"
            className="inv-refresh"
            onClick={loadInventory}
            disabled={loading}
          >
            <RefreshCw size={16} />
            {loading ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>

        <div className="inv-table-container">
          <table className="inv-table">
            <thead>
              <tr>
                <th>Ingrediente</th>
                <th>Unidad</th>
                <th>Existencia utilizable</th>
                <th>Por vencer</th>
                <th>Vencido</th>
                <th>Stock mínimo</th>
                <th>Estado</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7}>
                    <div className="inv-empty">
                      Cargando inventario...
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((item, index) => {
                  const status = getStatus(item);
                  const StatusIcon = status.Icon;

                  return (
                    <tr key={item.id ?? index}>
                      <td>
                        <div className="inv-ingredient">
                          <span className="inv-ingredient-icon">
                            <Package size={17} />
                          </span>
                          <div>
                            <strong>
                              {item.ingrediente || item.nombre || 'Sin nombre'}
                            </strong>
                            <small>
                              {item.codigo || `Ingrediente #${item.id ?? index + 1}`}
                            </small>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span className="inv-unit">
                          {item.unidad || item.unidadBase || '—'}
                        </span>
                      </td>

                      <td>
                        <strong className="inv-quantity">
                          {item.utilizable ?? item.existencia ?? '—'}
                        </strong>
                      </td>

                      <td>
                        <span className="inv-expiring">
                          {item.porVencer ?? 0}
                        </span>
                      </td>

                      <td>
                        <span className="inv-expired">
                          {item.vencido ?? 0}
                        </span>
                      </td>

                      <td>{item.existenciaMinima ?? '—'}</td>

                      <td>
                        <span className={`inv-status ${status.className}`}>
                          <StatusIcon size={14} />
                          {status.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}

              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="inv-empty">
                      <ClipboardList size={30} />
                      <strong>No se encontraron ingredientes</strong>
                      <p>
                        {search
                          ? 'Prueba con otro término de búsqueda.'
                          : 'Todavía no hay ingredientes registrados.'}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* REGISTRO DE INGREDIENTES */}
      <section className="inv-panel inv-form-panel">
        <div className="inv-panel-heading">
          <div>
            <span className="inv-section-label">NUEVO REGISTRO</span>
            <h3>Registrar ingrediente</h3>
            <p>
              Agrega un ingrediente al catálogo de inventario.
            </p>
          </div>

          <div className="inv-form-icon">
            <Plus size={23} />
          </div>
        </div>

        <form className="inv-form" onSubmit={addIngredient}>
          <div className="inv-form-grid">
            <label className="inv-field">
              <span>Nombre del ingrediente <b>*</b></span>
              <input
                type="text"
                required
                placeholder="Ej. Tomate"
                value={newIngredient.nombre}
                onChange={e =>
                  setNewIngredient({
                    ...newIngredient,
                    nombre: e.target.value,
                  })
                }
              />
            </label>

            <label className="inv-field">
              <span>Unidad base <b>*</b></span>
              <select
                value={newIngredient.unidadBase}
                onChange={e =>
                  setNewIngredient({
                    ...newIngredient,
                    unidadBase: e.target.value,
                  })
                }
              >
                <option value="kg">Kilogramo (kg)</option>
                <option value="l">Litro (l)</option>
                <option value="pza">Pieza (pza)</option>
              </select>
            </label>

            <label className="inv-field">
              <span>Existencia mínima</span>
              <div className="inv-input-with-icon">
                <Scale size={17} />
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  value={newIngredient.existenciaMinima}
                  onChange={e =>
                    setNewIngredient({
                      ...newIngredient,
                      existenciaMinima: e.target.value,
                    })
                  }
                />
              </div>
            </label>
          </div>

          <label className="inv-checkbox">
            <input
              type="checkbox"
              checked={newIngredient.controlaCaducidad}
              onChange={e =>
                setNewIngredient({
                  ...newIngredient,
                  controlaCaducidad: e.target.checked,
                })
              }
            />
            <span className="inv-checkbox-content">
              <strong>Controlar caducidad</strong>
              <small>
                Permite llevar el seguimiento de las fechas de vencimiento.
              </small>
            </span>
          </label>

          <div className="inv-form-footer">
            <span><b>*</b> Campos obligatorios</span>
            <button
              type="submit"
              className="inv-submit"
              disabled={saving}
            >
              <Plus size={17} />
              {saving ? 'Guardando...' : 'Guardar ingrediente'}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}

export default Inventario;
