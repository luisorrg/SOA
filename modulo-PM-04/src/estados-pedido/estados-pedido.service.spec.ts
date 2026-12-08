import { EstadoPedido as E, RolUsuario as R } from './dominio/estado-pedido.js';
import { ConflictoConcurrenciaError } from './dominio/errores.js';
import { EstadosPedidoService } from './estados-pedido.service.js';
import { PublicadorEventosPedidoMemoria } from './infraestructura/memoria/publicador-eventos.memoria.js';
import { RepositorioEstadosPedidoMemoria } from './infraestructura/memoria/repositorio-estados.memoria.js';

describe('EstadosPedidoService', () => {
  let repo: RepositorioEstadosPedidoMemoria;
  let eventos: PublicadorEventosPedidoMemoria;
  let servicio: EstadosPedidoService;

  beforeEach(() => {
    repo = new RepositorioEstadosPedidoMemoria();
    repo.reiniciar([{ id: 1, estado: E.REGISTRADO }]);
    eventos = new PublicadorEventosPedidoMemoria();
    servicio = new EstadosPedidoService(repo, eventos);
  });

  it('si otro usuario cambia el estado entre la lectura y la escritura, responde conflicto y no registra nada', async () => {
    // Simula que, justo después de leer el pedido, caja lo cancela desde otra terminal
    const obtenerOriginal = repo.obtenerPedido.bind(repo);
    vi.spyOn(repo, 'obtenerPedido').mockImplementationOnce(async (id) => {
      const leido = await obtenerOriginal(id);
      await repo.registrarTransicion({
        pedidoId: id,
        estadoAnterior: E.REGISTRADO,
        estadoNuevo: E.CANCELADO,
        motivo: 'Cancelado en otra terminal',
        usuarioId: 20,
        rolUsuario: R.CAJA,
        claveIdempotencia: null,
      });
      return leido;
    });

    await expect(
      servicio.cambiarEstado(1, E.EN_PREPARACION, { id: 10, rol: R.COCINA }),
    ).rejects.toBeInstanceOf(ConflictoConcurrenciaError);

    const historial = await repo.listarHistorial(1);
    expect(historial.map((h) => h.estadoNuevo)).toEqual([E.CANCELADO]);
    expect(eventos.publicados).toHaveLength(0);
  });

  it('guarda el motivo sin espacios sobrantes y lo propaga en el evento', async () => {
    await servicio.cancelar(1, { id: 20, rol: R.CAJA }, '  Cliente se retiró  ');
    const [h] = await repo.listarHistorial(1);
    expect(h.motivo).toBe('Cliente se retiró');
    expect(eventos.publicados[0].motivo).toBe('Cliente se retiró');
  });
});
