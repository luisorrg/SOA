import { useState } from 'react';
import type { FormEvent } from 'react';
import type { DetalleVenta } from '../../types';
import { Money } from '../Money';
import { Result } from '../Result';
import { useApi } from '../../hooks/useApi';
import { useLoad } from '../../hooks/useLoad';

interface VentaSeleccionadaProps {
  id: number;
  revision: number;
  actualizar: () => void;
}

// Presenta el detalle de la venta y administra su cancelación.
export function VentaSeleccionada({ id, revision, actualizar }: VentaSeleccionadaProps) {
  const api = useApi();
  const info = useLoad<DetalleVenta>(`/ventas/${id}`, revision);
  const venta = info.data?.id === id ? info.data : null;
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const motivoNormalizado = motivo.trim();

  async function cancelar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // Restringe la solicitud a ventas pendientes con un motivo válido.
    if (
      enviando ||
      !venta ||
      venta.estado !== 'PENDIENTE' ||
      !motivoNormalizado ||
      !window.confirm(`¿Cancelar la venta ${venta.folio} con el motivo indicado?`)
    ) {
      return;
    }

    setEnviando(true);
    setError('');

    try {
      await api(`/ventas/${id}/cancelacion`, {
        method: 'POST',
        body: { motivo: motivoNormalizado },
      });

      setMotivo('');
      actualizar();
    } catch (fallo) {
      setError(
        fallo instanceof Error
          ? fallo.message
          : 'No se pudo completar la operación.',
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="panel" aria-label="Detalle de venta">
      <h2>{venta ? `Venta ${venta.folio}` : 'Detalle de venta'}</h2>

      <Result loading={info.loading} error={info.error} />

      {venta && (
        <>
          <p className="muted">
            Pedido #{venta.pedidoId} · {venta.vendidoEn} ·{' '}
            <span className="badge">{venta.estado}</span>
          </p>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Platillo</th>
                  <th scope="col">Cantidad</th>
                  <th scope="col">Precio original</th>
                  <th scope="col">Importe</th>
                </tr>
              </thead>

              <tbody>
                {venta.partidas.map((partida) => (
                  <tr key={partida.id}>
                    <td>{partida.nombre}</td>
                    <td>{partida.cantidad}</td>

                    <td>
                      <Money value={partida.precioUnitario} />
                    </td>

                    <td>
                      <Money value={partida.importe} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <dl className="details">
            {[
              { etiqueta: 'Subtotal', importe: venta.subtotal },
              { etiqueta: 'Descuento', importe: venta.descuento },
              { etiqueta: 'Impuestos', importe: venta.impuestos },
              { etiqueta: 'Total', importe: venta.total },
              { etiqueta: 'Pagado', importe: venta.pagado },
              { etiqueta: 'Saldo por cobrar', importe: venta.saldo },
            ].map(({ etiqueta, importe }) => (
              <div key={etiqueta}>
                <dt>{etiqueta}</dt>
                <dd>
                  <Money value={importe} />
                </dd>
              </div>
            ))}
          </dl>

          {typeof venta.motivoCancelacion === 'string' && (
            <p>Motivo de cancelación: {venta.motivoCancelacion}</p>
          )}

          {venta.estado === 'PENDIENTE' && (
            <details>
              <summary>Cancelar venta</summary>

              <form className="fields" onSubmit={cancelar}>
                <label>
                  Motivo de cancelación
                  <input
                    value={motivo}
                    required
                    maxLength={255}
                    onChange={(event) => setMotivo(event.target.value)}
                  />
                </label>

                <button
                  type="submit"
                  className="danger"
                  disabled={enviando || !motivoNormalizado}
                >
                  {enviando ? 'Cancelando…' : 'Confirmar cancelación'}
                </button>
              </form>
            </details>
          )}

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  );
}