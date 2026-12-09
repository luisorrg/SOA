import { useState } from 'react';
import { PageTitle } from '../components/PageTitle';
import { ListaVentas } from '../components/ventas/ListaVentas';
import { NuevaVenta } from '../components/ventas/NuevaVenta';
import { VentaSeleccionada } from '../components/ventas/VentaSeleccionada';
import { RegistroPago } from './RegistroPago';

// Coordina la generación, consulta y selección de ventas.
export function Ventas() {
  const [id, elegir] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);

  function actualizar() {
    setRevision((valor) => valor + 1);
  }

  function seleccionarVentaCreada(idCreada: number) {
    elegir(idCreada);
    actualizar();
  }

  return (
    <>
      <PageTitle
        title="Ventas"
        description="Genera ventas desde pedidos y consulta sus partidas e importes."
      />

      <NuevaVenta creada={seleccionarVentaCreada} />

      <ListaVentas
        seleccionado={id}
        elegir={elegir}
        revision={revision}
      />

      {id !== null && (
        <VentaSeleccionada
          key={id}
          id={id}
          revision={revision}
          actualizar={actualizar}
        />
      )}
    </>
  );
}

// Coordina la selección de ventas y el registro de pagos.
export function Pagos() {
  const [id, elegir] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);

  function actualizar() {
    setRevision((valor) => valor + 1);
  }

  return (
    <>
      <PageTitle
        title="Pagos"
        description="Consulta el historial de pagos y registra abonos."
      />

      <ListaVentas
        seleccionado={id}
        elegir={elegir}
        revision={revision}
      />

      {id !== null && (
        <RegistroPago
          key={id}
          id={id}
          revision={revision}
          actualizar={actualizar}
        />
      )}
    </>
  );
}
