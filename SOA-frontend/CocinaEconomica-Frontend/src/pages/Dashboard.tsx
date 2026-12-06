
import {
  Users,
  ChefHat,
  ClipboardList,
  Package,
  ShoppingCart,
  Wallet,
  AlertTriangle,
  CalendarClock,
  ArrowUpRight,
  Utensils,
  ChartNoAxesCombined,
} from 'lucide-react';

import './dashboard.css';

const indicators = [
  {
    title: 'Usuarios activos',
    value: '—',
    description: 'Administración',
    icon: Users,
  },
  {
    title: 'Platillos registrados',
    value: '—',
    description: 'Menú y platillos',
    icon: ChefHat,
  },
  {
    title: 'Pedidos de hoy',
    value: '—',
    description: 'Pedidos y cocina',
    icon: ClipboardList,
  },
  {
    title: 'Productos en inventario',
    value: '—',
    description: 'Inventario y compras',
    icon: Package,
  },
  {
    title: 'Compras registradas',
    value: '—',
    description: 'Abastecimiento',
    icon: ShoppingCart,
  },
  {
    title: 'Ventas del día',
    value: '—',
    description: 'Ventas y reportes',
    icon: Wallet,
  },
];

const alerts = [
  {
    title: 'Productos con existencias bajas',
    description: 'Consulta los ingredientes que necesitan reabastecimiento.',
    icon: AlertTriangle,
  },
  {
    title: 'Lotes próximos a caducar',
    description: 'Revisa las fechas de caducidad de tus productos.',
    icon: CalendarClock,
  },
  {
    title: 'Pedidos pendientes',
    description: 'Consulta los pedidos que todavía están en proceso.',
    icon: ClipboardList,
  },
];

const modules = [
  {
    title: 'Administración',
    description: 'Gestiona usuarios, permisos, platillos y menú del día.',
    icon: Users,
  },
  {
    title: 'Inventario y compras',
    description: 'Controla existencias, lotes, movimientos y proveedores.',
    icon: Package,
  },
  {
    title: 'Pedidos y cocina',
    description: 'Administra pedidos y organiza la preparación.',
    icon: Utensils,
  },
  {
    title: 'Ventas y reportes',
    description: 'Consulta ventas, pagos, facturación y reportes.',
    icon: ChartNoAxesCombined,
  },
];

export default function Dashboard() {
  return (
    <div className="dashboard">
      <section className="dashboard-welcome">
        <div>
          <span className="dashboard-eyebrow">RESUMEN GENERAL</span>
          <h2>¡Bienvenido al sistema!</h2>
          <p>
            Desde aquí puedes consultar y administrar las operaciones
            de Cocina Económica.
          </p>
        </div>

        <div className="dashboard-welcome-icon">
          <ChefHat size={42} />
        </div>
      </section>

      <section className="dashboard-section">
        <div className="dashboard-section-heading">
          <div>
            <h3>Indicadores generales</h3>
            <p>Resumen de las principales actividades del negocio.</p>
          </div>
        </div>

        <div className="dashboard-stats">
          {indicators.map((item) => {
            const Icon = item.icon;

            return (
              <article className="dashboard-stat-card" key={item.title}>
                <div className="dashboard-stat-top">
                  <span>{item.title}</span>
                  <div className="dashboard-stat-icon">
                    <Icon size={20} />
                  </div>
                </div>

                <strong className="dashboard-stat-value">
                  {item.value}
                </strong>

                <span className="dashboard-stat-description">
                  {item.description}
                </span>
              </article>
            );
          })}
        </div>
      </section>

      <section className="dashboard-section">
        <div className="dashboard-section-heading">
          <div>
            <h3>Alertas y pendientes</h3>
            <p>Situaciones que requieren atención.</p>
          </div>
        </div>

        <div className="dashboard-alerts">
          {alerts.map((item) => {
            const Icon = item.icon;

            return (
              <article className="dashboard-alert" key={item.title}>
                <div className="dashboard-alert-icon">
                  <Icon size={21} />
                </div>

                <div>
                  <h4>{item.title}</h4>
                  <p>{item.description}</p>
                </div>

                <ArrowUpRight size={19} className="dashboard-alert-arrow" />
              </article>
            );
          })}
        </div>
      </section>

      <section className="dashboard-section">
        <div className="dashboard-section-heading">
          <div>
            <h3>Módulos del sistema</h3>
            <p>Accede a las diferentes áreas de gestión.</p>
          </div>
        </div>

        <div className="dashboard-modules">
          {modules.map((item) => {
            const Icon = item.icon;

            return (
              <article className="dashboard-module-card" key={item.title}>
                <div className="dashboard-module-icon">
                  <Icon size={23} />
                </div>

                <h4>{item.title}</h4>
                <p>{item.description}</p>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
