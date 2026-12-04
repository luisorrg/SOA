// Doble de mysql2 para probar las rutas y las reglas sin servidor MySQL.
// Las pruebas mysql.integration.mjs verifican las mismas reglas en MySQL real.
export class FakeMysql {
  constructor() {
    this.catalogo = new Map([
      [10, { id: 10, nombre: 'Tacos al pastor', tipo: 'GUISO', precio: 85, activo: 1, disponible: 1 }],
      [11, { id: 11, nombre: 'Hamburguesa', tipo: 'INDIVIDUAL', precio: 65, activo: 1, disponible: 0 }],
      [12, { id: 12, nombre: 'Papas fritas', tipo: 'INDIVIDUAL', precio: 45, activo: 0, disponible: 0 }],
    ]);
    this.menus = new Map();
    this.detalles = new Map();
    this.nextId = 1;
    this.commits = 0;
    this.rollbacks = 0;
    this.releases = 0;
    this.failNextDetail = false;
  }

  async getConnection() {
    const self = this;
    let snapshot;
    return {
      async beginTransaction() {
        snapshot = structuredClone({ menus: self.menus, detalles: self.detalles, nextId: self.nextId });
      },
      async rollback() {
        Object.assign(self, snapshot);
        self.rollbacks++;
      },
      async commit() { self.commits++; },
      release() { self.releases++; },
      execute: self.execute.bind(self),
    };
  }

  async execute(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();
    const now = '2026-12-03 12:00:00.000';
    const duplicate = () => Object.assign(new Error('duplicate'), { code: 'ER_DUP_ENTRY' });
    const result = (data) => [data, []];

    if (q.startsWith('INSERT INTO menu_fecha')) {
      const [fecha] = params;
      if ([...this.menus.values()].some(m => m.fecha === fecha)) throw duplicate();
      const id = this.nextId++;
      this.menus.set(id, { id, fecha, estado: 'BORRADOR', publicado_en: null, creado_en: now, actualizado_en: now });
      return result({ insertId: id, affectedRows: 1 });
    }
    if (q.startsWith('SELECT id, activo FROM platillos')) {
      return result(params.map(id => this.catalogo.get(id)).filter(Boolean));
    }
    if (q.startsWith('INSERT INTO menu_platillos')) {
      if (this.failNextDetail) {
        this.failNextDetail = false;
        throw Object.assign(new Error('simulated lock'), { code: 'ER_LOCK_DEADLOCK' });
      }
      for (let i = 0; i < params.length; i += 3) {
        const [menuId, platillo_id, orden] = params.slice(i, i + 3);
        const rows = this.detalles.get(menuId) ?? [];
        rows.push({ platillo_id, orden, activo: 1 });
        this.detalles.set(menuId, rows);
      }
      return result({ affectedRows: params.length / 3 });
    }
    if (q.startsWith('SELECT id, estado FROM menu_fecha')) {
      const menu = this.menus.get(params[0]);
      return result(menu ? [{ id: menu.id, estado: menu.estado }] : []);
    }
    if (q.startsWith('UPDATE menu_fecha SET fecha')) {
      const [fecha, id] = params;
      if ([...this.menus.values()].some(m => m.id !== id && m.fecha === fecha)) throw duplicate();
      this.menus.get(id).fecha = fecha;
      return result({ affectedRows: 1 });
    }
    if (q.startsWith('DELETE FROM menu_platillos')) {
      this.detalles.delete(params[0]);
      return result({ affectedRows: 1 });
    }
    if (q.startsWith('SELECT platillo_id FROM menu_platillos')) {
      return result((this.detalles.get(params[0]) ?? []).filter(p => p.activo));
    }
    if (q.startsWith("UPDATE menu_fecha SET estado = 'PUBLICADO'")) {
      Object.assign(this.menus.get(params[0]), { estado: 'PUBLICADO', publicado_en: now });
      return result({ affectedRows: 1 });
    }
    if (q.startsWith('SELECT m.id, m.fecha')) {
      let menus = [...this.menus.values()];
      if (q.includes('WHERE m.id = ?')) menus = menus.filter(m => m.id === params[0]);
      if (q.includes("WHERE m.fecha = ? AND m.estado = 'PUBLICADO'")) {
        menus = menus.filter(m => m.fecha === params[0] && m.estado === 'PUBLICADO');
      }
      if (q.includes('WHERE m.estado = ?')) menus = menus.filter(m => m.estado === params[0]);
      menus.sort((a, b) => b.fecha.localeCompare(a.fecha));
      return result(menus.flatMap(menu => {
        const detalles = (this.detalles.get(menu.id) ?? []).filter(d => d.activo).sort((a, b) => a.orden - b.orden);
        if (!detalles.length) return [{ ...menu, platillo_id: null }];
        return detalles.map(d => {
          const p = this.catalogo.get(d.platillo_id);
          return { ...menu, platillo_id: p.id, nombre: p.nombre, tipo: p.tipo, precio: p.precio,
            orden: d.orden, platillo_activo: p.activo, platillo_disponible: p.disponible };
        });
      }));
    }
    throw new Error('Consulta no implementada en el doble de prueba: ' + q);
  }
}
