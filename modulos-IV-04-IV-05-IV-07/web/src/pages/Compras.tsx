import { useState } from 'react';
import { PageTitle } from '../components/PageTitle';
import { FiltrosCompras } from '../components/compras/FiltrosCompras';
import type { FiltrosCompra } from '../components/compras/FiltrosCompras';
import { ListaCompras } from '../components/compras/ListaCompras';
import { DetalleCompra } from '../components/compras/DetalleCompra';

const inicial: FiltrosCompra = {
  desde: '',
  hasta: '',
  proveedorId: '',
  estado: '',
  orden: 'fecha',
  direccion: 'desc',
};

// Coordina los filtros, la paginación y el detalle del reporte de compras.
export function Compras() {
  const [filtros, setFiltros] = useState(inicial);
  const [pagina, setPagina] = useState(1);
  const [id, setId] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);

  function aplicarFiltros(valores: FiltrosCompra) {
    setFiltros(valores);
    setPagina(1);
    setId(null);

    // Fuerza una nueva consulta incluso si los filtros no cambiaron.
    setRevision((valor) => valor + 1);
  }

  function cambiarPagina(valor: number) {
    setPagina(valor);
    setId(null);
  }

  return (
    <>
      <PageTitle
        title="Reporte de compras"
        description="Consulta las compras y los importes recibidos por periodo y proveedor."
      />

      <FiltrosCompras
        inicial={inicial}
        aplicar={aplicarFiltros}
      />

      <ListaCompras
        filtros={filtros}
        pagina={pagina}
        revision={revision}
        seleccionado={id}
        seleccionar={setId}
        cambiarPagina={cambiarPagina}
      />

      {id !== null && <DetalleCompra key={id} id={id} />}
    </>
  );
}