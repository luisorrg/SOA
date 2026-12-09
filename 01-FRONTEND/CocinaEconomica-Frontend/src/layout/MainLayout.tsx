import { useState } from 'react';
import { Bell, Menu, Search, UserCircle } from 'lucide-react';
import Sidebar from './Sidebar';
import './main-layout.css';
type MainLayoutProps = {
  renderPage: (page: string) => React.ReactNode;
  onLogout: () => void;
  userName?: string;
  userRole?: string;
};

const pageTitles: Record<string, string> = {
  dashboard: 'Panel principal',
  usuarios: 'Usuarios',
  perfiles: 'Perfiles y permisos',
  platillos: 'Platillos',
  menu: 'Menú del día',
  existencias: 'Inventario',
  lotes: 'Lotes y caducidades',
  movimientos: 'Movimientos',
  compras: 'Compras',
  proveedores: 'Proveedores',
  pedidos: 'Pedidos',
  'vista-cocina': 'Vista de cocina',
  preparacion: 'Lotes y porciones',
  faltantes: 'Avisos de faltantes',
  ventas: 'Ventas',
  pagos: 'Pagos',
  facturacion: 'Facturación',
  reportes: 'Reportes',
  configuracion: 'Configuración',
};

export default function MainLayout({
  renderPage,
  onLogout,
  userName = 'Usuario',
  userRole = 'Administrador',
}: MainLayoutProps) {
  const [activePage, setActivePage] = useState('dashboard');

  return (
    <div className="app-layout">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        onLogout={onLogout}
      />

      <main className="app-main">
        <header className="app-topbar">
          <div className="app-topbar-left">
            <div className="app-breadcrumb">
              <span>COCINA ECONÓMICA</span>
              <span>/</span>
              <strong>{pageTitles[activePage] || 'Panel principal'}</strong>
            </div>

            <h1>{pageTitles[activePage] || 'Panel principal'}</h1>
          </div>

          <div className="app-topbar-right">
            <button className="app-icon-button" aria-label="Notificaciones">
              <Bell size={19} />
            </button>

            <div className="app-user">
              <div className="app-user-avatar">
                <UserCircle size={27} />
              </div>

              <div className="app-user-info">
                <strong>{userName}</strong>
                <span>{userRole}</span>
              </div>
            </div>
          </div>
        </header>

        <section className="app-content">
          {renderPage(activePage)}
        </section>
      </main>
    </div>
  );
}