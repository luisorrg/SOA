import type { Pago } from '../../types';
import { Money } from '../Money';
import { Result } from '../Result';
import { useLoad } from '../../hooks/useLoad';

interface HistorialPagosProps {
  id: number;
  revision: number;
  actualizar: () => void;
}

// Consulta y presenta el historial de pagos asociados a una venta.
export function HistorialPagos({ id, revision, actualizar }: HistorialPagosProps) {
  const pagos = useLoad<{ datos: Pago[] }>(`/ventas/${id}/pagos`, revision);
  const filas = pagos.data?.datos ?? [];

  return (
    <>
      <div className="toolbar">
        <h3>Historial de pagos</h3>

        <button
          type="button"
          className="secondary"
          onClick={actualizar}
        >
          Actualizar historial
        </button>
      </div>

      <Result
        loading={pagos.loading}
        error={pagos.error}
        empty={!pagos.loading && !pagos.error && pagos.data?.datos.length === 0}
      />

      {filas.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Folio de pago</th>
                <th scope="col">Fecha</th>
                <th scope="col">Método</th>
                <th scope="col">Referencia</th>
                <th scope="col">Estado</th>
                <th scope="col">Importe</th>
              </tr>
            </thead>

            <tbody>
              {filas.map((pago) => (
                <tr key={pago.id}>
                  <td>{pago.folio}</td>
                  <td>{pago.pagadoEn}</td>
                  <td>{pago.metodo}</td>
                  <td>{pago.referencia ?? '—'}</td>

                  <td>
                    <span className="badge">{pago.estado}</span>
                  </td>

                  <td>
                    <Money value={pago.monto} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}