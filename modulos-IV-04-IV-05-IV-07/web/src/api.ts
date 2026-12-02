export interface Opciones {
  method?: 'POST';
  body?: unknown;
  key?: string;
  signal?: AbortSignal;
}

export async function request<T>(token: string, ruta: string, opciones: Opciones = {}): Promise<T> {
  if (!token) {
    throw new Error('Conecta una sesión para consultar este módulo.');
  }

  const headers = new Headers({
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  });

  if (opciones.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  // Envía la clave de idempotencia para el control de solicitudes duplicadas.
  if (opciones.key) {
    headers.set('Idempotency-Key', opciones.key);
  }

  const endpoint = ruta.startsWith('/') ? ruta : `/${ruta}`;

  const response = await fetch(`/api${endpoint}`, {
    method: opciones.method ?? 'GET',
    headers,
    body: opciones.body === undefined ? undefined : JSON.stringify(opciones.body),
    cache: 'no-store',
    signal: opciones.signal,
  });

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(obtenerMensajeError(payload, response.status));
  }

  if (payload === null) {
    throw new Error('El servidor devolvió una respuesta inesperada.');
  }

  return payload as T;
}

// Normaliza los errores devueltos por la API y conserva su identificador.
function obtenerMensajeError(payload: unknown, status: number): string {
  const mensajePredeterminado = `No se pudo completar la solicitud (HTTP ${status}).`;

  if (typeof payload !== 'object' || payload === null) {
    return mensajePredeterminado;
  }

  const mensaje = 'mensaje' in payload ? payload.mensaje : undefined;
  const solicitudId = 'solicitudId' in payload ? payload.solicitudId : undefined;

  let detalle = '';

  if (Array.isArray(mensaje)) {
    detalle = mensaje.filter((item) => typeof item === 'string').join('. ');
  } else if (typeof mensaje === 'string') {
    detalle = mensaje;
  }

  const referencia =
    solicitudId && (typeof solicitudId === 'string' || typeof solicitudId === 'number')
      ? ` · Solicitud ${solicitudId}`
      : '';

  return `${detalle || mensajePredeterminado}${referencia}`;
}