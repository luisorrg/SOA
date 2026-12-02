import type { ReactNode, RefObject } from 'react';
import type { NavigationPage } from '../routes/navigation';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';

interface MainLayoutProps {
  children: ReactNode;
  mainRef: RefObject<HTMLElement | null>;
  activePage: NavigationPage['id'];
  connected: boolean;
  onOpenSession: () => void;
}

// Define la estructura visual compartida por los módulos.
export function MainLayout({ children, mainRef, activePage, connected, onOpenSession }: MainLayoutProps) {
  const workspace = activePage === 'inicio' ? 'home' : 'module';

  return (
    <>
      {/* Facilita el acceso al contenido mediante el teclado. */}
      <a
        className="skip-link"
        href="#contenido"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
      >
        Saltar al contenido
      </a>

      <Header
        activePage={activePage}
        connected={connected}
        onOpenSession={onOpenSession}
      />

      <main
        ref={mainRef}
        id="contenido"
        tabIndex={-1}
        className={`wrap workspace ${workspace}`}
      >
        {children}
      </main>

      <Footer />
    </>
  );
}