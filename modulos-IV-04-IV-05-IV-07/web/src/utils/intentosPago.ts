export const metodoInicial = 'EFECTIVO';
export const metodos = [metodoInicial, 'TARJETA', 'TRANSFERENCIA', 'OTRO'];

interface IntentoPago {
  key: string;
  monto: string;
  metodo: string;
  referencia: string;
}

const enMemoria = new Map<number, IntentoPago>();
const claveLocal = (id: number) => `cocina.iv04.pago.${id}`;

// Recupera un intento pendiente asociado a la venta.
export function recuperarIntento(id: number): IntentoPago | undefined {
  const actual = enMemoria.get(id);

  if (actual) {
    return actual;
  }

  try {
    const raw = sessionStorage.getItem(claveLocal(id));

    if (!raw) {
      return;
    }

    const valor: Partial<IntentoPago> = JSON.parse(raw);

    if (
      typeof valor?.key === 'string' &&
      typeof valor.monto === 'string' &&
      typeof valor.metodo === 'string' &&
      metodos.includes(valor.metodo) &&
      typeof valor.referencia === 'string'
    ) {
      return {
        key: valor.key,
        monto: valor.monto,
        metodo: valor.metodo,
        referencia: valor.referencia,
      };
    }
  } catch {
    return;
  }
}

// Conserva o elimina el intento en memoria y almacenamiento de sesión.
export function conservarIntento(id: number, intento?: IntentoPago) {
  if (intento) {
    enMemoria.set(id, intento);
  } else {
    enMemoria.delete(id);
  }

  try {
    if (intento) {
      sessionStorage.setItem(claveLocal(id), JSON.stringify(intento));
    } else {
      sessionStorage.removeItem(claveLocal(id));
    }
  } catch {
    // La memoria permite reintentar si el almacenamiento no está disponible.
  }
}