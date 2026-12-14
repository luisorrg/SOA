import { authFetch } from '../../services/api';

// ==========================================
// FE03 - SERVICIOS DE INVENTARIO Y COMPRAS
// ==========================================

// DIRECCIONES DE LOS SERVICIOS
const urls = {
  iv1:
    localStorage.getItem('fe03-iv1') ||
    import.meta.env.VITE_IV01_URL || 'http://localhost:3000',

  iv2:
    localStorage.getItem('fe03-iv2') ||
    import.meta.env.VITE_IV02_URL || 'http://localhost:3001',

  iv3:
    localStorage.getItem('fe03-iv3') ||
    import.meta.env.VITE_IV03_URL || 'http://localhost:3002',
};

// ==========================================
// TIPOS
// ==========================================

export type ApiList<T> =
  | T[]
  | {
      datos?: T[];
    };

export type AnyRow = Record<string, any>;

export type Ingrediente = {
  nombre: string;
  unidadBase: string;
  controlaCaducidad: boolean;
  existenciaMinima: number;
};

export type Proveedor = {
  nombre: string;
  telefono: string;
  direccion: string;
};

export type Compra = {
  proveedorId: number;
  fecha: string;
  usuarioId: number;
  notaFolio?: string | null;
  partidas: any[];
};

export type Recepcion = {
  usuarioId: number;
  lineas: any[];
};

// ==========================================
// FUNCIÓN GENERAL DE CONEXIÓN
// ==========================================

async function api<T>(
  base: string,
  path: string,
  opts: RequestInit = {}
): Promise<T> {
  const headers = new Headers(opts.headers);

  if (opts.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;

  try {
    response = await authFetch(`${base}${path}`, {
      ...opts,
      headers,
    });
  } catch {
    throw new Error(
      `No se pudo conectar con el servicio ${base}. Verifica que el backend esté iniciado.`
    );
  }

  const data: any = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      (Array.isArray(data?.message) ? data.message.join(', ') : data?.message) ||
      data?.error ||
      `Error HTTP ${response.status}`
    );
  }

  return data as T;
}

// ==========================================
// NORMALIZAR RESPUESTAS DE LISTAS
// ==========================================

function normalizeList<T>(
  response: ApiList<T>
): T[] {
  return Array.isArray(response)
    ? response
    : response.datos ?? [];
}

// ==========================================
// IV1 - INGREDIENTES E INVENTARIO
// ==========================================

export async function obtenerIngredientes(): Promise<AnyRow[]> {
  const response = await api<ApiList<AnyRow>>(
    urls.iv1,
    '/api/ingredientes'
  );

  return normalizeList(response);
}

export async function obtenerExistencias(): Promise<AnyRow[]> {
  const response = await api<ApiList<AnyRow>>(
    urls.iv1,
    '/api/existencias'
  );

  return normalizeList(response);
}

export async function obtenerLotes(query = ''): Promise<AnyRow[]> {
  const response = await api<ApiList<AnyRow>>(
    urls.iv1,
    `/api/lotes${query}`
  );

  return normalizeList(response);
}

export async function registrarIngrediente(
  ingrediente: Ingrediente
): Promise<unknown> {
  return api<unknown>(
    urls.iv1,
    '/api/ingredientes',
    {
      method: 'POST',
      body: JSON.stringify({
        ...ingrediente,
        existenciaMinima: Number(
          ingrediente.existenciaMinima
        ),
      }),
    }
  );
}

// ==========================================
// IV2 - MOVIMIENTOS
// ==========================================

export async function obtenerMovimientos(query = '?limite=200'): Promise<AnyRow[]> {
  const response = await api<ApiList<AnyRow>>(
    urls.iv2,
    `/api/movimientos${query}`
  );

  return normalizeList(response);
}

export type AjusteInventario = {
  usuarioId: number;
  /** Obligatorio si quien registra no es ADMIN: lo autoriza un ADMIN activo (RN-19). */
  autorizadoPor?: number;
  loteId: number;
  /** Uno de los dos: la cantidad contada físicamente o lo que sube/baja. */
  saldoReal?: number;
  diferencia?: number;
  motivo: string;
};

export type ResultadoAjuste = {
  movimientoId: number;
  origenId: string;
  movimiento: {
    loteCodigo: string;
    cantidad: string | number;
    unidad: string;
    saldoAnterior: string | number;
    saldoNuevo: string | number;
  };
};

// POST /api/movimientos/ajustes · corrige el saldo de un lote y deja un movimiento AJUSTE en el kardex.
// La misma llave de idempotencia evita duplicar el ajuste si se reintenta.
export async function registrarAjuste(
  ajuste: AjusteInventario,
  llave: string
): Promise<ResultadoAjuste> {
  return api<ResultadoAjuste>(
    urls.iv2,
    '/api/movimientos/ajustes',
    {
      method: 'POST',
      headers: { 'Idempotency-Key': llave },
      body: JSON.stringify(ajuste),
    }
  );
}

// ==========================================
// IV3 - PROVEEDORES
// ==========================================

export async function obtenerProveedores(): Promise<AnyRow[]> {
  const response = await api<ApiList<AnyRow>>(
    urls.iv3,
    '/api/proveedores?pagina=1&limite=100'
  );

  return normalizeList(response);
}

export async function registrarProveedor(
  proveedor: Proveedor
): Promise<unknown> {
  return api<unknown>(
    urls.iv3,
    '/api/proveedores',
    {
      method: 'POST',
      headers: {
        'Idempotency-Key': `prov-${Date.now()}`,
      },
      body: JSON.stringify(proveedor),
    }
  );
}

// ==========================================
// IV3 - COMPRAS
// ==========================================

export async function obtenerCompras(): Promise<AnyRow[]> {
  const response = await api<ApiList<AnyRow>>(
    urls.iv3,
    '/api/compras?pagina=1&limite=100'
  );

  return normalizeList(response);
}

export async function registrarCompra(
  compra: Compra
): Promise<unknown> {
  return api<unknown>(
    urls.iv3,
    '/api/compras',
    {
      method: 'POST',
      headers: {
        'Idempotency-Key': `compra-${Date.now()}`,
      },
      body: JSON.stringify(compra),
    }
  );
}

export async function obtenerDetalleCompra(
  id: number
): Promise<AnyRow> {
  return api<AnyRow>(
    urls.iv3,
    `/api/compras/${id}`
  );
}

// ==========================================
// IV3 - RECEPCIÓN DE COMPRAS
// ==========================================

export async function registrarRecepcion(
  id: number,
  recepcion: Recepcion
): Promise<unknown> {
  return api<unknown>(
    urls.iv3,
    `/api/compras/${id}/recepcion`,
    {
      method: 'POST',
      headers: {
        'Idempotency-Key': `recepcion-${id}-${Date.now()}`,
      },
      body: JSON.stringify(recepcion),
    }
  );
}

// ==========================================
// UTILIDADES
// ==========================================

export const fechaActual = (): string =>
  new Date().toISOString().slice(0, 10);

export const formatearMoneda = (
  valor: number
): string =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(Number(valor || 0));
