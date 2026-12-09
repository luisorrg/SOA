import { solicitudInvalida } from './errores.js';

export type UnidadBase = 'kg' | 'l' | 'pza';

export interface UnidadCatalogo {
  clave: string;
  unidadBase: UnidadBase;
  factorABase: number;
}

export function esUnidadBase(valor: string): valor is UnidadBase {
  return valor === 'kg' || valor === 'l' || valor === 'pza';
}

/**
 * Una línea solo puede usar una unidad de la misma magnitud que la unidad base
 * del ingrediente: kg/g para masa, l/ml para volumen, pza para pieza.
 */
export function validarUnidad(unidad: string, unidadBase: UnidadBase, catalogo: Map<string, UnidadCatalogo>): void {
  const encontrada = catalogo.get(unidad);
  if (!encontrada) {
    throw solicitudInvalida('UNIDAD_NO_EXISTE', `La unidad "${unidad}" no existe en el catálogo.`);
  }
  if (encontrada.unidadBase !== unidadBase) {
    throw solicitudInvalida(
      'UNIDAD_INCOMPATIBLE',
      `La unidad "${unidad}" no es compatible con el ingrediente, cuya unidad base es "${unidadBase}".`,
    );
  }
}
