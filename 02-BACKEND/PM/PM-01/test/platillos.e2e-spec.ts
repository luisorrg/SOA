import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { createPool, Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

const SUFIJO = `E2E-CAT-${Date.now()}`;
const NOMBRE = `Platillo ${SUFIJO}`;
const NOMBRE_EDITADO = `Platillo editado ${SUFIJO}`;

/**
 * Pruebas de integración contra MySQL real.
 * Se omiten automáticamente si no se define DB_HOST.
 *
 * Ejemplo:
 *   DB_HOST=localhost DB_USER=root DB_PASSWORD=... DB_NAME=cocina_economica npm run test:e2e
 *
 * Requieren las migraciones de base-de-datos/ aplicadas (050 incluye platillos).
 */
describe.skipIf(!process.env.DB_HOST)('PM-01 catálogo (e2e)', () => {
  let app: INestApplication<App>;
  let pool: Pool;
  let usuarioId: number;
  let pedidoId: number | undefined;
  let platilloId: number | undefined;

  beforeAll(async () => {
    pool = createPool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT ?? 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
      waitForConnections: true,
      connectionLimit: 5,
      decimalNumbers: true,
    });

    // Usuario mínimo para poder registrar un pedido histórico (FK registrado_por).
    const [roles] = await pool.execute<RowDataPacket[]>('SELECT id FROM roles ORDER BY id LIMIT 1');
    if (!roles.length) {
      throw new Error('No hay roles en la base de datos: aplica base-de-datos/migraciones/010_*.sql');
    }

    const [usuario] = await pool.execute<ResultSetHeader>(
      `INSERT INTO usuarios (rol_id, nombre, usuario, correo, password_hash, activo)
       VALUES (?, 'E2E Catálogo', ?, ?, 'hash-solo-pruebas', 1)`,
      [Number(roles[0].id), SUFIJO, `${SUFIJO}@test.local`],
    );
    usuarioId = usuario.insertId;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    if (!pool) return;

    if (pedidoId) {
      await pool.execute('DELETE FROM pedidos_partidas WHERE pedido_id = ?', [pedidoId]);
      await pool.execute('DELETE FROM pedidos WHERE id = ?', [pedidoId]);
    }
    if (platilloId) {
      await pool.execute('DELETE FROM platillos WHERE id = ?', [platilloId]);
    }
    if (usuarioId) {
      await pool.execute('DELETE FROM usuarios WHERE id = ?', [usuarioId]);
    }

    await pool.end();
    if (app) await app.close();
  });

  it('registra un platillo con precio y disponibilidad', async () => {
    const respuesta = await request(app.getHttpServer())
      .post('/api/platillos')
      .send({
        nombre: NOMBRE,
        tipo: 'GUISO',
        precio: 19.99,
        descripcion: 'Creado por la prueba e2e',
        disponible: true,
      })
      .expect(201);

    platilloId = Number(respuesta.body.id);
    expect(platilloId).toBeGreaterThan(0);
    expect(respuesta.body).toMatchObject({ nombre: NOMBRE, tipo: 'GUISO', activo: 1, disponible: 1 });
  });

  it('rechaza precios inválidos, nombres duplicados e ingrediente en platillo que no es bebida', async () => {
    await request(app.getHttpServer())
      .post('/api/platillos')
      .send({ nombre: `${NOMBRE} caro`, tipo: 'GUISO', precio: 10.555 })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/platillos')
      .send({ nombre: NOMBRE, tipo: 'GUISO', precio: 10 })
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/platillos')
      .send({ nombre: `${NOMBRE} con ing`, tipo: 'GUISO', precio: 10, ingrediente_id: 1 })
      .expect(400);
  });

  it('consulta el platillo en el listado y por ID', async () => {
    const lista = await request(app.getHttpServer()).get('/api/platillos').expect(200);
    expect(lista.body.some((p: { id: number }) => Number(p.id) === platilloId)).toBe(true);

    const detalle = await request(app.getHttpServer())
      .get(`/api/platillos/${platilloId}`)
      .expect(200);
    expect(detalle.body).toMatchObject({ id: platilloId, nombre: NOMBRE, activo: 1 });
  });

  it('edita precio y disponibilidad en una sola petición', async () => {
    const respuesta = await request(app.getHttpServer())
      .put(`/api/platillos/${platilloId}`)
      .send({ nombre: NOMBRE_EDITADO, tipo: 'GUISO', precio: 25.5, disponible: false })
      .expect(200);

    expect(respuesta.body).toMatchObject({
      nombre: NOMBRE_EDITADO,
      precio: 25.5,
      disponible: 0,
      activo: 1,
    });
  });

  it('marca el platillo como agotado y luego disponible otra vez', async () => {
    await request(app.getHttpServer())
      .patch(`/api/platillos/${platilloId}/disponibilidad`)
      .send({ disponible: true })
      .expect(200)
      .expect((res) => expect(res.body.disponible).toBe(1));

    await request(app.getHttpServer())
      .patch(`/api/platillos/${platilloId}/disponibilidad`)
      .send({ disponible: false })
      .expect(200)
      .expect((res) => expect(res.body.disponible).toBe(0));
  });

  it('desactiva lógicamente y deja de ofrecerse sin borrar el registro', async () => {
    const respuesta = await request(app.getHttpServer())
      .patch(`/api/platillos/${platilloId}/desactivar`)
      .expect(200);

    expect(respuesta.body).toMatchObject({ id: platilloId, activo: 0, disponible: 0 });

    const lista = await request(app.getHttpServer()).get('/api/platillos').expect(200);
    expect(lista.body.some((p: { id: number }) => Number(p.id) === platilloId)).toBe(false);

    const vendibles = await request(app.getHttpServer())
      .get('/api/platillos?soloVendibles=true')
      .expect(200);
    expect(vendibles.body.some((p: { id: number }) => Number(p.id) === platilloId)).toBe(false);

    // Sigue consultable por ID: lo necesitan recetas y la auditoría.
    const detalle = await request(app.getHttpServer())
      .get(`/api/platillos/${platilloId}`)
      .expect(200);
    expect(detalle.body).toMatchObject({ id: platilloId, activo: 0 });
  });

  it('no permite editar un platillo desactivado', async () => {
    await request(app.getHttpServer())
      .put(`/api/platillos/${platilloId}`)
      .send({ nombre: NOMBRE_EDITADO, tipo: 'GUISO', precio: 30 })
      .expect(400);
  });

  it('conserva el platillo en pedidos históricos y la FK impide borrarlo', async () => {
    const id = platilloId!;
    const [pedido] = await pool.execute<ResultSetHeader>(
      `INSERT INTO pedidos (folio, estado, modalidad, canal, registrado_por)
       VALUES (?, 'PENDIENTE', 'PARA_LLEVAR', 'MOSTRADOR', ?)`,
      [`E2E-${Date.now()}`, usuarioId],
    );
    pedidoId = pedido.insertId;
    const nuevoPedidoId = pedidoId;

    await pool.execute(
      `INSERT INTO pedidos_partidas (pedido_id, platillo_id, cantidad, precio_unitario, importe)
       VALUES (?, ?, 2, 19.99, 39.98)`,
      [nuevoPedidoId, id],
    );

    // El borrado físico debe fallar por la FK RESTRICT de pedidos_partidas.
    await expect(pool.execute('DELETE FROM platillos WHERE id = ?', [id]))
      .rejects.toMatchObject({ code: 'ER_ROW_IS_REFERENCED_2' });

    const [partidas] = await pool.execute<RowDataPacket[]>(
      `SELECT pp.cantidad, pp.precio_unitario, p.precio AS precio_actual, p.nombre
         FROM pedidos_partidas pp
         INNER JOIN platillos p ON p.id = pp.platillo_id
        WHERE pp.pedido_id = ? AND pp.platillo_id = ?`,
      [nuevoPedidoId, id],
    );

    expect(partidas).toHaveLength(1);
    // El precio del pedido queda congelado (19.99) aunque el catálogo ya diga 25.50 (RN-06).
    expect(partidas[0]).toMatchObject({
      cantidad: 2,
      precio_unitario: 19.99,
      precio_actual: 25.5,
      nombre: NOMBRE_EDITADO,
    });
  });

  it('reactiva el platillo y lo devuelve al catálogo', async () => {
    const respuesta = await request(app.getHttpServer())
      .patch(`/api/platillos/${platilloId}/reactivar`)
      .send({ disponible: false })
      .expect(200);

    expect(respuesta.body).toMatchObject({ id: platilloId, activo: 1, disponible: 0 });

    const lista = await request(app.getHttpServer()).get('/api/platillos').expect(200);
    expect(lista.body.some((p: { id: number }) => Number(p.id) === platilloId)).toBe(true);
  });
});
