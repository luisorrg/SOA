// Generador mínimo de archivos Excel (.xlsx) sin dependencias externas.
// Un .xlsx es un ZIP con archivos XML (Office Open XML). Aquí se arma con
// estilos (colores, bordes, formatos de moneda y fecha), celdas combinadas,
// encabezados fijos, filtros y fórmulas.

export type Estilo =
  | 'normal'
  | 'titulo'
  | 'subtitulo'
  | 'seccion'
  | 'encabezado'
  | 'texto'
  | 'moneda'
  | 'fecha'
  | 'entero'
  | 'decimal'
  | 'etiqueta'
  | 'valorMoneda'
  | 'valorEntero'
  | 'totalEtiqueta'
  | 'totalMoneda'
  | 'totalEntero'
  | 'estadoOk'
  | 'estadoAviso'
  | 'estadoMal'
  | 'nota';

// Orden de los estilos dentro de cellXfs (el índice es el atributo s de cada celda).
const ESTILOS: Estilo[] = [
  'normal', 'titulo', 'subtitulo', 'seccion', 'encabezado', 'texto', 'moneda', 'fecha', 'entero', 'decimal',
  'etiqueta', 'valorMoneda', 'valorEntero', 'totalEtiqueta', 'totalMoneda', 'totalEntero',
  'estadoOk', 'estadoAviso', 'estadoMal', 'nota',
];

export interface Celda {
  valor?: string | number | Date | null;
  estilo?: Estilo;
  /** Fórmula sin el signo "=" (ej. SUM(E5:E9)). El valor se guarda como resultado calculado. */
  formula?: string;
}

export type ValorCelda = Celda | string | number | Date | null | undefined;

export interface Hoja {
  nombre: string;
  /** Ancho de cada columna en caracteres. */
  anchos: number[];
  filas: ValorCelda[][];
  /** Rangos combinados, ej. "A1:F1". */
  combinadas?: string[];
  /** Número de filas fijas al desplazarse (encabezado). */
  filasFijas?: number;
  /** Rango con filtro automático, ej. "A4:G20". */
  filtro?: string;
  /** Altura (en puntos) de filas concretas; índice base 0. */
  alturas?: Record<number, number>;
}

export interface LibroExcel {
  titulo: string;
  autor?: string;
  hojas: Hoja[];
}

// ---------------------------------------------------------------------------
// Utilidades de celdas
// ---------------------------------------------------------------------------

export function columna(indice: number): string {
  let nombre = '';
  let n = indice + 1;

  while (n > 0) {
    const resto = (n - 1) % 26;
    nombre = String.fromCharCode(65 + resto) + nombre;
    n = Math.floor((n - 1) / 26);
  }

  return nombre;
}

export const ref = (fila: number, col: number) => `${columna(col)}${fila + 1}`;

const xml = (texto: string) =>
  texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // Caracteres de control no permitidos en XML 1.0.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

// Excel cuenta los días desde el 30/12/1899 (fecha local, sin hora si no la tiene).
function serialFecha(fecha: Date): number {
  const utc = Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), fecha.getHours(), fecha.getMinutes(), fecha.getSeconds());
  return utc / 86400000 + 25569;
}

/** Convierte "2026-12-01" en Date local (mediodía no; medianoche exacta para que Excel no muestre hora). */
export function fechaISO(valor: string): Date | null {
  const coincide = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor ?? '');
  return coincide ? new Date(Number(coincide[1]), Number(coincide[2]) - 1, Number(coincide[3])) : null;
}

function normalizar(valor: ValorCelda): Celda {
  if (valor === null || valor === undefined) return {};
  if (typeof valor === 'object' && !(valor instanceof Date)) return valor;
  return { valor };
}

function celdaXml(celda: Celda, posicion: string): string {
  const s = ESTILOS.indexOf(celda.estilo ?? 'normal');
  const atributoEstilo = s > 0 ? ` s="${s}"` : '';
  const { valor, formula } = celda;

  if (formula) {
    const resultado = typeof valor === 'number' && Number.isFinite(valor) ? `<v>${valor}</v>` : '';
    return `<c r="${posicion}"${atributoEstilo}><f>${xml(formula)}</f>${resultado}</c>`;
  }

  if (valor === null || valor === undefined || valor === '') {
    return s > 0 ? `<c r="${posicion}"${atributoEstilo}/>` : '';
  }

  if (valor instanceof Date) {
    return `<c r="${posicion}"${atributoEstilo}><v>${serialFecha(valor)}</v></c>`;
  }

  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? `<c r="${posicion}"${atributoEstilo}><v>${valor}</v></c>` : '';
  }

  return `<c r="${posicion}"${atributoEstilo} t="inlineStr"><is><t xml:space="preserve">${xml(valor)}</t></is></c>`;
}

function hojaXml(hoja: Hoja): string {
  const columnas = hoja.anchos
    .map((ancho, i) => `<col min="${i + 1}" max="${i + 1}" width="${ancho}" customWidth="1"/>`)
    .join('');

  const filas = hoja.filas
    .map((fila, f) => {
      const celdas = fila.map((valor, c) => celdaXml(normalizar(valor), ref(f, c))).join('');
      const alto = hoja.alturas?.[f];
      const atributoAlto = alto ? ` ht="${alto}" customHeight="1"` : '';
      return celdas || alto ? `<row r="${f + 1}"${atributoAlto}>${celdas}</row>` : '';
    })
    .join('');

  const fijas = hoja.filasFijas
    ? `<pane ySplit="${hoja.filasFijas}" topLeftCell="A${hoja.filasFijas + 1}" activePane="bottomLeft" state="frozen"/>` +
      `<selection pane="bottomLeft" activeCell="A${hoja.filasFijas + 1}" sqref="A${hoja.filasFijas + 1}"/>`
    : '';

  const combinadas = hoja.combinadas?.length
    ? `<mergeCells count="${hoja.combinadas.length}">${hoja.combinadas.map(r => `<mergeCell ref="${r}"/>`).join('')}</mergeCells>`
    : '';

  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheetViews><sheetView workbookViewId="0" showGridLines="0">${fijas}</sheetView></sheetViews>` +
    '<sheetFormatPr defaultRowHeight="16"/>' +
    `<cols>${columnas}</cols>` +
    `<sheetData>${filas}</sheetData>` +
    (hoja.filtro ? `<autoFilter ref="${hoja.filtro}"/>` : '') +
    combinadas +
    '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' +
    '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>' +
    '</worksheet>';
}

// Paleta del sistema (misma que la interfaz).
const VERDE = 'FF263B32';
const TERRACOTA = 'FFBD7550';
const ARENA = 'FFF7F1E4';
const GRIS = 'FF858B81';
const BORDE = 'FFE4DCCB';

const ESTILOS_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="3">' +
  '<numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00;[Red]-&quot;$&quot;#,##0.00"/>' +
  '<numFmt numFmtId="165" formatCode="dd/mm/yyyy"/>' +
  '<numFmt numFmtId="166" formatCode="#,##0.###"/>' +
  '</numFmts>' +
  '<fonts count="8">' +
  '<font><sz val="10"/><color rgb="FF263B32"/><name val="Calibri"/><family val="2"/></font>' + // 0 normal
  `<font><b/><sz val="16"/><color rgb="${VERDE}"/><name val="Calibri"/><family val="2"/></font>` + // 1 título
  `<font><sz val="10"/><color rgb="${GRIS}"/><name val="Calibri"/><family val="2"/></font>` + // 2 gris
  `<font><b/><sz val="11"/><color rgb="${TERRACOTA}"/><name val="Calibri"/><family val="2"/></font>` + // 3 sección
  '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>' + // 4 encabezado
  `<font><b/><sz val="10"/><color rgb="${VERDE}"/><name val="Calibri"/><family val="2"/></font>` + // 5 negrita
  '<font><b/><sz val="10"/><color rgb="FF3F7A3A"/><name val="Calibri"/><family val="2"/></font>' + // 6 verde ok
  '<font><b/><sz val="10"/><color rgb="FFA4472B"/><name val="Calibri"/><family val="2"/></font>' + // 7 rojo
  '</fonts>' +
  '<fills count="7">' +
  '<fill><patternFill patternType="none"/></fill>' +
  '<fill><patternFill patternType="gray125"/></fill>' +
  `<fill><patternFill patternType="solid"><fgColor rgb="${VERDE}"/><bgColor indexed="64"/></patternFill></fill>` + // 2 encabezado
  `<fill><patternFill patternType="solid"><fgColor rgb="${ARENA}"/><bgColor indexed="64"/></patternFill></fill>` + // 3 arena
  '<fill><patternFill patternType="solid"><fgColor rgb="FFE7F0E2"/><bgColor indexed="64"/></patternFill></fill>' + // 4 verde claro
  '<fill><patternFill patternType="solid"><fgColor rgb="FFFBF0D9"/><bgColor indexed="64"/></patternFill></fill>' + // 5 ámbar claro
  '<fill><patternFill patternType="solid"><fgColor rgb="FFF9E3DC"/><bgColor indexed="64"/></patternFill></fill>' + // 6 rojo claro
  '</fills>' +
  '<borders count="3">' +
  '<border><left/><right/><top/><bottom/><diagonal/></border>' +
  `<border><left style="thin"><color rgb="${BORDE}"/></left><right style="thin"><color rgb="${BORDE}"/></right>` +
  `<top style="thin"><color rgb="${BORDE}"/></top><bottom style="thin"><color rgb="${BORDE}"/></bottom><diagonal/></border>` +
  `<border><left/><right/><top style="medium"><color rgb="${TERRACOTA}"/></top><bottom style="medium"><color rgb="${TERRACOTA}"/></bottom><diagonal/></border>` +
  '</borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="20">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' + // normal
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' + // titulo
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' + // subtitulo
  '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>' + // seccion
  '<xf numFmtId="0" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' + // encabezado
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' + // texto
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>' + // moneda
  '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' + // fecha
  '<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' + // entero
  '<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>' + // decimal
  '<xf numFmtId="0" fontId="5" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' + // etiqueta
  '<xf numFmtId="164" fontId="5" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>' + // valorMoneda
  '<xf numFmtId="3" fontId="5" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>' + // valorEntero
  '<xf numFmtId="0" fontId="5" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' + // totalEtiqueta
  '<xf numFmtId="164" fontId="5" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' + // totalMoneda
  '<xf numFmtId="3" fontId="5" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' + // totalEntero
  '<xf numFmtId="0" fontId="6" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' + // estadoOk
  '<xf numFmtId="0" fontId="5" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' + // estadoAviso
  '<xf numFmtId="0" fontId="7" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' + // estadoMal
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>' + // nota
  '</cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  '</styleSheet>';

// ---------------------------------------------------------------------------
// ZIP (método "stored", sin compresión) con CRC-32
// ---------------------------------------------------------------------------

const TABLA_CRC = (() => {
  const tabla = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabla[n] = c >>> 0;
  }
  return tabla;
})();

function crc32(datos: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < datos.length; i += 1) crc = TABLA_CRC[(crc ^ datos[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(archivos: { nombre: string; contenido: string }[]): Uint8Array {
  const codificador = new TextEncoder();
  const locales: Uint8Array[] = [];
  const centrales: Uint8Array[] = [];
  let desplazamiento = 0;

  for (const archivo of archivos) {
    const nombre = codificador.encode(archivo.nombre);
    const datos = codificador.encode(archivo.contenido);
    const crc = crc32(datos);

    const local = new Uint8Array(30 + nombre.length);
    const vl = new DataView(local.buffer);
    vl.setUint32(0, 0x04034b50, true);
    vl.setUint16(4, 20, true);
    vl.setUint16(6, 0x0800, true); // nombres en UTF-8
    vl.setUint16(8, 0, true); // sin compresión
    vl.setUint16(10, 0, true);
    vl.setUint16(12, 0x21, true); // 1980-01-01
    vl.setUint32(14, crc, true);
    vl.setUint32(18, datos.length, true);
    vl.setUint32(22, datos.length, true);
    vl.setUint16(26, nombre.length, true);
    local.set(nombre, 30);

    const central = new Uint8Array(46 + nombre.length);
    const vc = new DataView(central.buffer);
    vc.setUint32(0, 0x02014b50, true);
    vc.setUint16(4, 20, true);
    vc.setUint16(6, 20, true);
    vc.setUint16(8, 0x0800, true);
    vc.setUint16(10, 0, true);
    vc.setUint16(14, 0x21, true);
    vc.setUint32(16, crc, true);
    vc.setUint32(20, datos.length, true);
    vc.setUint32(24, datos.length, true);
    vc.setUint16(28, nombre.length, true);
    vc.setUint32(42, desplazamiento, true);
    central.set(nombre, 46);

    locales.push(local, datos);
    centrales.push(central);
    desplazamiento += local.length + datos.length;
  }

  const tamanoCentral = centrales.reduce((suma, c) => suma + c.length, 0);
  const fin = new Uint8Array(22);
  const vf = new DataView(fin.buffer);
  vf.setUint32(0, 0x06054b50, true);
  vf.setUint16(8, archivos.length, true);
  vf.setUint16(10, archivos.length, true);
  vf.setUint32(12, tamanoCentral, true);
  vf.setUint32(16, desplazamiento, true);

  const partes = [...locales, ...centrales, fin];
  const total = partes.reduce((suma, p) => suma + p.length, 0);
  const salida = new Uint8Array(total);
  let posicion = 0;
  for (const parte of partes) {
    salida.set(parte, posicion);
    posicion += parte.length;
  }
  return salida;
}

// ---------------------------------------------------------------------------
// Libro completo
// ---------------------------------------------------------------------------

// Excel limita los nombres de hoja a 31 caracteres y prohíbe : \ / ? * [ ]
const nombreHoja = (nombre: string) => nombre.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31);

export function generarXlsx(libro: LibroExcel): Uint8Array {
  const hojas = libro.hojas;
  const ahora = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

  const archivos = [
    {
      nombre: '[Content_Types].xml',
      contenido: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
        '</Types>'
    },
    {
      nombre: '_rels/.rels',
      contenido: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
        '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
        '</Relationships>'
    },
    {
      nombre: 'docProps/core.xml',
      contenido: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
        'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
        'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        `<dc:title>${xml(libro.titulo)}</dc:title><dc:creator>${xml(libro.autor ?? 'Cocina Económica')}</dc:creator>` +
        `<dcterms:created xsi:type="dcterms:W3CDTF">${ahora}</dcterms:created>` +
        `<dcterms:modified xsi:type="dcterms:W3CDTF">${ahora}</dcterms:modified>` +
        '</cp:coreProperties>'
    },
    {
      nombre: 'docProps/app.xml',
      contenido: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">' +
        '<Application>Cocina Económica</Application></Properties>'
    },
    {
      nombre: 'xl/workbook.xml',
      contenido: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<bookViews><workbookView/></bookViews><sheets>' +
        hojas.map((hoja, i) => `<sheet name="${xml(nombreHoja(hoja.nombre))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
        '</sheets>' +
        // Nombre oculto que Excel usa para el filtro automático de cada hoja.
        (hojas.some(h => h.filtro)
          ? '<definedNames>' + hojas.map((hoja, i) => hoja.filtro
            ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(nombreHoja(hoja.nombre))}'!${hoja.filtro.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>`
            : '').join('') + '</definedNames>'
          : '') +
        '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>'
    },
    {
      nombre: 'xl/_rels/workbook.xml.rels',
      contenido: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
        `<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
        '</Relationships>'
    },
    { nombre: 'xl/styles.xml', contenido: ESTILOS_XML },
    ...hojas.map((hoja, i) => ({ nombre: `xl/worksheets/sheet${i + 1}.xml`, contenido: hojaXml(hoja) }))
  ];

  return zip(archivos);
}

/** Genera el libro y lo descarga en el navegador. */
export function descargarXlsx(libro: LibroExcel, nombreArchivo: string): void {
  const datos = generarXlsx(libro);
  const blob = new Blob([datos.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivo.endsWith('.xlsx') ? nombreArchivo : `${nombreArchivo}.xlsx`;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
