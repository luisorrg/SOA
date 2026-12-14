
import { useEffect, useState } from 'react';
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
import { authFetch } from '../services/api';
import { listarPlatillos } from '../services/platillos.service';
import { listarUsuarios } from '../services/usuarios.service';
import { listarVentas, aNumero } from '../services/ventas.service';
import { getSessionUser } from '../services/auth.service';
import { puedeVer } from '../services/permisos';
import {
  obtenerCompras,
  obtenerExistencias,
  obtenerLotes
} from '../modules/FE03-Inventario-Compras/FE03InventarioCompras';

const PM03_URL = `${(import.meta.env.VITE_PM03_URL || 'http://127.0.0.1:3004').replace(/\/$/, '')}/api/pedidos`;

type Resumen = {
  usuarios: string;
  platillos: string;
  pedidosHoy: string;
  inventario: string;
  compras: string;
  ventasHoy: string;
  bajoMinimo: string;
  porVencer: string;
  pendientes: string;
};

const SIN_DATO = '—';

const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const esHoy = (valor: unknown) => String(valor ?? '').slice(0, 10) === hoyLocal() ||
  (() => {
    const d = new Date(String(valor ?? ''));
    return !Number.isNaN(d.getTime()) &&
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` === hoyLocal();
  })();

/** Cada indicador se consulta por separado: si un servicio está apagado, solo ese queda en "—". */
async function cargarResumen(): Promise<Resumen> {
  const [usuarios, platillos, pedidos, existencias, compras, ventas, lotes] = await Promise.allSettled([
    listarUsuarios(),
    listarPlatillos(),
    authFetch(`${PM03_URL}?limite=100`).then(r => (r.ok ? r.json() : Promise.reject(new Error('PM-03')))),
    obtenerExistencias(),
    obtenerCompras(),
    listarVentas(),
    obtenerLotes('?estado=POR_VENCER')
  ]);
  const valor = <T,>(r: PromiseSettledResult<T>, fn: (v: T) => string) =>
    r.status === 'fulfilled' ? fn(r.value) : SIN_DATO;
  const listaPedidos = pedidos.status === 'fulfilled' && Array.isArray(pedidos.value) ? pedidos.value : null;
  return {
    usuarios: valor(usuarios, v => String(v.filter(u => Number(u.activo) === 1 || u.activo === true).length)),
    platillos: valor(platillos, v => String(v.length)),
    pedidosHoy: listaPedidos ? String(listaPedidos.filter(p => esHoy(p.registrado_en)).length) : SIN_DATO,
    inventario: valor(existencias, v => String(v.length)),
    compras: valor(compras, v => String(v.length)),
    ventasHoy: valor(ventas, v =>
      v
        .filter(x => esHoy(x.vendidoEn) && x.estado !== 'CANCELADA')
        .reduce((s, x) => s + aNumero(x.total), 0)
        .toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })
    ),
    bajoMinimo: valor(existencias, v => String(v.filter(e => e.bajoMinimo === true).length)),
    porVencer: valor(lotes, v => String(v.length)),
    pendientes: listaPedidos ? String(listaPedidos.filter(p => p.estado === 'PENDIENTE').length) : SIN_DATO
  };
}

const indicatorsBase = [
  {
    title: 'Usuarios activos',
    pagina: 'usuarios',
    value: '—',
    description: 'Administración',
    icon: Users,
  },
  {
    title: 'Platillos registrados',
    pagina: 'platillos',
    value: '—',
    description: 'Menú y platillos',
    icon: ChefHat,
  },
  {
    title: 'Pedidos de hoy',
    pagina: 'pedidos',
    value: '—',
    description: 'Pedidos y cocina',
    icon: ClipboardList,
  },
  {
    title: 'Productos en inventario',
    pagina: 'existencias',
    value: '—',
    description: 'Inventario y compras',
    icon: Package,
  },
  {
    title: 'Compras registradas',
    pagina: 'compras',
    value: '—',
    description: 'Abastecimiento',
    icon: ShoppingCart,
  },
  {
    title: 'Ventas del día',
    pagina: 'ventas',
    value: '—',
    description: 'Ventas y reportes',
    icon: Wallet,
  },
];

const alertsBase = [
  {
    title: 'Productos con existencias bajas',
    pagina: 'existencias',
    description: 'Consulta los ingredientes que necesitan reabastecimiento.',
    icon: AlertTriangle,
  },
  {
    title: 'Lotes próximos a caducar',
    pagina: 'lotes',
    description: 'Revisa las fechas de caducidad de tus productos.',
    icon: CalendarClock,
  },
  {
    title: 'Pedidos pendientes',
    pagina: 'pedidos',
    description: 'Consulta los pedidos que todavía están en proceso.',
    icon: ClipboardList,
  },
];

const modules = [
  {
    title: 'Administración',
    paginas: ['usuarios', 'perfiles', 'platillos', 'menu'],
    description: 'Gestiona usuarios, permisos, platillos y menú del día.',
    icon: Users,
  },
  {
    title: 'Inventario y compras',
    paginas: ['existencias', 'lotes', 'movimientos', 'compras', 'proveedores'],
    description: 'Controla existencias, lotes, movimientos y proveedores.',
    icon: Package,
  },
  {
    title: 'Pedidos y cocina',
    paginas: ['pedidos', 'vista-cocina', 'preparacion', 'faltantes'],
    description: 'Administra pedidos y organiza la preparación.',
    icon: Utensils,
  },
  {
    title: 'Ventas y reportes',
    paginas: ['ventas', 'pagos', 'clientes', 'facturacion', 'reportes'],
    description: 'Consulta ventas, pagos, facturación y reportes.',
    icon: ChartNoAxesCombined,
  },
];

export default function Dashboard() {
  const [resumen, setResumen] = useState<Resumen | null>(null);

  useEffect(() => {
    let activo = true;
    void cargarResumen().then(r => {
      if (activo) setResumen(r);
    });
    return () => {
      activo = false;
    };
  }, []);

  const valores = resumen
    ? [resumen.usuarios, resumen.platillos, resumen.pedidosHoy, resumen.inventario, resumen.compras, resumen.ventasHoy]
    : [];
  // Solo se muestran los datos de las áreas a las que el rol tiene acceso.
  const rol = getSessionUser()?.rol;
  const indicators = indicatorsBase
    .map((item, i) => ({ ...item, value: valores[i] ?? 'Cargando…' }))
    .filter(item => puedeVer(item.pagina, rol));
  const conteosAlertas = resumen ? [resumen.bajoMinimo, resumen.porVencer, resumen.pendientes] : [];
  const alerts = alertsBase
    .map((item, i) => ({
      ...item,
      title: conteosAlertas[i] && conteosAlertas[i] !== SIN_DATO ? `${item.title}: ${conteosAlertas[i]}` : item.title
    }))
    .filter(item => puedeVer(item.pagina, rol));
  const visibleModules = modules.filter(item => item.paginas.some(pagina => puedeVer(pagina, rol)));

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
          {visibleModules.map((item) => {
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
