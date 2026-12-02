import type { ReporteCompras } from '../../types';
import type { FiltrosCompra } from './FiltrosCompras';
import { Money } from '../Money';
import { Pager } from '../Pager';
import { Result } from '../Result';
import { useLoad } from '../../hooks/useLoad';

interface ListaComprasProps {
  filtros: FiltrosCompra;
  pagina: number;
  revision: number;
  seleccionado: number | null;
  seleccionar: (id: number) => void;
  cambiarPagina: (pagina: number) => void;
}

const limite = 10;

// Consulta el reporte y presenta sus registros y totales.
export function ListaCompras({
  filtros,
  pagina,
  revision,
  seleccionado,
  seleccionar,
  cambiarPagina,
}: ListaComprasProps) {
  const consulta = new URLSearchParams({
    pagina: String(pagina),
    limite: String(limite),
  });

  for (const [campo, valor] of Object.entries(filtros)) {
    if (valor) {
      consulta.set(campo, valor);
    }
  }

  const lista = useLoad<ReporteCompras>(`/reportes/compras?${consulta}`, revision);
  const data = lista.data;

  return (
    <section className="panel" aria-label="Compras del periodo">
      <h2>Compras del periodo</h2>

      <Result
        loading={lista.loading}
        error={lista.error}
        empty={data?.datos.length === 0}
      />

      {data && (
        <>
          <dl className="total" aria-label="Totales de los filtros aplicados">
            <div>
              <dt>Compras</dt>
              <dd>{data.total}</dd>
            </div>

            <div>
              <dt>Total registrado</dt>
              <dd>
                <Money value={data.totales.registrado} />
              </dd>
            </div>

            <div>
              <dt>Total recibido</dt>
              <dd>
                <Money value={data.totales.recibido} />
              </dd>
            </div>
          </dl>

          {data.datos.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Compra</th>
                    <th scope="col">Fecha</th>
                    <th scope="col">Proveedor</th>
                    <th scope="col">Nota o folio</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Registrado</th>
                    <th scope="col">Recibido</th>
                  </tr>
                </thead>

                <tbody>
                  {data.datos.map((compra) => (
                    <tr key={compra.id} aria-selected={seleccionado === compra.id}>
                      <td>
                        <button
                          type="button"
                          className="secondary"
                          aria-pressed={seleccionado === compra.id}
                          onClick={() => seleccionar(compra.id)}
                        >
                          Compra #{compra.id}
                        </button>
                      </td>

                      <td>{compra.fecha}</td>
                      <td>{compra.proveedor}</td>
                      <td>{compra.notaFolio ?? '—'}</td>

                      <td>
                        <span className="badge">{compra.estado}</span>
                      </td>

                      <td>
                        <Money value={compra.registrado} />
                      </td>

                      <td>
                        {compra.recibido === null
                          ? 'Sin recepción'
                          : <Money value={compra.recibido} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <Pager
            pagina={data.pagina}
            limite={data.limite}
            total={data.total}
            onPage={cambiarPagina}
          />
        </>
      )}
    </section>
  );
}