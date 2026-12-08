export type EstadoMenu = 'BORRADOR' | 'PUBLICADO';

export interface PlatilloMenu {
  id: number;
  nombre: string;
  tipo: 'GUISO' | 'INDIVIDUAL' | 'BEBIDA' | 'COMBO';
  precio: number;
  orden: number;
  activo: boolean;
  disponible: boolean;
}

export interface Menu {
  id: number;
  fecha: string;
  estado: EstadoMenu;
  publicado_en: string | null;
  creado_en: string;
  actualizado_en: string;
  platillos_ids: number[];
  platillos: PlatilloMenu[];
}
