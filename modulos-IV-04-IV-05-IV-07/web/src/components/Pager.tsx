interface PagerProps {
  pagina: number;
  limite: number;
  total: number;
  onPage: (pagina: number) => void;
}

// Controla la navegación entre páginas de registros.
export function Pager({ pagina, limite, total, onPage }: PagerProps) {
  const totalPaginas = Math.max(1, Math.ceil(total / limite));

  if (total <= limite && pagina === 1) {
    return null;
  }

  return (
    <nav aria-label="Paginación" className="pages">
      <span>Página {pagina} de {totalPaginas}</span>

      <button
        type="button"
        className="secondary"
        disabled={pagina <= 1}
        onClick={() => onPage(pagina - 1)}
      >
        Anterior
      </button>

      <button
        type="button"
        className="secondary"
        disabled={pagina >= totalPaginas}
        onClick={() => onPage(pagina + 1)}
      >
        Siguiente
      </button>
    </nav>
  );
}