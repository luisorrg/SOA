import { useEffect, useState } from 'react';

type HealthStatus = 'consultando' | 'disponible' | 'sin respuesta' | 'no disponible';

interface HealthReport {
  estado?: string;
  baseDatos?: string;
}

// Comprueba la disponibilidad del backend y la base de datos.
export function useServiceHealth() {
  const [status, setStatus] = useState<HealthStatus>('consultando');
  const [attempt, setAttempt] = useState(0);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    // Limita el tiempo de espera de la solicitud a siete segundos.
    const timeout = window.setTimeout(() => controller.abort(), 7000);

    async function check() {
      try {
        const response = await fetch('/health', {
          signal: controller.signal,
          cache: 'no-store',
        });

        if (!response.ok) {
          if (active) {
            setStatus('no disponible');
          }

          return;
        }

        const report: HealthReport = await response.json();

        if (active) {
          const available =
            report.estado === 'disponible' &&
            report.baseDatos === 'disponible';

          setStatus(available ? 'disponible' : 'no disponible');
        }
      } catch {
        if (active) {
          setStatus('sin respuesta');
        }
      } finally {
        window.clearTimeout(timeout);

        if (active) {
          setLastCheckedAt(new Date());
        }
      }
    }

    void check();

    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [attempt]);

  function refresh() {
    if (status === 'consultando') {
      return;
    }

    setStatus('consultando');
    setAttempt((value) => value + 1);
  }

  return {
    status,
    lastCheckedAt,
    refresh,
  };
}