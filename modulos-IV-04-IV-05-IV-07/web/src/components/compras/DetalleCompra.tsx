import type { DetalleCompra as DetalleCompraData } from '../../types';
import { Money } from '../Money';
import { Result } from '../Result';
import { useLoad } from '../../hooks/useLoad';

interface DetalleCompraProps {
  id: number;
}

// Consulta y presenta las partidas y los importes de una compra.
export function DetalleCompra({ id }: DetalleCompraProps) {
  const consulta = useLoad<DetalleCompraData>(`/reportes/compras/${id}`);
  const compra = consulta.data;

  return (
    <section className="panel" aria-label="Detalle de la compra">
      <h2>Detalle de la compra #{id}</h2>

      <Result loading={consulta.loading} error={consulta.error} />

      {compra && (
        <>
          <p>
            {compra.proveedor} · {compra.fecha} ·{' '}
            <span className="badge">{compra.estado}</span>
          </p>

          <dl className="details">
            <div>
              <dt>Nota o folio</dt>
              <dd>{compra.notaFolio ?? 'Sin folio'}</dd>
            </div>

            <div>
              <dt>Importe registrado</dt>
              <dd>
                <Money value={compra.registrado} />
              </dd>
            </div>

            <div>
              <dt>Importe recibido</dt>
              <dd>
                {compra.recibido === null
                  ? 'Sin recepción'
                  : <Money value={compra.recibido} />}
              </dd>
            </div>
          </dl>

          {compra.partidas.length > 0 ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Ingrediente</th>
                    <th scope="col">Unidad</th>
                    <th scope="col">Cantidad</th>
                    <th scope="col">Costo unitario</th>
                    <th scope="col">Aceptada</th>
                    <th scope="col">Rechazada</th>
                    <th scope="col">Motivo del rechazo</th>
                  </tr>
                </thead>

                <tbody>
                  {compra.partidas.map((partida) => (
                    <tr key={partida.id}>
                      <td>{partida.ingrediente}</td>
                      <td>{partida.unidad}</td>
                      <td>{partida.cantidad}</td>

                      <td>
                        <Money value={partida.costoUnitario} />
                      </td>

                      <td>{partida.cantidadAceptada ?? '—'}</td>
                      <td>{partida.cantidadRechazada ?? '—'}</td>
                      <td>{partida.motivoRechazo ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="notice" role="status">
              La compra no contiene partidas.
            </p>
          )}
        </>
      )}
    </section>
  );
}