import { API_PM07, apiRequest } from './api';

export interface UsuarioApi {
  id: number;
  nombre: string;
  usuario: string;
  correo: string;
  telefono: string | null;
  rolId: number;
  rol: string;
  activo: number | boolean;
  estado?: string;
}

export interface CrearUsuarioPayload {
  nombre: string;
  usuario?: string;
  correo: string;
  telefono?: string;
  password: string;
  rolId: number;
}

export interface ActualizarUsuarioPayload {
  nombre: string;
  usuario: string;
  correo: string;
  telefono?: string;
}

export function listarUsuarios(): Promise<UsuarioApi[]> {
  return apiRequest<UsuarioApi[]>(API_PM07, '/api/usuarios');
}

export function crearUsuario(payload: CrearUsuarioPayload): Promise<UsuarioApi> {
  return apiRequest<UsuarioApi>(API_PM07, '/api/usuarios', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function actualizarUsuario(id: number, payload: ActualizarUsuarioPayload): Promise<UsuarioApi> {
  return apiRequest<UsuarioApi>(API_PM07, `/api/usuarios/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function cambiarEstadoUsuario(id: number, estado: 'activo' | 'inactivo') {
  return apiRequest<{ id: number; estado: string }>(API_PM07, `/api/usuarios/${id}/estado`, {
    method: 'PATCH',
    body: JSON.stringify({ estado }),
  });
}

export function cambiarRolUsuario(id: number, rolId: number) {
  return apiRequest<{ id: number; rolId: number; rol: string }>(API_PM07, `/api/usuarios/${id}/rol`, {
    method: 'PATCH',
    body: JSON.stringify({ rolId }),
  });
}
