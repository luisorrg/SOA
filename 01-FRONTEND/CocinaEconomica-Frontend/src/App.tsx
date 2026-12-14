import { useCallback, useEffect, useState } from 'react';
import MainLayout from './layout/MainLayout';
import Dashboard from './pages/Dashboard';
import Login from './modules/FE01-Administracion/Login';
import { clearAccessToken, getAccessToken } from './services/api';
import { getCurrentUser, logout as closeSession, type AuthUser } from './services/auth.service';
import { puedeVer, rolesDePagina } from './services/permisos';
import { Lock } from 'lucide-react';

// FE01 - Administración
import Usuarios from './modules/FE01-Administracion/usuarios/Usuarios';
import Perfiles from './modules/FE01-Administracion/perfiles/Perfiles';
import Platillos from './modules/FE01-Administracion/platillos/Platillos';
import MenuDia from './modules/FE01-Administracion/menu/MenuDia';

// FE02 - Pedidos y Cocina
import Pedidos from './modules/FE02-Pedidos-Cocina/Pedidos';
import VistaCocina from './modules/FE02-Pedidos-Cocina/VistaCocina';
import LotesPorciones from './modules/FE02-Pedidos-Cocina/LotesPorciones';
import AvisosFaltantes from './modules/FE02-Pedidos-Cocina/AvisosFaltantes';

// FE03 - Inventario y Compras
import Inventario from './modules/FE03-Inventario-Compras/inventario/Inventario';
import Lotes from './modules/FE03-Inventario-Compras/lotes/Lotes';
import Movimientos from './modules/FE03-Inventario-Compras/movimientos/Movimientos';
import Compras from './modules/FE03-Inventario-Compras/compras/Compras';
import Proveedores from './modules/FE03-Inventario-Compras/proveedores/Proveedores';

// FE04 - Ventas y Reportes
import Ventas from './modules/FE04-Ventas-Reportes/ventas/Ventas';
import Pagos from './modules/FE04-Ventas-Reportes/pagos/Pagos';
import Facturacion from './modules/FE04-Ventas-Reportes/facturacion/Facturacion';
import Clientes from './modules/FE04-Ventas-Reportes/clientes/Clientes';
import Reportes from './modules/FE04-Ventas-Reportes/reportes/Reportes';

function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    const restore = async () => {
      if (!getAccessToken()) {
        if (active) setCheckingSession(false);
        return;
      }
      try {
        const current = await getCurrentUser();
        if (active) setUser(current);
      } catch {
        clearAccessToken();
        if (active) setUser(null);
      } finally {
        if (active) setCheckingSession(false);
      }
    };
    void restore();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => setUser(null);
    window.addEventListener('soa:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('soa:unauthorized', handleUnauthorized);
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await closeSession();
    } catch {
      // La sesión local se elimina incluso si PM-07 no está disponible.
      clearAccessToken();
    } finally {
      setUser(null);
    }
  }, []);

  const renderPage = (page: string) => {
    // Aunque el menú ya oculta lo no permitido, cada pantalla vuelve a validar el rol.
    if (!puedeVer(page, user?.rol)) {
      return <AccesoRestringido page={page} rol={user?.rol} />;
    }

    switch (page) {
      case 'dashboard': return <Dashboard />;
      case 'usuarios': return <Usuarios />;
      case 'perfiles': return <Perfiles />;
      case 'platillos': return <Platillos />;
      case 'menu': return <MenuDia />;
      case 'pedidos': return <Pedidos />;
      case 'vista-cocina': return <VistaCocina />;
      case 'preparacion': return <LotesPorciones />;
      case 'faltantes': return <AvisosFaltantes />;
      case 'existencias': return <Inventario />;
      case 'lotes': return <Lotes />;
      case 'movimientos': return <Movimientos />;
      case 'compras': return <Compras />;
      case 'proveedores': return <Proveedores />;
      case 'ventas': return <Ventas />;
      case 'pagos': return <Pagos />;
      case 'clientes': return <Clientes />;
      case 'facturacion': return <Facturacion />;
      case 'reportes': return <Reportes />;
      
      default: return <Dashboard />;
    }
  };

  if (checkingSession) {
    return <div className="auth-loading" role="status">Verificando sesión...</div>;
  }

  if (!user) {
    return <Login onAuthenticated={setUser} />;
  }

  return (
    <MainLayout
      renderPage={renderPage}
      onLogout={handleLogout}
      userName={user.nombre}
      userRole={user.rol}
    />
  );
}

function AccesoRestringido({ page, rol }: { page: string; rol?: string }) {
  return (
    <section className="module-placeholder">
      <div className="module-placeholder-icon"><Lock size={22} /></div>
      <h2>Acceso restringido</h2>
      <p>
        Tu perfil ({rol ?? 'sin rol'}) no tiene acceso a esta sección.
        Disponible para: {rolesDePagina(page)}.
      </p>
    </section>
  );
}

type ModulePlaceholderProps = { title: string; description: string };
function ModulePlaceholder({ title, description }: ModulePlaceholderProps) {
  return (
    <section className="module-placeholder">
      <div className="module-placeholder-icon"><span>✦</span></div>
      <h2>{title}</h2>
      <p>{description}</p>
    </section>
  );
}

export default App;
