// Permisos por rol del frontend. Reflejan lo que ya exige cada microservicio
// (por ejemplo, IV-07 solo entrega el reporte de compras a ADMIN, ALMACEN y CONSULTA),
// para no mostrar secciones o datos a los que el rol no tiene acceso.

export type Rol = 'ADMIN' | 'CAJERO' | 'COCINA' | 'ALMACEN' | 'CONSULTA';

const TODOS: Rol[] = ['ADMIN', 'CAJERO', 'COCINA', 'ALMACEN', 'CONSULTA'];

/** Pantallas que puede abrir cada rol (id de página del menú lateral). */
const PAGINAS: Record<string, Rol[]> = {
  dashboard: TODOS,

  // Administración
  usuarios: ['ADMIN'],
  perfiles: ['ADMIN'],
  platillos: ['ADMIN', 'COCINA', 'CONSULTA'],
  menu: ['ADMIN', 'COCINA', 'CONSULTA'],

  // Inventario y compras
  existencias: ['ADMIN', 'ALMACEN', 'COCINA', 'CONSULTA'],
  lotes: ['ADMIN', 'ALMACEN', 'COCINA', 'CONSULTA'],
  movimientos: ['ADMIN', 'ALMACEN', 'COCINA', 'CONSULTA'],
  compras: ['ADMIN', 'ALMACEN', 'CONSULTA'],
  proveedores: ['ADMIN', 'ALMACEN', 'CONSULTA'],

  // Pedidos y cocina
  pedidos: ['ADMIN', 'CAJERO', 'COCINA', 'CONSULTA'],
  'vista-cocina': ['ADMIN', 'COCINA', 'CONSULTA'],
  preparacion: ['ADMIN', 'COCINA', 'CONSULTA'],
  faltantes: ['ADMIN', 'COCINA', 'ALMACEN', 'CONSULTA'],

  // Ventas y reportes
  ventas: ['ADMIN', 'CAJERO', 'CONSULTA'],
  pagos: ['ADMIN', 'CAJERO', 'CONSULTA'],
  clientes: ['ADMIN', 'CAJERO', 'CONSULTA'],
  facturacion: ['ADMIN', 'CAJERO', 'CONSULTA'],
  reportes: ['ADMIN', 'CAJERO', 'ALMACEN', 'CONSULTA'],
};

/** Acciones dentro de una pantalla. */
const ACCIONES = {
  /** Ajustes de existencias (IV-02: ADMIN o ALMACEN; ALMACEN necesita que autorice un ADMIN). */
  'inventario.ajustar': ['ADMIN', 'ALMACEN'],
  /** Reporte de ventas (IV-04: ADMIN, CAJERO, CONSULTA). */
  'reportes.ventas': ['ADMIN', 'CAJERO', 'CONSULTA'],
  /** Reporte de compras (IV-07: ADMIN, ALMACEN, CONSULTA). */
  'reportes.compras': ['ADMIN', 'ALMACEN', 'CONSULTA'],
  /** Alta y edición de clientes (IV-04: ADMIN, CAJERO). */
  'clientes.editar': ['ADMIN', 'CAJERO'],
  /** Crear ventas, registrar pagos y emitir documentos (IV-04/05: ADMIN, CAJERO). */
  'ventas.registrar': ['ADMIN', 'CAJERO'],
} satisfies Record<string, Rol[]>;

export type Accion = keyof typeof ACCIONES;

export const NOMBRES_ROL: Record<Rol, string> = {
  ADMIN: 'Administrador',
  CAJERO: 'Caja',
  COCINA: 'Cocina',
  ALMACEN: 'Almacén',
  CONSULTA: 'Consulta',
};

/** Normaliza el rol que entrega PM-07 (también acepta los nombres largos). */
export function normalizarRol(rol: string | null | undefined): Rol | null {
  const valor = String(rol ?? '').trim().toUpperCase();
  const equivalencias: Record<string, Rol> = {
    ADMINISTRADOR: 'ADMIN',
    ADMINISTRACION: 'ADMIN',
    CAJA: 'CAJERO',
    ALMACÉN: 'ALMACEN',
  };
  const normal = equivalencias[valor] ?? valor;
  return (TODOS as string[]).includes(normal) ? (normal as Rol) : null;
}

/** Un rol desconocido solo ve el panel principal. */
export function puedeVer(pagina: string, rol: string | null | undefined): boolean {
  const normal = normalizarRol(rol);
  if (pagina === 'dashboard') return true;
  return Boolean(normal && PAGINAS[pagina]?.includes(normal));
}

export function puede(accion: Accion, rol: string | null | undefined): boolean {
  const normal = normalizarRol(rol);
  return Boolean(normal && (ACCIONES[accion] as Rol[]).includes(normal));
}

/** Roles con acceso a una pantalla, para explicarlo en el aviso de acceso restringido. */
export function rolesDePagina(pagina: string): string {
  return (PAGINAS[pagina] ?? ['ADMIN']).map(rol => NOMBRES_ROL[rol]).join(', ');
}
