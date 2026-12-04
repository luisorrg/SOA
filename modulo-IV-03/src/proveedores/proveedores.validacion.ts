import { exigirObjeto, enteroEnRango, parsearBooleano, textoObligatorio, textoOpcional } from '../comun/validacion.js';
import { solicitudInvalida } from '../comun/errores.js';

export interface NuevoProveedor {
  nombre: string;
  telefono: string | null;
  direccion: string | null;
}

export interface CambiosProveedor {
  nombre?: string;
  telefono?: string | null;
  direccion?: string | null;
}

export interface FiltrosProveedores {
  activo?: boolean;
  q?: string;
  pagina: number;
  limite: number;
  desplazamiento: number;
}

export function parsearCrearProveedor(body: unknown): NuevoProveedor {
  const datos = exigirObjeto(body);
  return {
    nombre: textoObligatorio(datos.nombre, 'nombre', 150),
    telefono: textoOpcional(datos.telefono, 'telefono', 30),
    direccion: textoOpcional(datos.direccion, 'direccion', 255),
  };
}

export function parsearEditarProveedor(body: unknown): CambiosProveedor {
  const datos = exigirObjeto(body);
  const cambios: CambiosProveedor = {};

  if ('nombre' in datos) cambios.nombre = textoObligatorio(datos.nombre, 'nombre', 150);
  if ('telefono' in datos) cambios.telefono = textoOpcional(datos.telefono, 'telefono', 30);
  if ('direccion' in datos) cambios.direccion = textoOpcional(datos.direccion, 'direccion', 255);

  if (!Object.keys(cambios).length) {
    throw solicitudInvalida('SIN_CAMBIOS', 'Envía al menos uno de estos campos: nombre, telefono, direccion.');
  }
  return cambios;
}

export function parsearEstadoProveedor(body: unknown): boolean {
  const datos = exigirObjeto(body);
  if (!('activo' in datos)) throw solicitudInvalida('ACTIVO_REQUERIDO', 'El campo activo es obligatorio.');
  return parsearBooleano(datos.activo, 'activo');
}

export function parsearFiltrosProveedores(query: Record<string, string | undefined>): FiltrosProveedores {
  const activo =
    query.activo === undefined || query.activo === '' ? undefined : parsearBooleano(query.activo, 'activo');

  const q = query.q?.trim() || undefined;
  if (q && q.length > 150) {
    throw solicitudInvalida('TEXTO_DEMASIADO_LARGO', 'q admite como máximo 150 caracteres.');
  }

  const pagina = enteroEnRango(query.pagina, 'pagina', 1, 1, 100000);
  const limite = enteroEnRango(query.limite, 'limite', 20, 1, 100);

  return { activo, q, pagina, limite, desplazamiento: (pagina - 1) * limite };
}
