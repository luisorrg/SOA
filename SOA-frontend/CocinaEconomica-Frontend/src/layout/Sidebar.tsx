
import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  ChefHat,
  CalendarDays,
  Package,
  CalendarClock,
  ArrowLeftRight,
  ShoppingCart,
  Truck,
  ClipboardList,
  CookingPot,
  Layers,
  AlertTriangle,
  Receipt,
  Wallet,
  FileText,
  ChartNoAxesCombined,
  Settings,
  LogOut,
  ChevronDown
} from 'lucide-react';

import './sidebar.css';

type SidebarProps = {
  activePage: string;
  onNavigate: (page: string) => void;
  onLogout: () => void;
};

const sections = [
  {
    id: 'administracion',
    label: 'Administración',
    icon: Users,
    items: [
      { id: 'usuarios', label: 'Usuarios', icon: Users },
      { id: 'perfiles', label: 'Perfiles y permisos', icon: ShieldCheck },
      { id: 'platillos', label: 'Platillos', icon: ChefHat },
      { id: 'menu', label: 'Menú del día', icon: CalendarDays }
    ]
  },
  {
    id: 'inventario',
    label: 'Inventario y compras',
    icon: Package,
    items: [
      { id: 'existencias', label: 'Inventario', icon: Package },
      { id: 'lotes', label: 'Lotes y caducidades', icon: CalendarClock },
      { id: 'movimientos', label: 'Movimientos', icon: ArrowLeftRight },
      { id: 'compras', label: 'Compras', icon: ShoppingCart },
      { id: 'proveedores', label: 'Proveedores', icon: Truck }
    ]
  },
  {
    id: 'cocina',
    label: 'Pedidos y cocina',
    icon: CookingPot,
    items: [
      { id: 'pedidos', label: 'Captura y seguimiento de pedidos', icon: ClipboardList },
      { id: 'vista-cocina', label: 'Vista de cocina', icon: CookingPot },
      { id: 'preparacion', label: 'Lotes y porciones', icon: Layers },
      { id: 'faltantes', label: 'Avisos de faltantes', icon: AlertTriangle }
    ]
  },
  {
    id: 'ventas',
    label: 'Ventas y reportes',
    icon: ChartNoAxesCombined,
    items: [
      { id: 'ventas', label: 'Ventas', icon: Receipt },
      { id: 'pagos', label: 'Pagos', icon: Wallet },
      { id: 'facturacion', label: 'Facturación', icon: FileText },
      { id: 'reportes', label: 'Reportes de ventas y compras', icon: ChartNoAxesCombined }
    ]
  }
];

export default function Sidebar({
  activePage,
  onNavigate,
  onLogout
}: SidebarProps) {
  const activeSection = sections.find(section =>
    section.items.some(item => item.id === activePage)
  )?.id;

  const [expanded, setExpanded] = useState<string | null>(
    activeSection ?? null
  );

  useEffect(() => {
    if (activeSection) {
      setExpanded(activeSection);
    }
  }, [activeSection]);

  function toggleSection(id: string) {
    setExpanded(current => current === id ? null : id);
  }

  return (
    <aside className="app-sidebar">
      <div className="app-brand">
        <div className="app-brand-icon">
          <ChefHat size={26} strokeWidth={1.8} />
        </div>

        <div className="app-brand-text">
          <b>COCINA ECONÓMICA</b>
          <small>SISTEMA DE GESTIÓN</small>
        </div>
      </div>

      <div className="app-sidebar-content">
        <span className="app-sidebar-label">MENÚ PRINCIPAL</span>

        <button
          className={`app-nav-item ${activePage === 'dashboard' ? 'active' : ''}`}
          onClick={() => onNavigate('dashboard')}
        >
          <LayoutDashboard size={19} />
          <span>Panel principal</span>
        </button>

        <div className="app-nav-sections">
          {sections.map(section => {
            const Icon = section.icon;
            const isExpanded = expanded === section.id;

            return (
              <div className="app-nav-group" key={section.id}>
                <button
                  className={`app-nav-item app-nav-parent ${
                    isExpanded ? 'expanded' : ''
                  }`}
                  onClick={() => toggleSection(section.id)}
                  aria-expanded={isExpanded}
                >
                  <Icon size={19} />
                  <span>{section.label}</span>

                  <ChevronDown
                    className={`app-chevron ${isExpanded ? 'rotated' : ''}`}
                    size={17}
                  />
                </button>

                {isExpanded && (
                  <div className="app-submenu">
                    {section.items.map(item => {
                      const ItemIcon = item.icon;
                      const isActive = activePage === item.id;

                      return (
                        <button
                          key={item.id}
                          className={`app-subitem ${isActive ? 'active' : ''}`}
                          onClick={() => onNavigate(item.id)}
                          aria-current={isActive ? 'page' : undefined}
                        >
                          <ItemIcon size={17} strokeWidth={1.8} />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="app-sidebar-footer">
        <button
          className={`app-nav-item ${activePage === 'configuracion' ? 'active' : ''}`}
          onClick={() => onNavigate('configuracion')}
        >
          <Settings size={19} />
          <span>Configuración</span>
        </button>

        <button className="app-nav-item logout" onClick={onLogout}>
          <LogOut size={19} />
          <span>Cerrar sesión</span>
        </button>

        <div className="app-sidebar-version">
          <span>COCINA ECONÓMICA</span>
          <small>Sistema integrado de gestión</small>
        </div>
      </div>
    </aside>
  );
}
