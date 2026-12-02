import { useState } from 'react';
import type { FormEvent } from 'react';
import type { DetalleVenta } from '../../types';
import { useApi } from '../../hooks/useApi';

interface NuevaVentaProps {
  creada: (id: number) => void;
}

// Gestiona la generación de una venta a partir de un pedido.
export function NuevaVenta({ creada }: NuevaVentaProps) {
  const api = useApi();
  const [pedido, setPedido] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');

  async function generar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (enviando || !window.confirm(`¿Generar la venta del pedido #${pedido}?`)) {
      return;
    }

    setEnviando(true);
    setError('');

    try {
      const venta = await api<DetalleVenta>('/ventas', {
        method: 'POST',
        body: { pedidoId: Number(pedido) },
      });

      setPedido('');
      creada(venta.id);
    } catch (fallo) {
      setError(
        fallo instanceof Error
          ? fallo.message
          : 'No se pudo completar la operación.',
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="panel">
      <h2>Generar venta</h2>

      <form className="fields" onSubmit={generar}>
        <label>
          Número de pedido
          <input
            type="number"
            min="1"
            max="4294967295"
            step="1"
            required
            value={pedido}
            onChange={(event) => setPedido(event.target.value)}
          />
        </label>

        <button type="submit" className="button" disabled={enviando}>
          {enviando ? 'Generando…' : 'Generar venta'}
        </button>
      </form>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}