import { useState } from 'react';
import type { FormEvent, RefObject } from 'react';

interface SessionDialogProps {
  dialogRef: RefObject<HTMLDialogElement | null>;
  connected: boolean;
  onConnect: (token: string) => void;
  onDisconnect: () => void;
}

// Presenta el formulario de conexión y desconexión de sesión.
export function SessionDialog({ dialogRef, connected, onConnect, onDisconnect }: SessionDialogProps) {
  const [draft, setDraft] = useState('');
  const token = draft.trim();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!token) {
      return;
    }

    onConnect(token);
  }

  return (
    <dialog
      ref={dialogRef}
      className="session-dialog"
      aria-labelledby="session-title"
      onClose={() => setDraft('')}
    >
      <form onSubmit={save}>
        <div className="dialog-heading">
          <h2 id="session-title">
            {connected ? 'Administrar sesión' : 'Conectar sesión'}
          </h2>

          <button
            type="button"
            className="close-dialog"
            aria-label="Cerrar"
            onClick={() => dialogRef.current?.close()}
          >
            ×
          </button>
        </div>

        <p>
          El token permanece en memoria hasta desconectarte o recargar la página.
        </p>

        <label>
          Token de acceso

          <input
            autoFocus
            required
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>

        <div className="dialog-actions">
          {connected && (
            <button type="button" className="secondary" onClick={onDisconnect}>
              Desconectar
            </button>
          )}

          <button type="submit" className="button" disabled={!token}>
            Guardar
          </button>
        </div>
      </form>
    </dialog>
  );
}