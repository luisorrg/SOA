import { useCallback, useEffect, useState } from 'react';
import { useApi } from './useApi';

interface EstadoCarga<T> {
  api: ReturnType<typeof useApi>;
  ruta: string | null;
  revision: number;
  contador: number;
  data: T | null;
  error: string;
}

// Gestiona la consulta y actualización de datos desde la API REST.
export function useLoad<T>(ruta: string | null, revision = 0) {
  const api = useApi();

  const [contador, setContador] = useState(0);
  const [estado, setEstado] = useState<EstadoCarga<T> | null>(null);

  const reload = useCallback(() => {
    setContador((valor) => valor + 1);
  }, []);

  useEffect(() => {
    if (!ruta) {
      return;
    }

    const controller = new AbortController();
    const consulta = { api, ruta, revision, contador };

    api<T>(ruta, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setEstado({
            ...consulta,
            data,
            error: '',
          });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setEstado({
            ...consulta,
            data: null,
            error: error instanceof Error ? error.message : 'Sin conexión con la API.',
          });
        }
      });

    // Cancela las solicitudes pendientes al cambiar la consulta o desmontar el componente.
    return () => controller.abort();
  }, [api, ruta, revision, contador]);

  // Evita presentar resultados de consultas anteriores.
  const consultaActual =
    estado?.api === api &&
    estado.ruta === ruta &&
    estado.revision === revision &&
    estado.contador === contador
      ? estado
      : null;

  return {
    data: consultaActual?.data ?? null,
    error: consultaActual?.error ?? '',
    loading: Boolean(ruta && !consultaActual),
    reload,
  };
}