"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PreparacionesService = void 0;
const common_1 = require("@nestjs/common");
const insumos_insuficientes_exception_1 = require("./errors/insumos-insuficientes.exception");
const external_services_interface_1 = require("./interfaces/external-services.interface");
const aTresDecimales = (n) => Math.ceil(n * 1000 - 1e-9) / 1000;
let PreparacionesService = class PreparacionesService {
    constructor(recetas, inventario, repo) {
        this.recetas = recetas;
        this.inventario = inventario;
        this.repo = repo;
        this.enCurso = new Set();
    }
    async registrar(dto) {
        const referencia = dto.referencia.trim();
        const existente = await this.repo.buscarPorReferencia(referencia);
        if (existente) {
            if (existente.estado === 'PENDIENTE' && existente.momento === 'INMEDIATO') {
                return { preparacion: await this.descontarYMarcar(existente, dto.usuarioId), yaRegistrada: true };
            }
            return { preparacion: existente, yaRegistrada: true };
        }
        if (this.enCurso.has(referencia)) {
            throw new common_1.ConflictException(`La referencia ${referencia} ya se está procesando`);
        }
        this.enCurso.add(referencia);
        try {
            const calculo = await this.recetas.calcular(dto.platilloId, dto.porciones);
            if (!calculo.insumosRequeridos?.length) {
                throw new common_1.BadRequestException('La receta no tiene insumos que descontar');
            }
            const insumos = calculo.insumosRequeridos.map((i) => ({
                ingredienteId: i.ingredienteId,
                nombreIngrediente: i.nombreIngrediente,
                cantidad: aTresDecimales(i.cantidadRequeridaBase),
                unidad: i.unidadBase,
            }));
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
            if (momento === 'AL_ENTREGAR')
                return { preparacion: guardada, yaRegistrada: false };
            try {
                return { preparacion: await this.descontarYMarcar(guardada, dto.usuarioId), yaRegistrada: false };
            }
            catch (e) {
                if (e instanceof insumos_insuficientes_exception_1.InsumosInsuficientesException)
                    await this.repo.eliminar(guardada.id);
                throw e;
            }
        }
        finally {
            this.enCurso.delete(referencia);
        }
    }
    async descontar(id, usuarioId) {
        const p = await this.obtener(id);
        if (p.estado === 'DESCONTADA')
            return p;
        return this.descontarYMarcar(p, usuarioId);
    }
    listar() {
        return this.repo.listar();
    }
    async obtener(id) {
        const p = await this.repo.buscarPorId(id);
        if (!p)
            throw new common_1.NotFoundException(`Preparación ${id} no existe`);
        return p;
    }
    async descontarYMarcar(p, usuarioId) {
        await this.inventario.descontar({
            idempotencyKey: `prep-${p.id}`,
            usuarioId,
            origenTipo: p.origenTipo,
            origenId: p.id,
            items: p.insumos.map((i) => ({ ingredienteId: i.ingredienteId, cantidad: i.cantidad, unidad: i.unidad })),
        });
        return this.repo.marcarDescontada(p.id);
    }
};
exports.PreparacionesService = PreparacionesService;
exports.PreparacionesService = PreparacionesService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(external_services_interface_1.RECETAS_GATEWAY)),
    __param(1, (0, common_1.Inject)(external_services_interface_1.INVENTARIO_GATEWAY)),
    __param(2, (0, common_1.Inject)(external_services_interface_1.PREPARACIONES_REPOSITORY)),
    __metadata("design:paramtypes", [Object, Object, Object])
], PreparacionesService);
//# sourceMappingURL=preparaciones.service.js.map