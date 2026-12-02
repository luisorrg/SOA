import type { DetalleVenta } from '../types';
import { Money } from '../components/Money';
import { Result } from '../components/Result';
import { FormularioPago } from '../components/pagos/FormularioPago';
import { HistorialPagos } from '../components/pagos/HistorialPagos';
import { useLoad } from '../hooks/useLoad';

interface RegistroPagoProps {
  id: number;
  revision: number;
  actualizar: () => void;
}

// Coordina el resumen de la venta, el formulario y el historial de pagos.
export function RegistroPago({ id, revision, actualizar }: RegistroPagoProps) {
  const detalle = useLoad<DetalleVenta>(`/ventas/${id}`, revision);
  const venta = detalle.data?.id === id ? detalle.data : null;

  return (
    <section className="panel" aria-label="Pagos de la venta">
      <h2>{venta ? `Pagos de ${venta.folio}` : 'Pagos de la venta'}</h2>

      <Result loading={detalle.loading} error={detalle.error} />

      {venta && (
        <dl className="details">
          {[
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
      )}

      <FormularioPago
        key={id}
        id={id}
        venta={venta}
        actualizar={actualizar}
      />

      <HistorialPagos
        id={id}
        revision={revision}
        actualizar={actualizar}
      />
    </section>
  );
}