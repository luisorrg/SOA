// Catálogos fiscales del SAT (CFDI 4.0) que usan los clientes y las facturas.
// F = persona física (RFC de 13 caracteres), M = persona moral (RFC de 12 caracteres).

export type TipoPersona = 'F' | 'M';

export interface ClaveCatalogo {
  clave: string;
  descripcion: string;
  personas: readonly TipoPersona[];
}

export const REGIMENES_FISCALES: readonly ClaveCatalogo[] = [
  { clave: '601', descripcion: 'General de Ley Personas Morales', personas: ['M'] },
  { clave: '603', descripcion: 'Personas Morales con Fines no Lucrativos', personas: ['M'] },
  { clave: '605', descripcion: 'Sueldos y Salarios e Ingresos Asimilados a Salarios', personas: ['F'] },
  { clave: '606', descripcion: 'Arrendamiento', personas: ['F'] },
  { clave: '607', descripcion: 'Régimen de Enajenación o Adquisición de Bienes', personas: ['F'] },
  { clave: '608', descripcion: 'Demás ingresos', personas: ['F'] },
  { clave: '610', descripcion: 'Residentes en el Extranjero sin Establecimiento Permanente en México', personas: ['F', 'M'] },
  { clave: '611', descripcion: 'Ingresos por Dividendos (socios y accionistas)', personas: ['F'] },
  { clave: '612', descripcion: 'Personas Físicas con Actividades Empresariales y Profesionales', personas: ['F'] },
  { clave: '614', descripcion: 'Ingresos por intereses', personas: ['F'] },
  { clave: '615', descripcion: 'Régimen de los ingresos por obtención de premios', personas: ['F'] },
  { clave: '616', descripcion: 'Sin obligaciones fiscales', personas: ['F'] },
  { clave: '620', descripcion: 'Sociedades Cooperativas de Producción que optan por diferir sus ingresos', personas: ['M'] },
  { clave: '621', descripcion: 'Incorporación Fiscal', personas: ['F'] },
  { clave: '622', descripcion: 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras', personas: ['M'] },
  { clave: '623', descripcion: 'Opcional para Grupos de Sociedades', personas: ['M'] },
  { clave: '624', descripcion: 'Coordinados', personas: ['M'] },
  { clave: '625', descripcion: 'Actividades Empresariales con ingresos a través de Plataformas Tecnológicas', personas: ['F'] },
  { clave: '626', descripcion: 'Régimen Simplificado de Confianza', personas: ['F', 'M'] },
];

export const USOS_CFDI: readonly ClaveCatalogo[] = [
  { clave: 'G01', descripcion: 'Adquisición de mercancías', personas: ['F', 'M'] },
  { clave: 'G02', descripcion: 'Devoluciones, descuentos o bonificaciones', personas: ['F', 'M'] },
  { clave: 'G03', descripcion: 'Gastos en general', personas: ['F', 'M'] },
  { clave: 'I01', descripcion: 'Construcciones', personas: ['F', 'M'] },
  { clave: 'I02', descripcion: 'Mobiliario y equipo de oficina por inversiones', personas: ['F', 'M'] },
  { clave: 'I03', descripcion: 'Equipo de transporte', personas: ['F', 'M'] },
  { clave: 'I04', descripcion: 'Equipo de cómputo y accesorios', personas: ['F', 'M'] },
  { clave: 'I08', descripcion: 'Otra maquinaria y equipo', personas: ['F', 'M'] },
  { clave: 'D01', descripcion: 'Honorarios médicos, dentales y gastos hospitalarios', personas: ['F'] },
  { clave: 'D10', descripcion: 'Pagos por servicios educativos (colegiaturas)', personas: ['F'] },
  { clave: 'S01', descripcion: 'Sin efectos fiscales', personas: ['F', 'M'] },
  { clave: 'CP01', descripcion: 'Pagos', personas: ['F', 'M'] },
];

export const RFC_PUBLICO_GENERAL = 'XAXX010101000';
export const RFC_EXTRANJERO = 'XEXX010101000';

// Estructura del RFC: 3 (moral) o 4 (física) letras, fecha AAMMDD y homoclave de 3 caracteres.
export const PATRON_RFC = /^([A-ZÑ&]{3,4})(\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])([A-Z\d]{3})$/;
export const PATRON_CODIGO_POSTAL = /^\d{5}$/;

export function tipoPersona(rfc: string): TipoPersona {
  return rfc.length === 12 ? 'M' : 'F';
}

export function descripcionRegimen(clave: string | null | undefined): string {
  const regimen = REGIMENES_FISCALES.find((item) => item.clave === clave);
  return regimen ? `${regimen.clave} - ${regimen.descripcion}` : (clave ?? '—');
}

export function descripcionUso(clave: string | null | undefined): string {
  const uso = USOS_CFDI.find((item) => item.clave === clave);
  return uso ? `${uso.clave} - ${uso.descripcion}` : (clave ?? '—');
}

export function admite(catalogo: readonly ClaveCatalogo[], clave: string, rfc: string): boolean {
  const item = catalogo.find((elemento) => elemento.clave === clave);
  return Boolean(item && item.personas.includes(tipoPersona(rfc)));
}
