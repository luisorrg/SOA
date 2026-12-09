import { API_PM07, apiRequest, clearAccessToken, saveAccessToken } from './api';

export interface AuthUser {
  id: number;
  nombre: string;
  usuario: string;
  correo: string;
  rolId: number;
  rol: string;
}

// Usuario de la sesión activa. Lo usan las pantallas que deben enviar
// usuarioId a los microservicios (compras, pedidos, movimientos, ventas...).
let usuarioSesion: AuthUser | null = null;

export function getSessionUser(): AuthUser | null {
  return usuarioSesion;
}

/** ID del usuario autenticado; lanza un error claro si la sesión no está lista. */
export function requireSessionUserId(): number {
  if (!usuarioSesion?.id) {
    throw new Error('No hay una sesión activa. Inicia sesión de nuevo.');
  }
  return usuarioSesion.id;
}

interface LoginResponse {
  token: string;
  usuario: AuthUser;
}

interface MeResponse {
  usuario: AuthUser;
}

export async function login(identificador: string, password: string): Promise<AuthUser> {
  const response = await apiRequest<LoginResponse>(API_PM07, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identificador, password }),
  });

  if (!response?.token || !response?.usuario?.id) {
    throw new Error('PM-07 devolvió una respuesta de autenticación incompleta.');
  }

  saveAccessToken(response.token);
  usuarioSesion = response.usuario;
  return response.usuario;
}

export async function getCurrentUser(): Promise<AuthUser> {
  const response = await apiRequest<MeResponse>(API_PM07, '/api/auth/me');
  if (!response?.usuario?.id) {
    throw new Error('No fue posible recuperar la sesión del usuario.');
  }
  usuarioSesion = response.usuario;
  return response.usuario;
}

export async function logout(): Promise<void> {
  try {
    await apiRequest<{ mensaje: string }>(API_PM07, '/api/auth/logout', { method: 'POST' });
  } finally {
    usuarioSesion = null;
    clearAccessToken();
  }
}
