// Generador mínimo de PDF (sin dependencias externas).
// Usa las fuentes estándar Helvetica y Helvetica-Bold con codificación WinAnsi,
// por lo que admite los acentos, la ñ, ¿ y ¡ del español.

export type Fuente = 'normal' | 'negrita';
export type Color = readonly [number, number, number];
export type Alineacion = 'izquierda' | 'centro' | 'derecha';

export const NEGRO: Color = [0.12, 0.12, 0.12];
export const GRIS: Color = [0.42, 0.42, 0.42];
export const BLANCO: Color = [1, 1, 1];

interface OpcionesTexto {
  tamano?: number;
  fuente?: Fuente;
  color?: Color;
  alinear?: Alineacion;
}

// Anchos AFM (milésimas de punto) de los caracteres 32..126.
const ANCHO_NORMAL = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const ANCHO_NEGRITA = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

// Convierte el texto a bytes WinAnsi; los caracteres no representables se sustituyen.
function aWinAnsi(texto: string): number[] {
  const especiales: Record<string, number> = { '€': 128, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151 };
  const bytes: number[] = [];

  for (const caracter of texto.normalize('NFC')) {
    const codigo = caracter.codePointAt(0) ?? 63;

    if (especiales[caracter] !== undefined) {
      bytes.push(especiales[caracter]);
    } else if ((codigo >= 32 && codigo <= 126) || (codigo >= 160 && codigo <= 255)) {
      bytes.push(codigo);
    } else if (codigo === 9) {
      bytes.push(32);
    } else {
      bytes.push(63);
    }
  }

  return bytes;
}

// Para medir un carácter acentuado se usa el ancho de su letra base.
function anchoByte(byte: number, fuente: Fuente): number {
  const tabla = fuente === 'negrita' ? ANCHO_NEGRITA : ANCHO_NORMAL;

  if (byte >= 32 && byte <= 126) {
    return tabla[byte - 32];
  }

  const base = String.fromCharCode(byte).normalize('NFD').charCodeAt(0);

  if (base >= 32 && base <= 126) {
    return tabla[base - 32];
  }

  return 556;
}

export function medirTexto(texto: string, tamano: number, fuente: Fuente = 'normal'): number {
  return aWinAnsi(texto).reduce((suma, byte) => suma + anchoByte(byte, fuente), 0) * tamano / 1000;
}

// Divide un texto en renglones que caben en el ancho indicado.
export function dividirTexto(texto: string, ancho: number, tamano: number, fuente: Fuente = 'normal'): string[] {
  const renglones: string[] = [];

  for (const parrafo of texto.split('\n')) {
    let actual = '';

    for (const palabra of parrafo.split(/\s+/).filter(Boolean)) {
      const candidato = actual ? `${actual} ${palabra}` : palabra;

      if (medirTexto(candidato, tamano, fuente) <= ancho) {
        actual = candidato;
        continue;
      }

      if (actual) {
        renglones.push(actual);
      }

      // Una palabra más ancha que el renglón se corta por caracteres.
      let resto = palabra;

      while (medirTexto(resto, tamano, fuente) > ancho && resto.length > 1) {
        let corte = resto.length - 1;

        while (corte > 1 && medirTexto(resto.slice(0, corte), tamano, fuente) > ancho) {
          corte -= 1;
        }

        renglones.push(resto.slice(0, corte));
        resto = resto.slice(corte);
      }

      actual = resto;
    }

    renglones.push(actual);
  }

  return renglones;
}

function cadenaPdf(texto: string): string {
  return aWinAnsi(texto)
    .map((byte) => {
      if (byte === 40 || byte === 41 || byte === 92) {
        return '\\' + String.fromCharCode(byte);
      }

      return byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '\\' + byte.toString(8).padStart(3, '0');
    })
    .join('');
}

const n = (valor: number) => (Math.round(valor * 100) / 100).toString();
const color = ([r, g, b]: Color) => `${n(r)} ${n(g)} ${n(b)}`;

// Página con coordenadas desde la esquina superior izquierda (y crece hacia abajo).
export class PaginaPdf {
  readonly operaciones: string[] = [];

  constructor(readonly ancho: number, readonly alto: number) {}

  texto(x: number, y: number, contenido: string, opciones: OpcionesTexto = {}): void {
    const tamano = opciones.tamano ?? 9;
    const fuente = opciones.fuente ?? 'normal';
    const ancho = medirTexto(contenido, tamano, fuente);
    const inicio = opciones.alinear === 'derecha' ? x - ancho : opciones.alinear === 'centro' ? x - ancho / 2 : x;

    this.operaciones.push(
      `BT /${fuente === 'negrita' ? 'F2' : 'F1'} ${n(tamano)} Tf ${color(opciones.color ?? NEGRO)} rg ` +
      `${n(inicio)} ${n(this.alto - y)} Td (${cadenaPdf(contenido)}) Tj ET`,
    );
  }

  // Escribe un párrafo con ajuste de renglón y devuelve la altura ocupada.
  parrafo(x: number, y: number, ancho: number, contenido: string, opciones: OpcionesTexto & { interlineado?: number } = {}): number {
    const tamano = opciones.tamano ?? 9;
    const salto = opciones.interlineado ?? tamano * 1.3;
    const renglones = dividirTexto(contenido, ancho, tamano, opciones.fuente);
    const xAlineada = opciones.alinear === 'derecha' ? x + ancho : opciones.alinear === 'centro' ? x + ancho / 2 : x;

    renglones.forEach((renglon, indice) => this.texto(xAlineada, y + indice * salto, renglon, opciones));
    return renglones.length * salto;
  }

  rectangulo(x: number, y: number, ancho: number, alto: number, relleno?: Color, borde?: Color, grosor = 0.6): void {
    const partes = [`${n(x)} ${n(this.alto - y - alto)} ${n(ancho)} ${n(alto)} re`];

    if (relleno) {
      partes.unshift(`${color(relleno)} rg`);
    }

    if (borde) {
      partes.unshift(`${color(borde)} RG ${n(grosor)} w`);
    }

    partes.push(relleno && borde ? 'B' : relleno ? 'f' : 'S');
    this.operaciones.push(`q ${partes.join(' ')} Q`);
  }

  linea(x1: number, y1: number, x2: number, y2: number, trazo: Color = GRIS, grosor = 0.5, punteada = false): void {
    this.operaciones.push(
      `q ${color(trazo)} RG ${n(grosor)} w ${punteada ? '[2 2] 0 d ' : ''}` +
      `${n(x1)} ${n(this.alto - y1)} m ${n(x2)} ${n(this.alto - y2)} l S Q`,
    );
  }

  // Texto girado (marca de agua).
  textoGirado(x: number, y: number, contenido: string, grados: number, tamano: number, tono: Color): void {
    const radianes = (grados * Math.PI) / 180;
    const cos = Math.cos(radianes);
    const sen = Math.sin(radianes);

    this.operaciones.push(
      `BT /F2 ${n(tamano)} Tf ${color(tono)} rg ${n(cos)} ${n(sen)} ${n(-sen)} ${n(cos)} ` +
      `${n(x)} ${n(this.alto - y)} Tm (${cadenaPdf(contenido)}) Tj ET`,
    );
  }
}

export class DocumentoPdf {
  private readonly paginas: PaginaPdf[] = [];

  constructor(private readonly titulo: string) {}

  agregarPagina(ancho = 612, alto = 792): PaginaPdf {
    const pagina = new PaginaPdf(ancho, alto);
    this.paginas.push(pagina);
    return pagina;
  }

  get totalPaginas(): number {
    return this.paginas.length;
  }

  // Ensambla los objetos del PDF y calcula la tabla de referencias cruzadas.
  generar(): Buffer {
    const objetos: Buffer[] = [];
    const agregar = (contenido: string | Buffer) => {
      objetos.push(typeof contenido === 'string' ? Buffer.from(contenido, 'latin1') : contenido);
      return objetos.length;
    };

    // 1 catálogo, 2 árbol de páginas, 3 y 4 fuentes, 5 información; luego cada página.
    agregar('<< /Type /Catalog /Pages 2 0 R >>');
    agregar('');
    agregar('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    agregar('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    agregar(`<< /Title (${cadenaPdf(this.titulo)}) /Producer (Cocina Economica IV-05) /Creator (Cocina Economica) >>`);

    const hijos: number[] = [];

    for (const pagina of this.paginas) {
      const flujo = Buffer.from(pagina.operaciones.join('\n'), 'latin1');
      const contenido = agregar(Buffer.concat([
        Buffer.from(`<< /Length ${flujo.length} >>\nstream\n`, 'latin1'),
        flujo,
        Buffer.from('\nendstream', 'latin1'),
      ]));

      hijos.push(agregar(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pagina.ancho)} ${n(pagina.alto)}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contenido} 0 R >>`,
      ));
    }

    objetos[1] = Buffer.from(`<< /Type /Pages /Kids [${hijos.map((id) => `${id} 0 R`).join(' ')}] /Count ${hijos.length} >>`, 'latin1');

    const partes: Buffer[] = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
    const posiciones: number[] = [];
    let desplazamiento = partes[0].length;

    objetos.forEach((objeto, indice) => {
      const bloque = Buffer.concat([
        Buffer.from(`${indice + 1} 0 obj\n`, 'latin1'),
        objeto,
        Buffer.from('\nendobj\n', 'latin1'),
      ]);

      posiciones.push(desplazamiento);
      partes.push(bloque);
      desplazamiento += bloque.length;
    });

    const tabla = [
      'xref',
      `0 ${objetos.length + 1}`,
      '0000000000 65535 f ',
      ...posiciones.map((posicion) => `${String(posicion).padStart(10, '0')} 00000 n `),
      'trailer',
      `<< /Size ${objetos.length + 1} /Root 1 0 R /Info 5 0 R >>`,
      'startxref',
      String(desplazamiento),
      '%%EOF',
    ].join('\n');

    partes.push(Buffer.from(tabla + '\n', 'latin1'));
    return Buffer.concat(partes);
  }
}
