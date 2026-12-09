import { useState } from 'react';
import type { FormEvent } from 'react';

export interface FiltrosCompra {
  desde: string;
  hasta: string;
  proveedorId: string;
  estado: string;
  orden: string;
  direccion: string;
}

interface FiltrosComprasProps {
  inicial: FiltrosCompra;
  aplicar: (filtros: FiltrosCompra) => void;
}

const estados = ['REGISTRADA', 'RECIBIDA', 'RECIBIDA_PARCIAL', 'CANCELADA'];

// Gestiona los criterios de búsqueda del reporte de compras.
export function FiltrosCompras({ inicial, aplicar }: FiltrosComprasProps) {
  const [filtros, setFiltros] = useState(inicial);

  function cambiar(campo: keyof FiltrosCompra, valor: string) {
    setFiltros((anterior) => ({ ...anterior, [campo]: valor }));
  }

  function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    aplicar({ ...filtros });
  }

  function limpiar() {
    setFiltros(inicial);
    aplicar(inicial);
  }

  return (
    <section className="panel" aria-label="Filtros de compras">
      <h2>Filtros de consulta</h2>

      <form className="fields" onSubmit={enviar}>
        <label>
          Desde
          <input
            type="date"
            value={filtros.desde}
            max={filtros.hasta || undefined}
            onChange={(event) => cambiar('desde', event.target.value)}
          />
        </label>

        <label>
          Hasta
          <input
            type="date"
            value={filtros.hasta}
            min={filtros.desde || undefined}
            onChange={(event) => cambiar('hasta', event.target.value)}
          />
        </label>

        <label>
          ID de proveedor
          <input
            type="number"
            min="1"
            max="4294967295"
            step="1"
            value={filtros.proveedorId}
            onChange={(event) => cambiar('proveedorId', event.target.value)}
          />
        </label>

        <label>
          Estado
          <select
            value={filtros.estado}
            onChange={(event) => cambiar('estado', event.target.value)}
          >
            <option value="">Todos los estados</option>

            {estados.map((estado) => (
              <option key={estado} value={estado}>
                {estado.replace('_', ' ')}
              </option>
            ))}
          </select>
        </label>

        <label>
          Ordenar por
          <select
            value={filtros.orden}
            onChange={(event) => cambiar('orden', event.target.value)}
          >
            <option value="fecha">Fecha</option>
            <option value="registrado">Importe registrado</option>
            <option value="recibido">Importe recibido</option>
          </select>
        </label>

        <label>
          Dirección
          <select
            value={filtros.direccion}
            onChange={(event) => cambiar('direccion', event.target.value)}
          >
            <option value="desc">Descendente</option>
            <option value="asc">Ascendente</option>
          </select>
        </label>

        <button type="submit" className="button">
          Aplicar filtros
        </button>

        <button type="button" className="secondary" onClick={limpiar}>
          Limpiar
        </button>
      </form>
    </section>
  );
}