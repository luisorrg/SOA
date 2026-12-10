import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateRecetaDto } from './dto/create-receta.dto';
import {
  INVENTARIO_GATEWAY,
  PLATILLOS_GATEWAY,
  RECETAS_REPOSITORY,
} from './interfaces/external-services.interface';
import type {
  IInventarioGateway,
  IPlatillosGateway,
  IRecetasRepository,
} from './interfaces/external-services.interface';
import type {
  IngredienteReceta,
  InsumoCalculado,
  Receta,
  ResultadoCalculoInsumos,
  UnidadBase,
} from './interfaces/receta.interface';

@Injectable()
export class RecetasService {
  constructor(
    @Inject(PLATILLOS_GATEWAY)
    private readonly platillosGateway: IPlatillosGateway,

    @Inject(INVENTARIO_GATEWAY)
    private readonly inventarioGateway: IInventarioGateway,

    @Inject(RECETAS_REPOSITORY)
    private readonly recetasRepository: IRecetasRepository,
  ) {}

  async registrarReceta(dto: CreateRecetaDto): Promise<Receta> {
    // 1. Validar platillo contra PM-01
    const platillo = await this.platillosGateway.obtenerPlatilloPorId(dto.platilloId);
    if (!platillo) {
      throw new NotFoundException(
        `El platillo con ID ${dto.platilloId} no existe en el catálogo (PM-01).`,
      );
    }
    if (!platillo.activo) {
      throw new BadRequestException(
        `El platillo '${platillo.nombre}' está desactivado y no admite recetas.`,
      );
    }
    if (platillo.esBebida) {
      throw new BadRequestException(
        `El platillo '${platillo.nombre}' es una bebida; por regla RN-15 las bebidas no llevan receta.`,
      );
    }

    // 2. Validar ingredientes contra IV-01 y verificar compatibilidad de unidades
    const ingredientesValidados: IngredienteReceta[] = [];
    const idsVistos = new Set<number>();

    for (let i = 0; i < dto.ingredientes.length; i++) {
      const item = dto.ingredientes[i];
      if (idsVistos.has(item.ingredienteId)) {
        throw new BadRequestException(
          `El ingrediente con ID ${item.ingredienteId} está duplicado en la receta.`,
        );
      }
      idsVistos.add(item.ingredienteId);

      const ingredienteInfo = await this.inventarioGateway.obtenerIngredientePorId(
        item.ingredienteId,
      );
      if (!ingredienteInfo) {
        throw new NotFoundException(
          `El ingrediente con ID ${item.ingredienteId} no existe en Inventario (IV-01).`,
        );
      }
      if (!ingredienteInfo.activo) {
        throw new BadRequestException(
          `El ingrediente '${ingredienteInfo.nombre}' está desactivado en Inventario (IV-01).`,
        );
      }

      // Comprueba que la unidad de receta pueda convertirse a la unidadBase de IV-01
      this.convertirAUnidadBase(item.cantidad, item.unidad, ingredienteInfo.unidadBase);

      ingredientesValidados.push({
        ingredienteId: item.ingredienteId,
        nombreIngrediente: ingredienteInfo.nombre,
        cantidad: item.cantidad,
        unidad: item.unidad,
        unidadBase: ingredienteInfo.unidadBase,
        orden: item.orden ?? i + 1,
      });
    }

    // 3. Persistir en BD-01
    const guardada = await this.recetasRepository.guardar({
      platilloId: platillo.id,
      nombrePlatillo: platillo.nombre,
      rendimientoPorciones: dto.rendimientoPorciones,
      ingredientes: ingredientesValidados,
    });

    return {
      ...guardada,
      nombrePlatillo: guardada.nombrePlatillo ?? platillo.nombre,
    };
  }

  async listarRecetas(): Promise<Receta[]> {
    const recetas = await this.recetasRepository.listarTodas();
    // La tabla de recetas no guarda el nombre: se completa con el catálogo de PM-01.
    return Promise.all(
      recetas.map(async (receta) => ({
        ...receta,
        nombrePlatillo: receta.nombrePlatillo ?? (await this.nombreDePlatillo(receta.platilloId)),
      })),
    );
  }

  /** Nombre del platillo en PM-01; si PM-01 no responde, se usa "Platillo #id". */
  private async nombreDePlatillo(platilloId: number): Promise<string> {
    try {
      const platillo = await this.platillosGateway.obtenerPlatilloPorId(platilloId);
      return platillo?.nombre ?? `Platillo #${platilloId}`;
    } catch {
      return `Platillo #${platilloId}`;
    }
  }

  async obtenerRecetaPorId(recetaId: number): Promise<Receta> {
    const receta = await this.recetasRepository.buscarPorId(recetaId);
    if (!receta) {
      throw new NotFoundException(`No existe la receta con ID ${recetaId}.`);
    }
    return receta;
  }

  async obtenerRecetaPorPlatillo(platilloId: number): Promise<Receta> {
    const receta = await this.recetasRepository.buscarPorPlatilloId(platilloId);
    if (!receta) {
      throw new NotFoundException(
        `No existe una receta registrada para el platillo ${platilloId}.`,
      );
    }
    return receta;
  }

  async calcularPorPlatillo(
    platilloId: number,
    porcionesSolicitadas: number,
  ): Promise<ResultadoCalculoInsumos> {
    const receta = await this.obtenerRecetaPorPlatillo(platilloId);
    return this.ejecutarCalculo(receta, porcionesSolicitadas);
  }

  async calcularPorRecetaId(
    recetaId: number,
    porcionesSolicitadas: number,
  ): Promise<ResultadoCalculoInsumos> {
    const receta = await this.obtenerRecetaPorId(recetaId);
    return this.ejecutarCalculo(receta, porcionesSolicitadas);
  }

  private async ejecutarCalculo(
    receta: Receta,
    porcionesSolicitadas: number,
  ): Promise<ResultadoCalculoInsumos> {
    if (!porcionesSolicitadas || porcionesSolicitadas <= 0) {
      throw new BadRequestException('porciones debe ser un número mayor a 0.');
    }

    const factorEscala = porcionesSolicitadas / receta.rendimientoPorciones;

    const insumos: InsumoCalculado[] = await Promise.all(
      receta.ingredientes.map(async (ing) => {
        let unidadBase = ing.unidadBase;
        let nombreIngrediente = ing.nombreIngrediente;

        // Si en BD-01 aún no venían enriquecidos, consultamos IV-01 al momento
        if (!unidadBase || !nombreIngrediente) {
          const info = await this.inventarioGateway.obtenerIngredientePorId(ing.ingredienteId);
          unidadBase = info?.unidadBase ?? this.inferirUnidadBase(ing.unidad);
          nombreIngrediente = info?.nombre ?? `Ingrediente #${ing.ingredienteId}`;
        }

        const cantidadRecetaTotal = ing.cantidad * factorEscala;
        const cantidadEnBase = this.convertirAUnidadBase(
          cantidadRecetaTotal,
          ing.unidad,
          unidadBase,
        );

        return {
          ingredienteId: ing.ingredienteId,
          nombreIngrediente,
          cantidadRecetaTotal: Number(cantidadRecetaTotal.toFixed(3)),
          unidadReceta: ing.unidad,
          cantidad: Number(cantidadEnBase.toFixed(3)),
          unidad: unidadBase,
        };
      }),
    );

    return {
      recetaId: receta.id,
      platilloId: receta.platilloId,
      nombrePlatillo: receta.nombrePlatillo ?? (await this.nombreDePlatillo(receta.platilloId)),
      version: receta.version,
      rendimientoPorcionesBase: receta.rendimientoPorciones,
      porcionesSolicitadas,
      insumos,
    };
  }

  private convertirAUnidadBase(
    cantidad: number,
    unidadReceta: string,
    unidadBase: UnidadBase,
  ): number {
    if (unidadReceta === unidadBase) return cantidad;
    if (unidadReceta === 'g' && unidadBase === 'kg') return cantidad / 1000;
    if (unidadReceta === 'ml' && unidadBase === 'l') return cantidad / 1000;

    throw new BadRequestException(
      `Unidad incompatible: la receta usa '${unidadReceta}', pero en IV-01 el ingrediente tiene unidad base '${unidadBase}'.`,
    );
  }

  private inferirUnidadBase(unidad: string): UnidadBase {
    if (unidad === 'g' || unidad === 'kg') return 'kg';
    if (unidad === 'ml' || unidad === 'l') return 'l';
    return 'pza';
  }
}