import { Ventas, Pagos } from '../pages/Caja';
import { Compras } from '../pages/Compras';
import { Documentos } from '../pages/Documentos';
import { Home } from '../pages/Home';

// Configuración centralizada de las rutas de navegación.
export const navigation = [
  { id: 'inicio', name: 'Inicio', view: Home },
  { id: 'ventas', name: 'Ventas', view: Ventas },
  { id: 'pagos', name: 'Pagos', view: Pagos },
  { id: 'facturacion', name: 'Facturación interna', view: Documentos },
  { id: 'compras', name: 'Reporte de compras', view: Compras },
] as const;

export type NavigationPage = (typeof navigation)[number];

// Resuelve la ruta solicitada y utiliza Inicio como alternativa.
export function currentPage(): NavigationPage {
  const hash = window.location.hash.slice(1);

  return navigation.find((page) => page.id === hash) ?? navigation[0];
}
