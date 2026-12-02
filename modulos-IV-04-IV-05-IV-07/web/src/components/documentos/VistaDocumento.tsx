import type { DetalleDocumento } from '../../types';
import { Money } from '../Money';

interface VistaDocumentoProps {
  documento: DetalleDocumento;
}

// Presenta el documento interno en un formato apto para impresión.
export function VistaDocumento({ documento }: VistaDocumentoProps) {
  return (
    <article className="panel document" aria-label="Documento interno para impresión">
      <div className="toolbar">
        <h2>
          {documento.tipo === 'FACTURA' ? 'Factura interna' : documento.tipo}
          {' · '}
          {documento.folio}
        </h2>

        <button
          type="button"
          className="secondary no-print"
          onClick={() => window.print()}
        >
          Imprimir documento
        </button>
      </div>

      <p>{documento.leyenda}</p>

      <dl className="details">
        <div>
          <dt>Venta</dt>
          <dd>{documento.ventaFolio}</dd>
        </div>

        <div>
          <dt>Fecha</dt>
          <dd>{documento.fecha}</dd>
        </div>

        <div>
          <dt>Estado</dt>
          <dd>{documento.estado}</dd>
        </div>

        {documento.pagoId != null && (
          <div>
            <dt>Pago</dt>
            <dd>#{documento.pagoId}</dd>
          </div>
        )}
      </dl>

      <div className="table-wrap">
        <table>
          <caption>Partidas de la venta</caption>

          <thead>
            <tr>
              <th scope="col">Platillo</th>
              <th scope="col">Cantidad</th>
              <th scope="col">Precio unitario</th>
              <th scope="col">Importe</th>
            </tr>
          </thead>

          <tbody>
            {documento.partidas.map((partida, indice) => (
              <tr key={indice}>
                <th scope="row">{partida.nombre}</th>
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
          { etiqueta: 'Subtotal de la venta', importe: documento.subtotal },
          { etiqueta: 'Descuento', importe: documento.descuento },
          { etiqueta: 'Impuestos', importe: documento.impuestos },
          { etiqueta: 'Total de la venta', importe: documento.totalVenta },
          { etiqueta: 'Importe del documento', importe: documento.monto },
        ].map(({ etiqueta, importe }) => (
          <div key={etiqueta}>
            <dt>{etiqueta}</dt>
            <dd>
              <Money value={importe} />
            </dd>
          </div>
        ))}
      </dl>
    </article>
  );
}