const API_IV1 =
  localStorage.getItem('fe03-iv1') || import.meta.env.VITE_IV01_URL || 'http://localhost:3000';

export const API_PM07 =
  import.meta.env.VITE_PM07_URL || 'http://localhost:3008';

export const AUTH_TOKEN_KEY = 'soa_access_token';

export function getAccessToken(): string | null {
  return sessionStorage.getItem(AUTH_TOKEN_KEY);
}

export function saveAccessToken(token: string): void {
  sessionStorage.setItem(AUTH_TOKEN_KEY, token);
}

export function clearAccessToken(): void {
  sessionStorage.removeItem(AUTH_TOKEN_KEY);
}

export async function apiRequest<T>(
  baseUrl: string,
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  const token = getAccessToken();

  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl.replace(/\/$/, '')}${endpoint}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(
      `No se pudo conectar con el servidor: ${baseUrl}. Verifica que el backend esté iniciado y que CORS permita la conexión.`
    );
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && endpoint !== '/api/auth/login') {
      clearAccessToken();
      window.dispatchEvent(new CustomEvent('soa:unauthorized'));
    }
    // NestJS responde con `message`; la API de ventas (IV-04/05/07) con `mensaje`.
    const detalle = data?.message ?? data?.mensaje;
    const message = Array.isArray(detalle) ? detalle.join(', ') : detalle;
    throw new Error(message || data?.error || `Error HTTP ${response.status}`);
  }
  return data as T;
}

export { API_IV1 };

/** fetch compatible que adjunta la sesión PM-07 a las llamadas directas de los módulos. */
export async function authFetch(input: RequestInfo | URL, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  const token = getAccessToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(input, { ...options, headers });
  if (response.status === 401) {
    clearAccessToken();
    window.dispatchEvent(new CustomEvent('soa:unauthorized'));
  }
  return response;
}

/** Descarga un archivo protegido (PDF, XML…) con la sesión actual y lo guarda en el equipo. */
export async function downloadFile(baseUrl: string, endpoint: string, fileName: string): Promise<void> {
  const response = await authFetch(`${baseUrl.replace(/\/$/, '')}${endpoint}`);

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const detalle = data?.message ?? data?.mensaje;
    throw new Error((Array.isArray(detalle) ? detalle.join(', ') : detalle) || `No se pudo descargar (HTTP ${response.status}).`);
  }

  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
