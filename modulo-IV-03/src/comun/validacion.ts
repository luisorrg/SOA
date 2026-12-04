import { solicitudInvalida } from './errores.js';

const MAX_CANTIDAD_MIL = 999_999_999_999; // DECIMAL(12,3): 999999999.999
const MAX_MONTO_CENTAVOS = 9_999_999_999; // DECIMAL(10,2): 99999999.99

export const ES_VACIO = (valor: unknown): boolean => valor === undefined || valor === null || valor === '';

export function exigirObjeto(valor: unknown, campo = 'El cuerpo'): Record<string, unknown> {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    throw solicitudInvalida('CUERPO_INVALIDO', `${campo} debe ser un objeto JSON.`);
  }
  return valor as Record<string, unknown>;
}

/** La llave viaja en el encabezado Idempotency-Key y se guarda tal cual. */
export function exigirLlave(valor: unknown): string {
  const llave = typeof valor === 'string' ? valor.trim() : '';
  if (!/^[A-Za-z0-9._:-]{1,100}$/.test(llave)) {
    throw solicitudInvalida(
      'IDEMPOTENCY_KEY_INVALIDA',
      'Falta el encabezado Idempotency-Key o no es válido. Usa de 1 a 100 caracteres: letras, números, punto, guion, dos puntos o guion bajo.',
    );
  }
  return llave;
}

export function aNumero(valor: unknown, campo: string): number {
  const n = typeof valor === 'number' ? valor : typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : Number.NaN;
  if (!Number.isFinite(n)) throw solicitudInvalida('DATO_INVALIDO', `${campo} debe ser un número válido.`);
  return n;
}

export function exigirId(valor: unknown, campo: string): number {
  const n = aNumero(valor, campo);
  if (!Number.isInteger(n) || n <= 0) throw solicitudInvalida('ID_INVALIDO', `${campo} debe ser un entero positivo.`);
  return n;
}

export function idOpcional(valor: unknown, campo: string): number | undefined {
  if (ES_VACIO(valor)) return undefined;
  return exigirId(valor, campo);
}

export function cabeEnTresDecimales(n: number): boolean {
  return Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6;
}

export function cabeEnDosDecimales(n: number): boolean {
  return Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
}

export const aMil = (n: number): number => Math.round(n * 1000);
export const deMil = (n: number): number => n / 1000;
export const aCentavos = (n: number): number => Math.round(n * 100);

export const formatearCantidad = (n: number): string => n.toFixed(3);
export const formatearMonto = (n: number): string => n.toFixed(2);

export function exigirCantidad(valor: unknown, campo: string): number {
  const n = aNumero(valor, campo);
  if (n <= 0) throw solicitudInvalida('CANTIDAD_INVALIDA', `${campo} debe ser mayor que 0.`);
  if (!cabeEnTresDecimales(n)) throw solicitudInvalida('CANTIDAD_INVALIDA', `${campo} admite como máximo 3 decimales.`);
  if (aMil(n) > MAX_CANTIDAD_MIL) throw solicitudInvalida('CANTIDAD_INVALIDA', `${campo} es demasiado grande.`);
  return n;
}

export function exigirCantidadNoNegativa(valor: unknown, campo: string): number {
  const n = aNumero(valor, campo);
  if (n < 0) throw solicitudInvalida('CANTIDAD_INVALIDA', `${campo} no puede ser negativa.`);
  if (!cabeEnTresDecimales(n)) throw solicitudInvalida('CANTIDAD_INVALIDA', `${campo} admite como máximo 3 decimales.`);
  if (aMil(n) > MAX_CANTIDAD_MIL) throw solicitudInvalida('CANTIDAD_INVALIDA', `${campo} es demasiado grande.`);
  return n;
}

export function exigirMonto(valor: unknown, campo: string): number {
  const n = aNumero(valor, campo);
  if (n < 0) throw solicitudInvalida('MONTO_INVALIDO', `${campo} no puede ser negativo.`);
  if (!cabeEnDosDecimales(n)) throw solicitudInvalida('MONTO_INVALIDO', `${campo} admite como máximo 2 decimales.`);
  if (aCentavos(n) > MAX_MONTO_CENTAVOS) throw solicitudInvalida('MONTO_INVALIDO', `${campo} es demasiado grande.`);
  return n;
}

export function textoObligatorio(valor: unknown, campo: string, max: number): string {
  const texto = typeof valor === 'string' ? valor.trim() : '';
  if (!texto) throw solicitudInvalida('TEXTO_REQUERIDO', `${campo} es obligatorio.`);
  if (texto.length > max) throw solicitudInvalida('TEXTO_DEMASIADO_LARGO', `${campo} admite como máximo ${max} caracteres.`);
  return texto;
}

export function textoOpcional(valor: unknown, campo: string, max: number): string | null {
  if (ES_VACIO(valor)) return null;
  if (typeof valor !== 'string') throw solicitudInvalida('TEXTO_INVALIDO', `${campo} debe ser texto.`);
  const texto = valor.trim();
  if (!texto) return null;
  if (texto.length > max) throw solicitudInvalida('TEXTO_DEMASIADO_LARGO', `${campo} admite como máximo ${max} caracteres.`);
  return texto;
}

export function esFechaISO(valor: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!m) return false;
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
}

export function fechaObligatoria(valor: unknown, campo: string): string {
  const texto = typeof valor === 'string' ? valor.trim() : '';
  if (!esFechaISO(texto)) throw solicitudInvalida('FECHA_INVALIDA', `${campo} debe ser una fecha válida en formato YYYY-MM-DD.`);
  return texto;
}

export function fechaOpcional(valor: unknown, campo: string): string | null {
  if (ES_VACIO(valor)) return null;
  return fechaObligatoria(valor, campo);
}

export function exigirLista(valor: unknown, campo: string, minimo: number, maximo: number): unknown[] {
  if (!Array.isArray(valor)) throw solicitudInvalida('LISTA_INVALIDA', `${campo} debe ser una lista.`);
  if (valor.length < minimo || valor.length > maximo) {
    throw solicitudInvalida('LISTA_INVALIDA', `${campo} debe tener entre ${minimo} y ${maximo} elementos.`);
  }
  return valor;
}

export function parsearBooleano(valor: unknown, campo: string): boolean {
  if (typeof valor === 'boolean') return valor;
  if (valor === 'true' || valor === '1') return true;
  if (valor === 'false' || valor === '0') return false;
  throw solicitudInvalida('BOOLEANO_INVALIDO', `${campo} debe ser true o false.`);
}

export function enteroEnRango(valor: unknown, campo: string, defecto: number, minimo: number, maximo: number): number {
  if (ES_VACIO(valor)) return defecto;
  const n = aNumero(valor, campo);
  if (!Number.isInteger(n) || n < minimo || n > maximo) {
    throw solicitudInvalida('ENTERO_FUERA_DE_RANGO', `${campo} debe ser un entero entre ${minimo} y ${maximo}.`);
  }
  return n;
}

export function hoyLocal(): string {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}
