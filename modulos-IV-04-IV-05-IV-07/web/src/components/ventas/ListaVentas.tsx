import { useState } from 'react';
import type { Lista, Venta } from '../../types';
import { Money } from '../Money';
import { Pager } from '../Pager';
import { Result } from '../Result';
import { useLoad } from '../../hooks/useLoad';

interface ListaVentasProps {
  seleccionado: number | null;
  elegir: (id: number) => void;
  revision: number;
}

const estados = ['PENDIENTE', 'PARCIAL', 'PAGADA', 'CANCELADA', 'REEMBOLSADA'];
const porPagina = 10;

// Presenta el listado de ventas con filtros y paginación.
export function ListaVentas({ seleccionado, elegir, revision }: ListaVentasProps) {
  const [pagina, irPagina] = useState(1);
  const [estado, filtrar] = useState('');

  const consulta = new URLSearchParams({
    pagina: String(pagina),
    limite: String(porPagina),
  });

  if (estado) {
    consulta.set('estado', estado);
  }

  const lista = useLoad<Lista<Venta>>(`/ventas?${consulta}`, revision);
  const filas = lista.data?.datos ?? [];

  function cambiarEstado(valor: string) {
    filtrar(valor);
    irPagina(1);
  }

  return (
    <section className="panel" aria-label="Listado de ventas">
      <div className="toolbar">
        <h2>Ventas registradas</h2>

        <label>
          Estado
          <select
            value={estado}
            onChange={(event) => cambiarEstado(event.target.value)}
          >
            <option value="">Todos los estados</option>

            {estados.map((valor) => (
              <option key={valor} value={valor}>
                {valor}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Result
        loading={lista.loading}
        error={lista.error}
        empty={!lista.loading && !lista.error && filas.length === 0}
      />

      {filas.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Folio de venta</th>
                <th scope="col">Pedido</th>
                <th scope="col">Estado</th>
                <th scope="col">Total</th>
                <th scope="col">Pagado</th>
                <th scope="col">Saldo</th>
              </tr>
            </thead>

            <tbody>
              {filas.map((venta) => (
                <tr key={venta.id} aria-selected={seleccionado === venta.id}>
                  <td>
                    <button
                      type="button"
                      className="secondary"
                      aria-pressed={seleccionado === venta.id}
                      onClick={() => elegir(venta.id)}
                    >
                      {venta.folio}
                    </button>
                  </td>

                  <td>#{venta.pedidoId}</td>

                  <td>
                    <span className="badge">{venta.estado}</span>
                  </td>

                  <td>
                    <Money value={venta.total} />
                  </td>

                  <td>
                    <Money value={venta.pagado} />
                  </td>

                  <td>
                    <Money value={venta.saldo} />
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
          limite={porPagina}
          total={lista.data.total}
          onPage={irPagina}
        />
      )}
    </section>
  );
}