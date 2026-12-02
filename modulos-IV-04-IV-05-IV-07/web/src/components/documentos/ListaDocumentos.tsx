import type { Documento, Lista } from '../../types';
import type { Coleccion } from '../../utils/intentosEmision';
import { Money } from '../Money';
import { Pager } from '../Pager';
import { Result } from '../Result';
import { useLoad } from '../../hooks/useLoad';

interface ListaDocumentosProps {
  coleccion: Coleccion;
  pagina: number;
  ventaFiltro: string;
  revision: number;
  cambiarPagina: (pagina: number) => void;
  seleccionar: (id: number) => void;
}

const limite = 10;

// Consulta y presenta las facturas internas y los comprobantes.
export function ListaDocumentos({
  coleccion,
  pagina,
  ventaFiltro,
  revision,
  cambiarPagina,
  seleccionar,
}: ListaDocumentosProps) {
  const consulta = new URLSearchParams({
    pagina: String(pagina),
    limite: String(limite),
  });

  if (ventaFiltro) {
    consulta.set('ventaId', ventaFiltro);
  }

  const lista = useLoad<Lista<Documento>>(`/${coleccion}?${consulta}`, revision);
  const filas = lista.data?.datos ?? [];

  return (
    <>
      <Result
        loading={lista.loading}
        error={lista.error}
        empty={lista.data?.datos.length === 0
          ? 'Sin documentos para esta consulta.'
          : undefined}
      />

      {filas.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Folio</th>
                <th scope="col">Venta</th>
                <th scope="col">Tipo</th>
                <th scope="col">Estado</th>
                <th scope="col">Importe</th>
              </tr>
            </thead>

            <tbody>
              {filas.map((documento) => (
                <tr key={documento.id}>
                  <th scope="row">
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => seleccionar(documento.id)}
                    >
                      {documento.folio}
                    </button>
                  </th>

                  <td>{documento.ventaFolio}</td>
                  <td>{documento.tipo}</td>

                  <td>
                    <span className="badge">{documento.estado}</span>
                  </td>

                  <td>
                    <Money value={documento.monto} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {lista.data && (
        <Pager
          pagina={pagina}
          limite={limite}
          total={lista.data.total}
          onPage={cambiarPagina}
        />
      )}
    </>
  );
}