import { useMemo, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import '../facturacion/facturacion.css';
import './clientes.css';
import {
  actualizarCliente,
  crearCliente,
  type CatalogosFiscales,
  type ClienteApi,
  type DatosCliente
} from '../../../services/ventas.service';

// Mismas reglas que valida la API (IV-04/05/07 · clientes).
const PATRON_RFC = /^([A-ZÑ&]{3,4})(\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])([A-Z\d]{3})$/;
const PATRON_CP = /^\d{5}$/;
const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PATRON_TELEFONO = /^[0-9 +()-]{7,25}$/;

type Props = {
  cliente?: ClienteApi | null;
  catalogos: CatalogosFiscales | null;
  onClose: () => void;
  onSaved: (cliente: ClienteApi) => void;
};

type Formulario = {
  nombre: string;
  telefono: string;
  correo: string;
  rfc: string;
  razonSocial: string;
  regimenFiscal: string;
  codigoPostal: string;
  usoCfdi: string;
};

function inicial(cliente?: ClienteApi | null): Formulario {
  return {
    nombre: cliente?.nombre ?? '',
    telefono: cliente?.telefono ?? '',
    correo: cliente?.correo ?? '',
    rfc: cliente?.rfc ?? '',
    razonSocial: cliente?.razonSocial ?? '',
    regimenFiscal: cliente?.regimenFiscal ?? '',
    codigoPostal: cliente?.codigoPostal ?? '',
    usoCfdi: cliente?.usoCfdi ?? 'G03'
  };
}

export default function ClienteFormModal({ cliente, catalogos, onClose, onSaved }: Props) {
  const [form, setForm] = useState<Formulario>(() => inicial(cliente));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const editando = Boolean(cliente);

  const rfc = form.rfc.trim().toUpperCase();
  const persona = rfc.length === 12 ? 'M' : rfc.length === 13 ? 'F' : null;

  // Solo se ofrecen los regímenes y usos que aplican al tipo de persona del RFC.
  const regimenes = useMemo(
    () => (catalogos?.regimenesFiscales ?? []).filter(item => !persona || item.personas.includes(persona)),
    [catalogos, persona]
  );
  const usos = useMemo(
    () => (catalogos?.usosCfdi ?? []).filter(item => !persona || item.personas.includes(persona)),
    [catalogos, persona]
  );

  const fiscalCompleto = Boolean(rfc && form.razonSocial.trim() && form.regimenFiscal && form.codigoPostal.trim());

  function cambiar(campo: keyof Formulario, valor: string) {
    setForm(actual => ({ ...actual, [campo]: valor }));
  }

  function validar(): string | null {
    if (form.nombre.trim().length < 2) return 'Escribe el nombre del cliente.';
    if (form.telefono.trim() && !PATRON_TELEFONO.test(form.telefono.trim())) return 'El teléfono solo admite dígitos, espacios y + ( ) -.';
    if (form.correo.trim() && !PATRON_CORREO.test(form.correo.trim())) return 'El correo no es válido.';
    if (rfc && !PATRON_RFC.test(rfc)) return 'El RFC no tiene un formato válido (12 caracteres para empresas, 13 para personas).';
    if (!rfc && (form.razonSocial.trim() || form.regimenFiscal || form.codigoPostal.trim())) return 'Captura el RFC para guardar los datos fiscales.';
    if (form.codigoPostal.trim() && !PATRON_CP.test(form.codigoPostal.trim())) return 'El código postal debe tener 5 dígitos.';
    if (form.regimenFiscal && !regimenes.some(item => item.clave === form.regimenFiscal)) return 'El régimen fiscal no aplica al tipo de RFC capturado.';
    return null;
  }

  async function guardar() {
    const problema = validar();
    if (problema) {
      setError(problema);
      return;
    }

    // Los campos vacíos se envían como null para que la API los borre al editar.
    const datos: DatosCliente = {
      nombre: form.nombre.trim(),
      telefono: form.telefono.trim() || null,
      correo: form.correo.trim() || null,
      rfc: rfc || null,
      razonSocial: form.razonSocial.trim().toUpperCase() || null,
      regimenFiscal: form.regimenFiscal || null,
      codigoPostal: form.codigoPostal.trim() || null,
      usoCfdi: rfc && usos.some(item => item.clave === form.usoCfdi) ? form.usoCfdi : null
    };

    setSaving(true);
    setError('');
    try {
      const guardado = cliente ? await actualizarCliente(cliente.id, datos) : await crearCliente(datos);
      onSaved(guardado);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el cliente.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fe04-billing-overlay fe04-clients-overlay" onClick={onClose}>
      <section className="fe04-billing-modal fe04-clients-modal" onClick={event => event.stopPropagation()}>
        <div className="fe04-billing-modal-head">
          <div>
            <span className="fe04-billing-modal-label">{editando ? 'EDITAR CLIENTE' : 'ALTA DE CLIENTE'}</span>
            <h3>{editando ? cliente?.nombre : 'Nuevo cliente'}</h3>
          </div>
          <button className="fe04-billing-close" onClick={onClose} aria-label="Cerrar">
            <X size={19} />
          </button>
        </div>

        <p className="fe04-billing-modal-copy">
          Los datos de contacto son opcionales. Para emitirle facturas, completa RFC, razón social,
          régimen fiscal y código postal tal como aparecen en su constancia de situación fiscal.
        </p>

        <div className="fe04-clients-form">
          <label className="fe04-billing-field fe04-clients-wide">
            Nombre del cliente *
            <input value={form.nombre} onChange={e => cambiar('nombre', e.target.value)} placeholder="Ej. Carlos Hernández" maxLength={120} autoFocus />
          </label>

          <label className="fe04-billing-field">
            Teléfono
            <input value={form.telefono} onChange={e => cambiar('telefono', e.target.value)} placeholder="668 123 4567" maxLength={25} />
          </label>

          <label className="fe04-billing-field">
            Correo electrónico
            <input type="email" value={form.correo} onChange={e => cambiar('correo', e.target.value)} placeholder="cliente@correo.com" maxLength={160} />
          </label>

          <div className="fe04-clients-section fe04-clients-wide">
            <span>Datos fiscales</span>
            <em className={fiscalCompleto ? 'ok' : ''}>
              {fiscalCompleto ? 'Listo para facturar' : 'Opcional · necesarios para facturar'}
            </em>
          </div>

          <label className="fe04-billing-field">
            RFC
            <input
              value={form.rfc}
              onChange={e => cambiar('rfc', e.target.value.toUpperCase().replace(/\s/g, ''))}
              placeholder="HEMC900101ABC"
              maxLength={13}
            />
            <small className="fe04-clients-hint">
              {persona === 'M' ? 'Persona moral (empresa)' : persona === 'F' ? 'Persona física' : '12 caracteres (empresa) o 13 (persona)'}
            </small>
          </label>

          <label className="fe04-billing-field">
            Código postal fiscal
            <input
              value={form.codigoPostal}
              onChange={e => cambiar('codigoPostal', e.target.value.replace(/\D/g, '').slice(0, 5))}
              placeholder="81200"
              inputMode="numeric"
            />
          </label>

          <label className="fe04-billing-field fe04-clients-wide">
            Razón social
            <div className="fe04-clients-inline">
              <input
                value={form.razonSocial}
                onChange={e => cambiar('razonSocial', e.target.value.toUpperCase())}
                placeholder="Como aparece en la constancia, sin régimen societario"
                maxLength={180}
              />
              <button
                type="button"
                className="fe04-billing-secondary"
                onClick={() => cambiar('razonSocial', form.nombre.trim().toUpperCase())}
                disabled={!form.nombre.trim()}
              >
                Usar el nombre
              </button>
            </div>
          </label>

          <label className="fe04-billing-field fe04-clients-wide">
            Régimen fiscal
            <select value={form.regimenFiscal} onChange={e => cambiar('regimenFiscal', e.target.value)} disabled={!catalogos}>
              <option value="">{catalogos ? 'Selecciona un régimen' : 'Cargando catálogo…'}</option>
              {regimenes.map(item => (
                <option key={item.clave} value={item.clave}>{item.clave} · {item.descripcion}</option>
              ))}
            </select>
          </label>

          <label className="fe04-billing-field fe04-clients-wide">
            Uso del CFDI habitual
            <select value={form.usoCfdi} onChange={e => cambiar('usoCfdi', e.target.value)} disabled={!catalogos}>
              {usos.map(item => (
                <option key={item.clave} value={item.clave}>{item.clave} · {item.descripcion}</option>
              ))}
            </select>
          </label>
        </div>

        {error && <div className="fe04-billing-error">{error}</div>}

        <div className="fe04-billing-modal-actions">
          <button className="fe04-billing-secondary" onClick={onClose}>Cancelar</button>
          <button className="fe04-billing-primary" onClick={() => void guardar()} disabled={saving}>
            <CheckCircle2 size={16} />
            {saving ? 'Guardando…' : editando ? 'Guardar cambios' : 'Registrar cliente'}
          </button>
        </div>
      </section>
    </div>
  );
}
