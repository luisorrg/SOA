export type Coleccion = 'facturas' | 'comprobantes';
export type Tipo = 'TICKET' | 'RECIBO' | 'NOTA';

export interface Emision {
  coleccion: Coleccion;
  body: {
    ventaId: number;
    tipo?: Tipo;
    pagoId?: number;
  };
  key: string;
}

function idValido(id: unknown): id is number {
  return typeof id === 'number' &&
    Number.isInteger(id) &&
    id > 0 &&
    id <= 4294967295;
}

// Genera una clave de almacenamiento asociada a la sesión.
export async function claveDeSesion(token: string) {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token),
  );

  const identificador = Array.from(
    new Uint8Array(hash),
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join('');

  return `iv05.emision.${identificador}`;
}

// Recupera y valida una emisión pendiente.
export function recuperarEmision(clave: string): Emision | null {
  const texto = sessionStorage.getItem(clave);

  if (!texto) {
    return null;
  }

  const dato = JSON.parse(texto) as Record<string, unknown>;

  if (
    !dato ||
    !idValido(dato.ventaId) ||
    !['TICKET', 'RECIBO', 'NOTA'].includes(String(dato.tipo)) ||
    typeof dato.key !== 'string' ||
    !/^[a-z0-9-]{36}$/i.test(dato.key) ||
    (dato.pagoId !== undefined && !idValido(dato.pagoId))
  ) {
    throw new Error('Intención de emisión inválida.');
  }

  return {
    coleccion: 'comprobantes',
    key: dato.key,
    body: {
      ventaId: dato.ventaId,
      tipo: dato.tipo as Tipo,
      ...(dato.pagoId !== undefined ? { pagoId: dato.pagoId as number } : {}),
    },
  };
}

export function conservarEmision(clave: string, emision: Emision) {
  sessionStorage.setItem(
    clave,
    JSON.stringify({ ...emision.body, key: emision.key }),
  );
}

export function eliminarEmision(clave: string) {
  sessionStorage.removeItem(clave);
}