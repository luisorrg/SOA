import MainLayout from './layout/MainLayout';
import Dashboard from './pages/Dashboard';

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
import Reportes from './modules/FE04-Ventas-Reportes/reportes/Reportes';

function App() {
  const renderPage = (page: string) => {
    switch (page) {

      // PANEL PRINCIPAL
      case 'dashboard':
        return <Dashboard />;

      // ADMINISTRACIÓN - FE01
      case 'usuarios':
        return <Usuarios />;

      case 'perfiles':
        return <Perfiles />;

      case 'platillos':
        return <Platillos />;

      case 'menu':
        return <MenuDia />;

      // PEDIDOS Y COCINA - FE02
      case 'pedidos':
        return <Pedidos />;

      case 'vista-cocina':
        return <VistaCocina />;

      case 'preparacion':
        return <LotesPorciones />;

      case 'faltantes':
        return <AvisosFaltantes />;

      // INVENTARIO Y COMPRAS - FE03
      case 'existencias':
        return <Inventario />;

      case 'lotes':
        return <Lotes />;

      case 'movimientos':
        return <Movimientos />;

      case 'compras':
        return <Compras />;

      case 'proveedores':
        return <Proveedores />;

      // VENTAS Y REPORTES - FE04
      case 'ventas':
        return <Ventas />;

      case 'pagos':
        return <Pagos />;

      case 'facturacion':
        return <Facturacion />;

      case 'reportes':
        return <Reportes />;

      // CONFIGURACIÓN
      case 'configuracion':
        return (
          <ModulePlaceholder
            title="Configuración"
            description="Configuración general del sistema."
          />
        );

      default:
        return <Dashboard />;
    }
  };

  return (
    <MainLayout
      renderPage={renderPage}
      onLogout={() => {}}
      userName="Administrador"
      userRole="Administrador"
    />
  );
}

type ModulePlaceholderProps = {
  title: string;
  description: string;
};

function ModulePlaceholder({
  title,
  description
}: ModulePlaceholderProps) {
  return (
    <section className="module-placeholder">
      <div className="module-placeholder-icon">
        <span>✦</span>
      </div>

      <h2>{title}</h2>
      <p>{description}</p>
    </section>
  );
}

export default App;