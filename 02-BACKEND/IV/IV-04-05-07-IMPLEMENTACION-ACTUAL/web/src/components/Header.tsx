import { navigation } from '../routes/navigation';
import type { NavigationPage } from '../routes/navigation';

interface HeaderProps {
  activePage: NavigationPage['id'];
  connected: boolean;
  onOpenSession: () => void;
}

// Presenta la navegación principal y el acceso a la sesión.
export function Header({ activePage, connected, onOpenSession }: HeaderProps) {
  return (
    <header className="site-header no-print">
      <div className="header-row wrap">
        <a href="#inicio" className="brand" aria-label="Cocina económica, inicio">
          Cocina económica
        </a>

        <nav aria-label="Principal">
          {navigation.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={item.id === activePage ? 'page' : undefined}
            >
              {item.name}
            </a>
          ))}
        </nav>

        <button type="button" className="session-trigger" onClick={onOpenSession}>
          <i
            aria-hidden="true"
            className={connected ? 'session-dot has-token' : 'session-dot'}
          />
          {connected ? 'Mi sesión' : 'Conectar'}
        </button>
      </div>
    </header>
  );
}