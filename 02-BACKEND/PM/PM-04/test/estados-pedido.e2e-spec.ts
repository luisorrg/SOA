import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configurarApp } from '../src/configurar-app.js';
import { PublicadorEventosPedidoMemoria } from '../src/estados-pedido/infraestructura/memoria/publicador-eventos.memoria.js';
import { RepositorioEstadosPedidoMemoria } from '../src/estados-pedido/infraestructura/memoria/repositorio-estados.memoria.js';
import { PUBLICADOR_EVENTOS_PEDIDO } from '../src/estados-pedido/puertos/publicador-eventos.js';
import { REPOSITORIO_ESTADOS_PEDIDO } from '../src/estados-pedido/puertos/repositorio-estados.js';

const COCINA = { 'x-usuario-id': '10', 'x-usuario-rol': 'COCINA' };
const CAJA = { 'x-usuario-id': '20', 'x-usuario-rol': 'CAJA' };
const ADMIN = { 'x-usuario-id': '1', 'x-usuario-rol': 'ADMINISTRACION' };

describe('PM-04 · API de estados de pedidos (e2e)', () => {
  let app: INestApplication<App>;
  let eventos: PublicadorEventosPedidoMemoria;
  let repo: RepositorioEstadosPedidoMemoria;

  beforeEach(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configurarApp(modulo.createNestApplication({ logger: false }));
    await app.init();
    eventos = modulo.get(PUBLICADOR_EVENTOS_PEDIDO);
    repo = modulo.get(REPOSITORIO_ESTADOS_PEDIDO);
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // --- Entregable: "Una transición válida queda registrada" ---
  it('una transición válida cambia el estado y queda en el historial', async () => {
    const res = await http()
      .patch('/pedidos/1/estado')
      .set(COCINA)
      .send({ estado: 'EN_PREPARACION' })
      .expect(200);

    expect(res.body).toMatchObject({
      pedidoId: 1,
      estadoAnterior: 'REGISTRADO',
      estadoActual: 'EN_PREPARACION',
      repetido: false,
      registro: { usuarioId: 10, rolUsuario: 'COCINA' },
    });

    const hist = await http().get('/pedidos/1/historial').set(COCINA).expect(200);
    expect(hist.body).toHaveLength(1);
    expect(hist.body[0]).toMatchObject({ estadoAnterior: 'REGISTRADO', estadoNuevo: 'EN_PREPARACION' });

    expect(eventos.publicados).toHaveLength(1);
    expect(eventos.publicados[0]).toMatchObject({ pedidoId: 1, estadoNuevo: 'EN_PREPARACION' });
  });

  it('recorre el flujo completo hasta ENTREGADO y conserva el orden del historial', async () => {
    await http().patch('/pedidos/1/estado').set(COCINA).send({ estado: 'EN_PREPARACION' }).expect(200);
    await http().patch('/pedidos/1/estado').set(COCINA).send({ estado: 'LISTO' }).expect(200);
    await http().patch('/pedidos/1/estado').set(CAJA).send({ estado: 'ENTREGADO' }).expect(200);

    const hist = await http().get('/pedidos/1/historial').set(ADMIN).expect(200);
    expect(hist.body.map((h: { estadoNuevo: string }) => h.estadoNuevo)).toEqual([
      'EN_PREPARACION',
      'LISTO',
      'ENTREGADO',
    ]);
  });

  // --- Entregable: "una inválida se rechaza" ---
  it('rechaza una transición inválida con 422 y no altera nada', async () => {
    const res = await http().patch('/pedidos/1/estado').set(ADMIN).send({ estado: 'ENTREGADO' }).expect(422);

    expect(res.body).toMatchObject({
      codigo: 'TRANSICION_INVALIDA',
      detalles: { estadoActual: 'REGISTRADO', estadoSolicitado: 'ENTREGADO' },
    });
    expect(res.body.detalles.estadosPermitidos).toEqual(['EN_PREPARACION', 'CANCELADO']);

    const estado = await http().get('/pedidos/1/estado').set(ADMIN).expect(200);
    expect(estado.body.estado).toBe('REGISTRADO');
    expect(await repo.listarHistorial(1)).toHaveLength(0);
    expect(eventos.publicados).toHaveLength(0);
  });

  it('no permite salir de un estado final', async () => {
    await http().patch('/pedidos/5/estado').set(ADMIN).send({ estado: 'CANCELADO', motivo: 'x' }).expect(422);
    await http().patch('/pedidos/6/estado').set(ADMIN).send({ estado: 'REGISTRADO' }).expect(422);
  });

  it('rechaza un estado que no existe (400) y un pedido inexistente (404)', async () => {
    await http().patch('/pedidos/1/estado').set(ADMIN).send({ estado: 'PAGADO' }).expect(400);
    const res = await http().patch('/pedidos/999/estado').set(ADMIN).send({ estado: 'LISTO' }).expect(404);
    expect(res.body.codigo).toBe('PEDIDO_NO_ENCONTRADO');
  });

  // --- Cancelaciones ---
  it('cancela antes de preparar con motivo, sin marcar inventario', async () => {
    const res = await http()
      .post('/pedidos/2/cancelacion')
      .set(CAJA)
      .send({ motivo: 'El cliente se retiró' })
      .expect(200);
    expect(res.body).toMatchObject({
      estadoActual: 'CANCELADO',
      registro: { motivo: 'El cliente se retiró' },
    });
    expect(eventos.publicados[0].afectaInventario).toBe(false);
  });

  it('exige motivo para cancelar', async () => {
    await http().post('/pedidos/2/cancelacion').set(CAJA).send({}).expect(400);
    const res = await http().patch('/pedidos/2/estado').set(CAJA).send({ estado: 'CANCELADO' }).expect(400);
    expect(res.body.codigo).toBe('MOTIVO_REQUERIDO');
  });

  it('solo administración cancela un pedido en preparación, y el evento avisa a inventario', async () => {
    const r = await http()
      .post('/pedidos/3/cancelacion')
      .set(CAJA)
      .send({ motivo: 'Error de captura' })
      .expect(403);
    expect(r.body.codigo).toBe('ROL_NO_AUTORIZADO');

    await http().post('/pedidos/3/cancelacion').set(ADMIN).send({ motivo: 'Error de captura' }).expect(200);
    expect(eventos.publicados.at(-1)).toMatchObject({ estadoNuevo: 'CANCELADO', afectaInventario: true });
  });

  // --- Permisos e identidad ---
  it('rechaza solicitudes sin identidad (401) y roles sin permiso (403)', async () => {
    await http().get('/pedidos/1/estado').expect(401);
    await http().get('/pedidos/1/estado').set({ 'x-usuario-id': '1', 'x-usuario-rol': 'CHEF' }).expect(401);
    await http().patch('/pedidos/1/estado').set(CAJA).send({ estado: 'EN_PREPARACION' }).expect(403);
  });

  it('muestra solo las acciones disponibles para el rol', async () => {
    const cocina = await http().get('/pedidos/1/estado').set(COCINA).expect(200);
    expect(cocina.body.accionesDisponibles.map((a: { estado: string }) => a.estado)).toEqual([
      'EN_PREPARACION',
    ]);

    const admin = await http().get('/pedidos/1/estado').set(ADMIN).expect(200);
    expect(admin.body.accionesDisponibles).toHaveLength(2);
  });

  // --- Reintentos y concurrencia ---
  it('un reintento con la misma clave no duplica historial ni eventos', async () => {
    const cuerpo = { estado: 'EN_PREPARACION', claveIdempotencia: 'click-abc-123' };
    await http().patch('/pedidos/1/estado').set(COCINA).send(cuerpo).expect(200);
    const segunda = await http().patch('/pedidos/1/estado').set(COCINA).send(cuerpo).expect(200);

    expect(segunda.body.repetido).toBe(true);
    expect(await repo.listarHistorial(1)).toHaveLength(1);
    expect(eventos.publicados).toHaveLength(1);
  });

  it('rechaza reutilizar una clave de idempotencia para otra acción', async () => {
    await http()
      .patch('/pedidos/1/estado')
      .set(COCINA)
      .send({ estado: 'EN_PREPARACION', claveIdempotencia: 'click-abc-123' })
      .expect(200);
    const res = await http()
      .patch('/pedidos/1/estado')
      .set(COCINA)
      .send({ estado: 'LISTO', claveIdempotencia: 'click-abc-123' })
      .expect(422);

    expect(res.body).toMatchObject({
      codigo: 'CLAVE_IDEMPOTENCIA_REUTILIZADA',
      detalles: { estadoOriginal: 'EN_PREPARACION', estadoSolicitado: 'LISTO' },
    });
    expect(await repo.listarHistorial(1)).toHaveLength(1);
  });

  it('solo administración cancela un pedido listo', async () => {
    await http().post('/pedidos/4/cancelacion').set(CAJA).send({ motivo: 'Platillo equivocado' }).expect(403);
    const res = await http()
      .post('/pedidos/4/cancelacion')
      .set(ADMIN)
      .send({ motivo: 'Platillo equivocado' })
      .expect(200);
    expect(res.body).toMatchObject({ estadoAnterior: 'LISTO', estadoActual: 'CANCELADO' });
    expect(eventos.publicados.at(-1)?.afectaInventario).toBe(true);
  });

  // --- Formato uniforme de errores { codigo, mensaje, detalles } ---
  it('los errores de validación usan el formato uniforme', async () => {
    const estado = await http().patch('/pedidos/1/estado').set(ADMIN).send({ estado: 'PAGADO' }).expect(400);
    expect(estado.body).toMatchObject({ codigo: 'SOLICITUD_INVALIDA', mensaje: expect.any(String) });
    expect(estado.body.detalles.errores[0]).toContain('estado');

    const extra = await http()
      .patch('/pedidos/1/estado')
      .set(ADMIN)
      .send({ estado: 'LISTO', precio: 10 })
      .expect(400);
    expect(extra.body.codigo).toBe('SOLICITUD_INVALIDA');

    const id = await http().get('/pedidos/abc/estado').set(ADMIN).expect(400);
    expect(id.body).toMatchObject({ codigo: 'SOLICITUD_INVALIDA', detalles: null });
  });

  it('el error de identidad usa el formato uniforme', async () => {
    const res = await http().get('/pedidos/1/estado').expect(401);
    expect(res.body).toEqual({ codigo: 'NO_AUTENTICADO', mensaje: expect.any(String), detalles: null });
  });

  it('expone el catálogo de estados y transiciones', async () => {
    const res = await http().get('/pedidos/estados/catalogo').set(ADMIN).expect(200);
    expect(res.body.estados).toHaveLength(5);
    expect(res.body.transiciones.length).toBeGreaterThan(0);
  });
});
