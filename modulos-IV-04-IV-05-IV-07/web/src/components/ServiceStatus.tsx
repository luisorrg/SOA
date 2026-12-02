import { useServiceHealth } from '../hooks/useServiceHealth';

// Presenta el estado del servicio y la última comprobación.
export function ServiceStatus() {
  const { status, lastCheckedAt, refresh } = useServiceHealth();
  const checking = status === 'consultando';

  const indicator =
    status === 'disponible'
      ? 'healthy'
      : checking
        ? 'waiting'
        : 'down';

  const message = checking
    ? 'Comprobando conexión…'
    : `API ${status}`;

  return (
    <div className="home-status">
      <div className="health-line" role="status">
        <span className={`health-dot ${indicator}`} aria-hidden="true" />
        <span>{message}</span>
      </div>

      <button
        type="button"
        className="secondary"
        disabled={checking}
        onClick={refresh}
      >
        {checking ? 'Comprobando…' : 'Comprobar'}
      </button>

      {lastCheckedAt && (
        <span className="health-checked" role="status">
          Última comprobación:{' '}
          <time dateTime={lastCheckedAt.toISOString()}>
            {lastCheckedAt.toLocaleTimeString('es-MX', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: false,
            })}
          </time>
        </span>
      )}
    </div>
  );
}