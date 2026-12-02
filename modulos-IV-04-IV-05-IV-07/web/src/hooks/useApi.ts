import { useCallback } from 'react';
import { request } from '../api';
import type { Opciones } from '../api';
import { useSessionToken } from '../contexts/SessionContext';

// Proporciona acceso autenticado a la API REST.
export function useApi() {
  const token = useSessionToken();

  // Mantiene estable la función de consulta mientras no cambie el token.
  return useCallback(
    <T,>(ruta: string, opciones?: Opciones) => request<T>(token, ruta, opciones),
    [token],
  );
}