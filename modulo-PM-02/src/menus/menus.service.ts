import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { MYSQL_POOL } from '../database/mysql.provider.js';
import type { MenuDto } from './dto/menu.dto.js';
import type { EstadoMenu, Menu, PlatilloMenu } from './menu.types.js';

type Conexion = Pool | PoolConnection;

interface MenuRow extends RowDataPacket {
  id: number;
  fecha: string;
  estado: EstadoMenu;
  publicado_en: string | null;
  creado_en: string;
  actualizado_en: string;
  platillo_id: number | null;
  nombre: string | null;
  tipo: PlatilloMenu['tipo'] | null;
  precio: number | null;
  orden: number | null;
  platillo_activo: number | null;
  platillo_disponible: number | null;
}

interface CatalogoRow extends RowDataPacket {
  id: number;
  activo: number;
}

interface MenuEstadoRow extends RowDataPacket {
  id: number;
  estado: EstadoMenu;
}

interface IdRow extends RowDataPacket {
  platillo_id: number;
}

// Solo se consultan asociaciones activas. Para la fecha publicada,
// además se ocultan platillos desactivados del catálogo.
const SELECT_MENU = `
  SELECT m.id, m.fecha, m.estado, m.publicado_en, m.creado_en, m.actualizado_en,
         p.id AS platillo_id, p.nombre, p.tipo, p.precio, mp.orden,
         p.activo AS platillo_activo, p.disponible AS platillo_disponible
    FROM menu_fecha m
    LEFT JOIN menu_platillos mp ON mp.menu_id = m.id AND mp.activo = 1
    LEFT JOIN platillos p ON p.id = mp.platillo_id
`;

@Injectable()
export class MenusService {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  async programar(input: MenuDto): Promise<Menu> {
    return this.transaccion(async (conn) => {
      // La restricción UNIQUE evita duplicados incluso con peticiones concurrentes.
      const [result] = await conn.execute<ResultSetHeader>(
        'INSERT INTO menu_fecha (fecha) VALUES (?)',
        [input.fecha],
      );
      await this.validarCatalogo(conn, input.platillos_ids);
      await this.guardarPlatillos(conn, result.insertId, input.platillos_ids);
      return this.obtener(result.insertId, conn);
    });
  }

  async editar(id: number, input: MenuDto): Promise<Menu> {
    return this.transaccion(async (conn) => {
      const actual = await this.bloquearMenu(conn, id);
      if (actual.estado !== 'BORRADOR') {
        throw new ConflictException('Solo se pueden editar menús en estado BORRADOR');
      }

      await this.validarCatalogo(conn, input.platillos_ids);
      await conn.execute(
        'UPDATE menu_fecha SET fecha = ?, actualizado_en = CURRENT_TIMESTAMP(3) WHERE id = ?',
        [input.fecha, id],
      );

      // El PUT reemplaza la selección de un borrador, no un menú histórico.
      await conn.execute('DELETE FROM menu_platillos WHERE menu_id = ?', [id]);
      await this.guardarPlatillos(conn, id, input.platillos_ids);
      return this.obtener(id, conn);
    });
  }

  async publicar(id: number): Promise<Menu> {
    return this.transaccion(async (conn) => {
      const actual = await this.bloquearMenu(conn, id);

      // Reintentar publicar no cambia la fecha/hora original de publicación.
      if (actual.estado === 'PUBLICADO') return this.obtener(id, conn);

      const [rows] = await conn.execute<IdRow[]>(
        'SELECT platillo_id FROM menu_platillos WHERE menu_id = ? AND activo = 1 ORDER BY orden',
        [id],
      );
      if (rows.length === 0) {
        throw new ConflictException('No se puede publicar un menú vacío');
      }

      // Es posible que PM-01 haya desactivado un platillo después de programarlo.
      await this.validarCatalogo(conn, rows.map((r) => r.platillo_id));

      await conn.execute(
        `UPDATE menu_fecha
            SET estado = 'PUBLICADO', publicado_en = CURRENT_TIMESTAMP(3)
          WHERE id = ?`,
        [id],
      );
      return this.obtener(id, conn);
    });
  }

  async listar(estado?: EstadoMenu): Promise<Menu[]> {
    const filtro = estado === undefined ? '' : 'WHERE m.estado = ?';
    const [rows] = await this.db.execute<MenuRow[]>(
      `${SELECT_MENU} ${filtro} ORDER BY m.fecha DESC, mp.orden, mp.id`,
      estado === undefined ? [] : [estado],
    );
    return this.mapearMenus(rows, false);
  }

  async obtener(id: number, conn: Conexion = this.db): Promise<Menu> {
    const [rows] = await conn.execute<MenuRow[]>(
      `${SELECT_MENU} WHERE m.id = ? ORDER BY mp.orden, mp.id`,
      [id],
    );
    const [menu] = this.mapearMenus(rows, false);
    if (!menu) throw new NotFoundException('Menú no encontrado');
    return menu;
  }

  async consultarPorFecha(fecha: string): Promise<Menu> {
    const [rows] = await this.db.execute<MenuRow[]>(
      `${SELECT_MENU} WHERE m.fecha = ? AND m.estado = 'PUBLICADO' ORDER BY mp.orden, mp.id`,
      [fecha],
    );
    const [menu] = this.mapearMenus(rows, true);
    if (!menu) throw new NotFoundException('No hay un menú publicado para esa fecha');
    return menu;
  }

  private async bloquearMenu(conn: PoolConnection, id: number): Promise<MenuEstadoRow> {
    const [rows] = await conn.execute<MenuEstadoRow[]>(
      'SELECT id, estado FROM menu_fecha WHERE id = ? FOR UPDATE',
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Menú no encontrado');
    return rows[0];
  }

  private async validarCatalogo(conn: PoolConnection, ids: number[]): Promise<void> {
    if (!ids.length) return;
    // Los parámetros se escapan por mysql2: nunca se concatena un ID de entrada.
    // Se bloquean las filas del catálogo durante la validación y la escritura.
    const [rows] = await conn.execute<CatalogoRow[]>(
      `SELECT id, activo FROM platillos WHERE id IN (${ids.map(() => '?').join(', ')})
        ORDER BY id FOR UPDATE`,
      ids,
    );
    const catalogo = new Map(rows.map((r) => [r.id, Number(r.activo) === 1]));
    const inexistentes = ids.filter((id) => !catalogo.has(id));
    if (inexistentes.length) {
      throw new BadRequestException(`Platillos inexistentes: ${inexistentes.join(', ')}`);
    }
    const desactivados = ids.filter((id) => !catalogo.get(id));
    if (desactivados.length) {
      throw new BadRequestException(`Platillos desactivados: ${desactivados.join(', ')}`);
    }
    // Un platillo activo pero agotado puede programarse; la consulta devuelve
    // su disponibilidad vigente. PM-02 no modifica inventario ni el catálogo.
  }

  private async guardarPlatillos(conn: PoolConnection, id: number, ids: number[]): Promise<void> {
    if (!ids.length) return;
    const valores = ids.map(() => '(?, ?, ?)').join(', ');
    const params = ids.flatMap((platilloId, indice) => [id, platilloId, indice + 1]);
    await conn.execute(
      `INSERT INTO menu_platillos (menu_id, platillo_id, orden) VALUES ${valores}`,
      params,
    );
  }

  private mapearMenus(rows: MenuRow[], soloCatalogoActivo: boolean): Menu[] {
    const menus = new Map<number, Menu>();
    for (const row of rows) {
      let menu = menus.get(row.id);
      if (!menu) {
        menu = {
          id: row.id,
          fecha: row.fecha,
          estado: row.estado,
          publicado_en: row.publicado_en,
          creado_en: row.creado_en,
          actualizado_en: row.actualizado_en,
          platillos_ids: [],
          platillos: [],
        };
        menus.set(row.id, menu);
      }

      if (row.platillo_id === null) continue;
      const activo = Number(row.platillo_activo) === 1;
      if (soloCatalogoActivo && !activo) continue;
      menu.platillos_ids.push(row.platillo_id);
      menu.platillos.push({
        id: row.platillo_id,
        nombre: row.nombre!,
        tipo: row.tipo!,
        precio: Number(row.precio),
        orden: row.orden!,
        activo,
        disponible: activo && Number(row.platillo_disponible) === 1,
      });
    }
    return [...menus.values()];
  }

  private async transaccion<T>(operacion: (conn: PoolConnection) => Promise<T>): Promise<T> {
    const conn = await this.db.getConnection();
    let iniciada = false;
    let descartada = false;
    try {
      await conn.beginTransaction();
      iniciada = true;
      const resultado = await operacion(conn);
      await conn.commit();
      return resultado;
    } catch (error) {
      if (iniciada) {
        try {
          await conn.rollback();
        } catch {
          // Si se perdió la conexión, no devolverla al pool en estado incierto.
          conn.destroy();
          descartada = true;
        }
      }
      const codigo = (error as { code?: string } | null)?.code;
      if (codigo === 'ER_DUP_ENTRY') {
        throw new ConflictException('Ya existe un menú para esa fecha o un platillo repetido');
      }
      if (codigo === 'ER_NO_REFERENCED_ROW_2') {
        throw new ConflictException('Una referencia del menú dejó de existir');
      }
      if (codigo === 'ER_LOCK_DEADLOCK' || codigo === 'ER_LOCK_WAIT_TIMEOUT') {
        throw new ConflictException('El menú se está modificando; vuelva a intentar');
      }
      throw error;
    } finally {
      if (!descartada) conn.release();
    }
  }
}
