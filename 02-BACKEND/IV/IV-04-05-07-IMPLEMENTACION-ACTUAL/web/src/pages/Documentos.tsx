import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import type { DetalleDocumento } from '../types';
import type { Coleccion } from '../utils/intentosEmision';
import { PageTitle } from '../components/PageTitle';
import { Result } from '../components/Result';
import { ListaDocumentos } from '../components/documentos/ListaDocumentos';
import { FormularioEmision } from '../components/documentos/FormularioEmision';
import { VistaDocumento } from '../components/documentos/VistaDocumento';
import { useEmisionDocumento } from '../hooks/useEmisionDocumento';
import { useLoad } from '../hooks/useLoad';

interface SeleccionDocumento {
  coleccion: Coleccion;
  id: number;
}

// Coordina la consulta, emisión y visualización de documentos internos.
export function Documentos() {
  const [coleccion, setColeccion] = useState<Coleccion>('facturas');
  const [filtro, setFiltro] = useState('');
  const [ventaFiltro, setVentaFiltro] = useState('');
  const [pagina, setPagina] = useState(1);
  const [seleccion, setSeleccion] = useState<SeleccionDocumento | null>(null);
  const [revision, setRevision] = useState(0);

  // Restablece la consulta de la venta asociada a una emisión pendiente.
  const alRecuperar = useCallback((ventaId: number) => {
    setColeccion('comprobantes');
    setFiltro(String(ventaId));
    setVentaFiltro(String(ventaId));
    setPagina(1);
    setSeleccion(null);
  }, []);

  function alEmitir(coleccionEmitida: Coleccion, documento: DetalleDocumento) {
    setSeleccion({
      coleccion: coleccionEmitida,
      id: documento.id,
    });

    setRevision((valor) => valor + 1);
  }

  const emision = useEmisionDocumento(coleccion, alRecuperar, alEmitir);

  const detalle = useLoad<DetalleDocumento>(
    seleccion ? `/${seleccion.coleccion}/${seleccion.id}` : null,
    revision,
  );

  function cambiarColeccion(valor: Coleccion) {
    if (emision.pendiente || emision.enviando || emision.recuperando) {
      return;
    }

    setColeccion(valor);
    setPagina(1);
    setSeleccion(null);
    emision.reiniciar();
  }

  function filtrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setVentaFiltro(filtro);
    setPagina(1);
    setSeleccion(null);
  }

  function quitarFiltro() {
    setFiltro('');
    setVentaFiltro('');
    setPagina(1);
  }

  return (
    <>
      <PageTitle
        title="Facturación interna"
        description="Emite, consulta e imprime facturas internas y comprobantes."
      />

      <section className="panel no-print" aria-label="Consulta de documentos">
        <div className="toolbar">
          <label>
            Documentos
            <select
              value={coleccion}
              disabled={Boolean(emision.pendiente) || emision.enviando || emision.recuperando}
              onChange={(event) => cambiarColeccion(event.target.value as Coleccion)}
            >
              <option value="facturas">Facturas internas</option>
              <option value="comprobantes">Comprobantes</option>
            </select>
          </label>

          {!emision.modoEmision && (
            <button
              type="button"
              className="button"
              disabled={emision.recuperando || (!emision.esFactura && !emision.claveSesion)}
              onClick={emision.abrir}
            >
              {emision.esFactura ? 'Emitir factura' : 'Emitir comprobante'}
            </button>
          )}
        </div>

        {emision.errorSesion && !emision.esFactura && (
          <p className="error" role="alert">
            {emision.errorSesion}
          </p>
        )}

        <form className="fields" onSubmit={filtrar}>
          <label>
            ID de venta
            <input
              type="number"
              min="1"
              max="4294967295"
              step="1"
              placeholder="Todas las ventas"
              value={filtro}
              onChange={(event) => setFiltro(event.target.value)}
            />
          </label>

          <button type="submit" className="secondary">
            Filtrar
          </button>

          {ventaFiltro && (
            <button
              type="button"
              className="secondary"
              onClick={quitarFiltro}
            >
              Quitar filtro
            </button>
          )}
        </form>

        <ListaDocumentos
          coleccion={coleccion}
          pagina={pagina}
          ventaFiltro={ventaFiltro}
          revision={revision}
          cambiarPagina={setPagina}
          seleccionar={(id) => setSeleccion({ coleccion, id })}
        />
      </section>

      <FormularioEmision emision={emision} />

      {emision.aviso && (
        <p role="status" className="notice no-print">
          {emision.aviso}
        </p>
      )}

      {seleccion && (
        <>
          <Result loading={detalle.loading} error={detalle.error} />

          {detalle.data && (
            <VistaDocumento documento={detalle.data} />
          )}
        </>
      )}
    </>
  );
}