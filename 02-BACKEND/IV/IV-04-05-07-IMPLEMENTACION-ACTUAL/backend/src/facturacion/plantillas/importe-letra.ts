// Convierte un importe en MXN a su leyenda en letra, como se imprime en facturas y recibos.
// Ejemplo: "110.50" -> "CIENTO DIEZ PESOS 50/100 M.N."

const UNIDADES = [
  '', 'UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE',
  'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE',
  'VEINTE', 'VEINTIUNO', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE',
];
const DECENAS = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
const CENTENAS = [
  '', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS',
  'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS',
];

function menorDeMil(numero: number): string {
  if (numero === 100) {
    return 'CIEN';
  }

  const centena = Math.floor(numero / 100);
  const resto = numero % 100;
  const partes: string[] = [];

  if (centena) {
    partes.push(CENTENAS[centena]);
  }

  if (resto < 30) {
    partes.push(UNIDADES[resto]);
  } else {
    const unidad = resto % 10;
    partes.push(DECENAS[Math.floor(resto / 10)] + (unidad ? ` Y ${UNIDADES[unidad]}` : ''));
  }

  return partes.filter(Boolean).join(' ');
}

// "UNO" se apocopa a "UN" delante de MIL, MILLÓN y PESOS.
const apocopar = (texto: string) => texto.replace(/VEINTIUNO$/, 'VEINTIÚN').replace(/UNO$/, 'UN');

export function enteroALetra(numero: number): string {
  if (numero === 0) {
    return 'CERO';
  }

  const millones = Math.floor(numero / 1_000_000);
  const miles = Math.floor((numero % 1_000_000) / 1000);
  const resto = numero % 1000;
  const partes: string[] = [];

  if (millones) {
    partes.push(millones === 1 ? 'UN MILLÓN' : `${apocopar(enteroALetra(millones))} MILLONES`);
  }

  if (miles) {
    partes.push(miles === 1 ? 'MIL' : `${apocopar(menorDeMil(miles))} MIL`);
  }

  if (resto) {
    partes.push(menorDeMil(resto));
  }

  return partes.join(' ');
}

export function importeALetra(importe: string | number): string {
  const [entero, decimales = '00'] = Number(importe).toFixed(2).split('.');
  const valor = Number(entero);
  const letra = apocopar(enteroALetra(valor));
  const moneda = valor === 1 ? 'PESO' : 'PESOS';
  // "UN MILLÓN DE PESOS", "DOS MILLONES DE PESOS"
  const de = valor >= 1_000_000 && valor % 1_000_000 === 0 ? ' DE' : '';

  return `${letra}${de} ${moneda} ${decimales}/100 M.N.`;
}
