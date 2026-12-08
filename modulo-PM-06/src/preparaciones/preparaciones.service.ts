import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CreatePreparacionDto } from './dto/create-preparacion.dto';
import { InsumosInsuficientesException } from './errors/insumos-insuficientes.exception';
import {
  IInventarioGateway,
  INVENTARIO_GATEWAY,
  IPreparacionesRepository,
  IRecetasGateway,
  PREPARACIONES_REPOSITORY,
  RECETAS_GATEWAY,
} from './interfaces/external-services.interface';
import { InsumoConsumo, Preparacion } from './interfaces/preparacion.interface';

/** IV-02 acepta máximo 3 decimales en unidad base. Se redondea hacia arriba para no descontar de menos. */
const aTresDecimales = (n: number) => Math.ceil(n * 1000 - 1e-9) / 1000;

@Injectable()
export class PreparacionesService {
  /** Referencias que se están procesando ahora mismo (evita doble clic simultáneo). */
  private enCurso = new Set<string>();

  constructor(
    @Inject(RECETAS_GATEWAY) private readonly recetas: IRecetasGateway,
    @Inject(INVENTARIO_GATEWAY) private readonly inventario: IInventarioGateway,
    @Inject(PREPARACIONES_REPOSITORY) private readonly repo: IPreparacionesRepository,
  ) {}

  async registrar(dto: CreatePreparacionDto): Promise<{ preparacion: Preparacion; yaRegistrada: boolean }> {
    const referencia = dto.referencia.trim();

    // 1) Idempotencia de PM-06: misma referencia = mismo registro.
    const existente = await this.repo.buscarPorReferencia(referencia);
    if (existente) {
      // Si se cayó a medias (guardado pero sin descontar), se completa; IV-02 evita el doble descuento.
      if (existente.estado === 'PENDIENTE' && existente.momento === 'INMEDIATO') {
        return { preparacion: await this.descontarYMarcar(existente, dto.usuarioId), yaRegistrada: true };
      }
      return { preparacion: existente, yaRegistrada: true };
    }

    if (this.enCurso.has(referencia)) {
      throw new ConflictException(`La referencia ${referencia} ya se está procesando`);
    }
    this.enCurso.add(referencia);

    try {
      // 2) PM-05: insumos por porciones, en unidad base.
      const calculo = await this.recetas.calcular(dto.platilloId, dto.porciones);
      if (!calculo.insumosRequeridos?.length) {
        throw new BadRequestException('La receta no tiene insumos que descontar');
      }
      const insumos: InsumoConsumo[] = calculo.insumosRequeridos.map((i) => ({
        ingredienteId: i.ingredienteId,
        nombreIngrediente: i.nombreIngrediente,
        cantidad: aTresDecimales(i.cantidadRequeridaBase),
        unidad: i.unidadBase,
      }));

      // 3) Se guarda primero para tener el id, que es el "origen" que IV-02 liga a cada movimiento.
      const momento = dto.momento ?? 'INMEDIATO';
      const guardada = await this.repo.guardar({
        referencia,
        platilloId: dto.platilloId,
        nombrePlatillo: calculo.nombrePlatillo,
        porciones: dto.porciones,
        momento,
        origenTipo: dto.origenTipo ?? 'PREPARACION_LOTE',
        estado: 'PENDIENTE',
        insumos,
        creadaEn: new Date().toISOString(),
        descontadaEn: null,
      });

      if (momento === 'AL_ENTREGAR') return { preparacion: guardada, yaRegistrada: false };

      // 4) Descuento inmediato. Si falta inventario, no queda registro (nada se guardó ni se descontó).
      try {
        return { preparacion: await this.descontarYMarcar(guardada, dto.usuarioId), yaRegistrada: false };
      } catch (e) {
        if (e instanceof InsumosInsuficientesException) await this.repo.eliminar(guardada.id);
        throw e;
      }
    } finally {
      this.enCurso.delete(referencia);
    }
  }

  /** Para registros AL_ENTREGAR: descuenta cuando el cliente recibe el platillo. */
  async descontar(id: number, usuarioId: number): Promise<Preparacion> {
    const p = await this.obtener(id);
    if (p.estado === 'DESCONTADA') return p; // una sola vez
    return this.descontarYMarcar(p, usuarioId);
  }

  listar() {
    return this.repo.listar();
  }

  async obtener(id: number): Promise<Preparacion> {
    const p = await this.repo.buscarPorId(id);
    if (!p) throw new NotFoundException(`Preparación ${id} no existe`);
    return p;
  }

  private async descontarYMarcar(p: Preparacion, usuarioId: number): Promise<Preparacion> {
    await this.inventario.descontar({
      idempotencyKey: `prep-${p.id}`,
      usuarioId,
      origenTipo: p.origenTipo,
      origenId: p.id,
      items: p.insumos.map((i) => ({ ingredienteId: i.ingredienteId, cantidad: i.cantidad, unidad: i.unidad })),
    });
    return this.repo.marcarDescontada(p.id);
  }
}
