"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MockInventarioGateway = exports.MockRecetasGateway = void 0;
const common_1 = require("@nestjs/common");
const insumos_insuficientes_exception_1 = require("../errors/insumos-insuficientes.exception");
const RECETAS = {
    10: {
        nombre: 'Tacos al pastor',
        rendimiento: 40,
        insumos: [
            { id: 4, nombre: 'Carne de cerdo', cantidad: 1.5, unidad: 'kg' },
            { id: 7, nombre: 'Jitomate', cantidad: 2.0, unidad: 'kg' },
            { id: 8, nombre: 'Cebolla', cantidad: 0.5, unidad: 'kg' },
            { id: 9, nombre: 'Chile guajillo', cantidad: 0.3, unidad: 'kg' },
        ],
    },
    11: {
        nombre: 'Hamburguesa sencilla',
        rendimiento: 30,
        insumos: [
            { id: 5, nombre: 'Carne molida de res', cantidad: 0.25, unidad: 'kg' },
            { id: 1, nombre: 'Tortilla', cantidad: 1, unidad: 'pza' },
            { id: 3, nombre: 'Papa', cantidad: 0.1, unidad: 'kg' },
            { id: 11, nombre: 'Sal', cantidad: 0.02, unidad: 'kg' },
        ],
    },
};
const BEBIDAS = [13, 21];
let MockRecetasGateway = class MockRecetasGateway {
    async calcular(platilloId, porciones) {
        if (BEBIDAS.includes(platilloId)) {
            throw new common_1.BadRequestException('RN-15: las bebidas de reventa no tienen receta (simulador PM-05)');
        }
        const r = RECETAS[platilloId];
        if (!r)
            throw new common_1.NotFoundException(`El platillo ${platilloId} no tiene receta (simulador PM-05)`);
        const factor = porciones / r.rendimiento;
        return {
            platilloId,
            nombrePlatillo: r.nombre,
            rendimientoBase: r.rendimiento,
            porcionesSolicitadas: porciones,
            factorEscala: factor,
            insumosRequeridos: r.insumos.map((i) => ({
                ingredienteId: i.id,
                nombreIngrediente: i.nombre,
                cantidadRequeridaBase: Number((i.cantidad * factor).toFixed(4)),
                unidadBase: i.unidad,
            })),
        };
    }
};
exports.MockRecetasGateway = MockRecetasGateway;
exports.MockRecetasGateway = MockRecetasGateway = __decorate([
    (0, common_1.Injectable)()
], MockRecetasGateway);
let MockInventarioGateway = class MockInventarioGateway {
    constructor() {
        this.nombres = new Map([
            [1, 'Tortilla'], [3, 'Papa'], [4, 'Carne de cerdo'], [5, 'Carne molida de res'],
            [7, 'Jitomate'], [8, 'Cebolla'], [9, 'Chile guajillo'], [11, 'Sal'],
        ]);
        this.stock = new Map([
            [1, 50], [3, 5], [4, 2], [5, 1], [7, 5], [8, 2], [9, 1], [11, 1],
        ]);
        this.aplicadas = new Set();
    }
    async descontar(s) {
        const origen = `${s.origenTipo}:${s.origenId}`;
        if (this.aplicadas.has(origen))
            return;
        const faltantes = [];
        for (const it of s.items) {
            const disponible = this.stock.get(it.ingredienteId) ?? 0;
            if (disponible < it.cantidad) {
                faltantes.push({
                    ingredienteId: it.ingredienteId,
                    ingrediente: this.nombres.get(it.ingredienteId),
                    unidad: it.unidad,
                    requerido: it.cantidad,
                    disponible,
                    faltante: Number((it.cantidad - disponible).toFixed(3)),
                    vencidoNoUtilizable: 0,
                });
            }
        }
        if (faltantes.length)
            throw new insumos_insuficientes_exception_1.InsumosInsuficientesException(faltantes);
        for (const it of s.items) {
            const actual = this.stock.get(it.ingredienteId) ?? 0;
            this.stock.set(it.ingredienteId, Number((actual - it.cantidad).toFixed(3)));
        }
        this.aplicadas.add(origen);
    }
};
exports.MockInventarioGateway = MockInventarioGateway;
exports.MockInventarioGateway = MockInventarioGateway = __decorate([
    (0, common_1.Injectable)()
], MockInventarioGateway);
//# sourceMappingURL=mock-external.providers.js.map