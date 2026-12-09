import { useRef, useState } from 'react';

// Administra la sesión y el diálogo de acceso.
export function useSession() {
  // Mantiene el token únicamente en memoria.
  const [token, setToken] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null);

  function openSession() {
    dialogRef.current?.showModal();
  }

  function connectSession(accessToken: string) {
    const normalizedToken = accessToken.trim();

    if (!normalizedToken) {
      return;
    }

    setToken(normalizedToken);
    dialogRef.current?.close();
  }

  function disconnectSession() {
    setToken('');
    dialogRef.current?.close();
  }

  return {
    token,
    dialogRef,
    openSession,
    connectSession,
    disconnectSession,
  };
}