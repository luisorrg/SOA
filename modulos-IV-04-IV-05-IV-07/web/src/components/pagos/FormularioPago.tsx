import { useState } from 'react';
import type { FormEvent } from 'react';
import type { DetalleVenta, Pago } from '../../types';
import { useApi } from '../../hooks/useApi';
import { conservarIntento, recuperarIntento, metodoInicial, metodos } from '../../utils/intentosPago';

interface FormularioPagoProps {
  id: number;
  venta: DetalleVenta | null;
  actualizar: () => void;
}

// Gestiona el registro y la recuperación de pagos pendientes.
export function FormularioPago({ id, venta, actualizar }: FormularioPagoProps) {
  const api = useApi();
  const [pendiente, setPendiente] = useState(() => recuperarIntento(id));
  const [monto, setMonto] = useState(pendiente?.monto ?? '');
  const [metodo, setMetodo] = useState(pendiente?.metodo ?? metodoInicial);
  const [referencia, setReferencia] = useState(pendiente?.referencia ?? '');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const bloqueado = Boolean(pendiente) || enviando;

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (enviando || !venta) {
      return;
    }

    if (
      !pendiente &&
      !window.confirm(`¿Registrar un pago de $${monto} en la venta ${venta.folio}?`)
    ) {
      return;
    }

    setEnviando(true);
    setError('');
    setAviso('');

    try {
      // Reutiliza la clave de idempotencia y los datos originales del intento.
      const intento = pendiente ?? {
        key: crypto.randomUUID(),
        monto,
        metodo,
        referencia: referencia.trim(),
      };

      conservarIntento(id, intento);
      setPendiente(intento);

      const resultado = await api<Pago>(`/ventas/${id}/pagos`, {
        method: 'POST',
        key: intento.key,
        body: {
          monto: intento.monto,
          metodo: intento.metodo,
          ...(intento.referencia ? { referencia: intento.referencia } : {}),
        },
      });

      conservarIntento(id);
      setPendiente(undefined);
      setMonto('');
      setReferencia('');
      setAviso(`Pago registrado con el folio ${resultado.folio}.`);

      actualizar();
    } catch (fallo) {
      setError(
        fallo instanceof Error
          ? fallo.message
          : 'No se pudo confirmar el pago.',
      );

      actualizar();
    } finally {
      setEnviando(false);
    }
  }

  function descartar() {
    const confirmado = window.confirm(
      '¿Ya revisaste el historial de la venta? Si el pago figura aplicado, no vuelvas a registrarlo.',
    );

    if (!confirmado) {
      return;
    }

    conservarIntento(id);
    setPendiente(undefined);
    setError('');
    setAviso('Intento descartado.');
    setMonto('');
    setReferencia('');
  }

  if (!venta) {
    return null;
  }

  const puedeRegistrar = Boolean(pendiente) ||
    ['PENDIENTE', 'PARCIAL'].includes(venta.estado);

  return (
    <>
      {puedeRegistrar && (
        <>
          <h3>Registrar pago</h3>

          {pendiente && !enviando && (
            <p className="notice" role="status">
              Hay un intento pendiente de confirmar. Reintenta con los mismos datos
              para consultar su resultado.
            </p>
          )}

          <form className="fields" onSubmit={enviar}>
            <label>
              Importe (MXN)
              <input
                inputMode="decimal"
                pattern="(0|[1-9][0-9]{0,9})([.][0-9]{1,2})?"
                title="Importe positivo, con hasta dos decimales"
                required
                maxLength={13}
                value={monto}
                disabled={bloqueado}
                onChange={(event) => setMonto(event.target.value)}
                placeholder="0.00"
              />
            </label>

            <label>
              Método de pago
              <select
                value={metodo}
                disabled={bloqueado}
                onChange={(event) => setMetodo(event.target.value)}
              >
                {metodos.map((valor) => (
                  <option key={valor} value={valor}>
                    {valor}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Referencia (opcional)
              <input
                value={referencia}
                disabled={bloqueado}
                maxLength={120}
                onChange={(event) => setReferencia(event.target.value)}
              />
            </label>

            <button
              type="submit"
              className="button"
              disabled={enviando || !/[1-9]/.test(monto)}
            >
              {enviando
                ? 'Registrando…'
                : pendiente
                  ? 'Reintentar pago'
                  : 'Registrar pago'}
            </button>

            {pendiente && !enviando && (
              <button
                type="button"
                className="secondary"
                onClick={descartar}
              >
                Descartar intento
              </button>
            )}
          </form>
        </>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {aviso && (
        <p className="notice" role="status">
          {aviso}
        </p>
      )}
    </>
  );
}