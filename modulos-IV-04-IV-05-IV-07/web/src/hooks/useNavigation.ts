import { useEffect, useRef, useState } from 'react';
import { currentPage } from '../routes/navigation';

// Administra la navegación y el título de la página activa.
export function useNavigation() {
  const [page, setPage] = useState(currentPage);
  const mainRef = useRef<HTMLElement>(null);

  // Sincroniza los cambios de ruta, el foco y el desplazamiento.
  useEffect(() => {
    function navigate() {
      setPage(currentPage());
      mainRef.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }

    window.addEventListener('hashchange', navigate);

    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  useEffect(() => {
    document.title = `${page.name} · Cocina económica`;
  }, [page.name]);

  return {
    page,
    mainRef,
  };
}