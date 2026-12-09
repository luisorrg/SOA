import type { Tipo } from '../../utils/intentosEmision';
import type { useEmisionDocumento } from '../../hooks/useEmisionDocumento';

interface FormularioEmisionProps {
  emision: ReturnType<typeof useEmisionDocumento>;
}

// Presenta la captura y confirmación de documentos internos.
export function FormularioEmision({ emision }: FormularioEmisionProps) {
  if (!emision.modoEmision) {
    return null;
  }

  return (
    <section className="panel no-print" aria-label="Emisión interna">
      <h2>
        {emision.esFactura ? 'Emitir factura interna' : 'Emitir comprobante'}
      </h2>

      {emision.pendiente ? (
        <>
          <p>
            Confirma la emisión de{' '}
            {emision.pendiente.body.tipo?.toLowerCase() ?? 'la factura interna'}{' '}
            para la venta #{emision.pendiente.body.ventaId}
            {emision.pendiente.body.pagoId
              ? `, pago #${emision.pendiente.body.pagoId}`
              : ''}.
          </p>

          {emision.error && (
            <p role="alert" className="error">
              {emision.error} Puedes reintentar esta misma solicitud.
            </p>
          )}

          <div className="toolbar">
            <button
              type="button"
              className="button"
              disabled={emision.enviando}
              onClick={emision.emitir}
            >
              {emision.enviando
                ? 'Procesando…'
                : emision.error
                  ? 'Reintentar emisión'
                  : 'Confirmar emisión'}
            </button>

            <button
              type="button"
              className="secondary"
              disabled={emision.enviando}
              onClick={emision.volverAlFormulario}
            >
              Volver al formulario
            </button>
          </div>
        </>
      ) : (
        <>
          <form
            className="fields"
            onSubmit={(event) => {
              event.preventDefault();
              emision.preparar();
            }}
          >
            <label>
              Venta a documentar
              <input
                required
                type="number"
                min="1"
                max="4294967295"
                step="1"
                value={emision.venta}
                onChange={(event) => emision.setVenta(event.target.value)}
              />
            </label>

            {!emision.esFactura && (
              <>
                <label>
                  Tipo
                  <select
                    value={emision.tipo}
                    onChange={(event) => emision.setTipo(event.target.value as Tipo)}
                  >
                    <option value="TICKET">Ticket</option>
                    <option value="RECIBO">Recibo</option>
                    <option value="NOTA">Nota</option>
                  </select>
                </label>

                <label>
                  ID de pago (opcional)
                  <input
                    type="number"
                    min="1"
                    max="4294967295"
                    step="1"
                    value={emision.pago}
                    onChange={(event) => emision.setPago(event.target.value)}
                  />
                </label>
              </>
            )}

            <button type="submit" className="button">
              Revisar emisión
            </button>

            <button
              type="button"
              className="secondary"
              onClick={emision.reiniciar}
            >
              Cancelar
            </button>
          </form>

          {emision.error && (
            <p className="error" role="alert">
              {emision.error}
            </p>
          )}
        </>
      )}
    </section>
  );
}