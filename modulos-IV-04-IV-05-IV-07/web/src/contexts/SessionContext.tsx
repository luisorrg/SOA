import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

interface SessionProviderProps {
  token: string;
  children: ReactNode;
}

const SessionContext = createContext('');

// Comparte el token de sesión sin utilizar almacenamiento persistente.
export function SessionProvider({ token, children }: SessionProviderProps) {
  return (
    <SessionContext.Provider value={token}>
      {children}
    </SessionContext.Provider>
  );
}

// Obtiene el token de la sesión activa.
export function useSessionToken() {
  return useContext(SessionContext);
}