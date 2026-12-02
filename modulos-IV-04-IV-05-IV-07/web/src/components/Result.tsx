interface ResultProps {
  loading: boolean;
  error: string;
  empty?: boolean | string;
}

// Presenta los estados de las consultas realizadas a la API.
export function Result({ loading, error, empty }: ResultProps) {
  if (error) {
    return (
      <p className="error" role="alert">
        {error}
      </p>
    );
  }

  if (loading) {
    return (
      <p className="muted" role="status">
        Consultando…
      </p>
    );
  }

  if (empty) {
    return (
      <p className="notice" role="status">
        {typeof empty === 'string' ? empty : 'Sin registros para esta consulta.'}
      </p>
    );
  }

  return null;
}