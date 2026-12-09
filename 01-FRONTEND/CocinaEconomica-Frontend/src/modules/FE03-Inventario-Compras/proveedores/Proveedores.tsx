
import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Truck,
  Phone,
  MapPin,
  Users,
  RefreshCw,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

import {
  obtenerProveedores,
  registrarProveedor,
} from '../FE03InventarioCompras';

import './proveedores.css';

interface Proveedor {
  id?: number;
  proveedorId?: number;
  nombre: string;
  telefono?: string;
  direccion?: string;
  activo?: boolean;
}

interface NuevoProveedor {
  nombre: string;
  telefono: string;
  direccion: string;
}

const formularioInicial: NuevoProveedor = {
  nombre: '',
  telefono: '',
  direccion: '',
};

export default function Proveedores() {
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [mostrarFormulario, setMostrarFormulario] = useState(false);

  const [nuevoProveedor, setNuevoProveedor] =
    useState<NuevoProveedor>(formularioInicial);

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  const cargarProveedores = async () => {
    try {
      setCargando(true);
      setError('');

      const respuesta = await obtenerProveedores();
      setProveedores(respuesta as Proveedor[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los proveedores.'
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarProveedores();
  }, []);

  const proveedoresFiltrados = useMemo(() => {
    const texto = busqueda.toLowerCase().trim();

    if (!texto) return proveedores;

    return proveedores.filter((proveedor) =>
      [
        proveedor.nombre,
        proveedor.telefono,
        proveedor.direccion,
      ].some((dato) => String(dato ?? '').toLowerCase().includes(texto))
    );
  }, [proveedores, busqueda]);

  const proveedoresActivos = proveedores.filter(
    (proveedor) => proveedor.activo !== false
  ).length;

  const actualizarCampo = (
    campo: keyof NuevoProveedor,
    valor: string
  ) => {
    setNuevoProveedor((actual) => ({
      ...actual,
      [campo]: valor,
    }));
  };

  const guardarProveedor = async (
    evento: React.FormEvent<HTMLFormElement>
  ) => {
    evento.preventDefault();

    if (!nuevoProveedor.nombre.trim()) {
      setError('El nombre del proveedor es obligatorio.');
      return;
    }

    try {
      setGuardando(true);
      setError('');
      setMensaje('');

      await registrarProveedor({
        nombre: nuevoProveedor.nombre.trim(),
        telefono: nuevoProveedor.telefono.trim(),
        direccion: nuevoProveedor.direccion.trim(),
      });

      setMensaje('Proveedor registrado correctamente.');
      setNuevoProveedor(formularioInicial);
      setMostrarFormulario(false);

      await cargarProveedores();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el proveedor.'
      );
    } finally {
      setGuardando(false);
    }
  };

  return (
    <main className="proveedores-page">

      {/* ENCABEZADO */}
      <header className="proveedores-header">
        <div className="proveedores-title">
          <span className="proveedores-eyebrow">
            INVENTARIO Y COMPRAS
          </span>

          <h1>Proveedores</h1>

          <p>
            Administra y consulta la información de tus proveedores.
          </p>
        </div>

        <button
          className="prov-btn-primary"
          onClick={() => {
            setError('');
            setMensaje('');
            setMostrarFormulario(true);
          }}
        >
          <Plus size={18} />
          Nuevo proveedor
        </button>
      </header>

      {/* MENSAJES */}
      {mensaje && (
        <div className="prov-alert prov-alert-success">
          <CheckCircle2 size={18} />
          {mensaje}
          <button onClick={() => setMensaje('')} aria-label="Cerrar">
            <X size={17} />
          </button>
        </div>
      )}

      {error && (
        <div className="prov-alert prov-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button onClick={() => setError('')} aria-label="Cerrar">
            <X size={17} />
          </button>
        </div>
      )}

      {/* TARJETAS DE RESUMEN */}
      <section className="prov-stats">
        <article className="prov-stat-card">
          <div className="prov-stat-icon">
            <Users size={21} />
          </div>
          <div>
            <span>Total de proveedores</span>
            <strong>{proveedores.length}</strong>
          </div>
        </article>

        <article className="prov-stat-card">
          <div className="prov-stat-icon prov-stat-green">
            <CheckCircle2 size={21} />
          </div>
          <div>
            <span>Proveedores activos</span>
            <strong>{proveedoresActivos}</strong>
          </div>
        </article>

        <article className="prov-stat-card">
          <div className="prov-stat-icon prov-stat-orange">
            <Truck size={21} />
          </div>
          <div>
            <span>Proveedores inactivos</span>
            <strong>{proveedores.length - proveedoresActivos}</strong>
          </div>
        </article>
      </section>

      {/* LISTADO */}
      <section className="prov-panel">
        <div className="prov-panel-header">
          <div>
            <h2>Directorio de proveedores</h2>
            <p>Consulta la información registrada.</p>
          </div>

          <button
            className="prov-btn-secondary"
            onClick={() => void cargarProveedores()}
            disabled={cargando}
            title="Actualizar listado"
          >
            <RefreshCw
              size={16}
              className={cargando ? 'prov-spin' : ''}
            />
            Actualizar
          </button>
        </div>

        <div className="prov-toolbar">
          <div className="prov-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Buscar por nombre, teléfono o dirección..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
            {busqueda && (
              <button
                onClick={() => setBusqueda('')}
                aria-label="Limpiar búsqueda"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <span className="prov-results">
            {proveedoresFiltrados.length} resultados
          </span>
        </div>

        <div className="prov-table-container">
          <table className="prov-table">
            <thead>
              <tr>
                <th>Proveedor</th>
                <th>Teléfono</th>
                <th>Dirección</th>
                <th>Estado</th>
              </tr>
            </thead>

            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan={4} className="prov-empty">
                    <RefreshCw size={22} className="prov-spin" />
                    <span>Cargando proveedores...</span>
                  </td>
                </tr>
              ) : proveedoresFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={4} className="prov-empty">
                    <Truck size={30} />
                    <strong>
                      {busqueda
                        ? 'No se encontraron resultados'
                        : 'Todavía no hay proveedores'}
                    </strong>
                    <span>
                      {busqueda
                        ? 'Intenta con otro término de búsqueda.'
                        : 'Registra un proveedor para comenzar.'}
                    </span>
                  </td>
                </tr>
              ) : (
                proveedoresFiltrados.map((proveedor, indice) => (
                  <tr
                    key={
                      proveedor.id ??
                      proveedor.proveedorId ??
                      `${proveedor.nombre}-${indice}`
                    }
                  >
                    <td>
                      <div className="prov-name-cell">
                        <div className="prov-avatar">
                          <Truck size={18} />
                        </div>
                        <strong>{proveedor.nombre}</strong>
                      </div>
                    </td>

                    <td>
                      <div className="prov-info-cell">
                        <Phone size={15} />
                        {proveedor.telefono || 'No registrado'}
                      </div>
                    </td>

                    <td>
                      <div className="prov-info-cell">
                        <MapPin size={15} />
                        {proveedor.direccion || 'No registrada'}
                      </div>
                    </td>

                    <td>
                      <span
                        className={`prov-status ${
                          proveedor.activo === false
                            ? 'prov-status-inactive'
                            : 'prov-status-active'
                        }`}
                      >
                        <span />
                        {proveedor.activo === false
                          ? 'Inactivo'
                          : 'Activo'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="prov-table-footer">
          Mostrando {proveedoresFiltrados.length} de {proveedores.length} proveedores
        </div>
      </section>

      {/* FORMULARIO */}
      {mostrarFormulario && (
        <div
          className="prov-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !guardando) {
              setMostrarFormulario(false);
            }
          }}
        >
          <section
            className="prov-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="prov-modal-title"
          >
            <div className="prov-modal-header">
              <div>
                <span className="proveedores-eyebrow">
                  NUEVO REGISTRO
                </span>
                <h2 id="prov-modal-title">Agregar proveedor</h2>
                <p>Completa los datos del proveedor.</p>
              </div>

              <button
                className="prov-close-btn"
                onClick={() => setMostrarFormulario(false)}
                disabled={guardando}
                aria-label="Cerrar formulario"
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={guardarProveedor}>
              <div className="prov-form-body">
                <label className="prov-field">
                  <span>
                    Nombre del proveedor <b>*</b>
                  </span>
                  <input
                    type="text"
                    placeholder="Ej. Distribuidora del Norte"
                    value={nuevoProveedor.nombre}
                    onChange={(e) =>
                      actualizarCampo('nombre', e.target.value)
                    }
                    required
                    maxLength={150}
                  />
                </label>

                <label className="prov-field">
                  <span>Teléfono</span>
                  <input
                    type="tel"
                    placeholder="Ej. 668 123 4567"
                    value={nuevoProveedor.telefono}
                    onChange={(e) =>
                      actualizarCampo('telefono', e.target.value)
                    }
                    maxLength={30}
                  />
                </label>

                <label className="prov-field">
                  <span>Dirección</span>
                  <textarea
                    placeholder="Ingresa la dirección del proveedor"
                    value={nuevoProveedor.direccion}
                    onChange={(e) =>
                      actualizarCampo('direccion', e.target.value)
                    }
                    rows={3}
                    maxLength={300}
                  />
                </label>

                <p className="prov-required-note">
                  <b>*</b> Campos obligatorios
                </p>
              </div>

              <div className="prov-modal-actions">
                <button
                  type="button"
                  className="prov-btn-secondary"
                  onClick={() => setMostrarFormulario(false)}
                  disabled={guardando}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="prov-btn-primary"
                  disabled={guardando}
                >
                  {guardando ? (
                    <>
                      <RefreshCw size={17} className="prov-spin" />
                      Guardando...
                    </>
                  ) : (
                    <>
                      <Plus size={17} />
                      Guardar proveedor
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
