"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MemoryPreparacionesRepository = void 0;
const common_1 = require("@nestjs/common");
let MemoryPreparacionesRepository = class MemoryPreparacionesRepository {
    constructor() {
        this.items = [];
        this.seq = 1;
    }
    async buscarPorReferencia(referencia) {
        return this.items.find((p) => p.referencia === referencia) ?? null;
    }
    async buscarPorId(id) {
        return this.items.find((p) => p.id === id) ?? null;
    }
    async listar() {
        return [...this.items].reverse();
    }
    async guardar(data) {
        const p = { id: this.seq++, ...data };
        this.items.push(p);
        return p;
    }
    async marcarDescontada(id) {
        const p = await this.buscarPorId(id);
        if (!p)
            throw new common_1.NotFoundException(`Preparación ${id} no existe`);
        p.estado = 'DESCONTADA';
        p.descontadaEn = new Date().toISOString();
        return p;
    }
    async eliminar(id) {
        this.items = this.items.filter((p) => p.id !== id);
    }
};
exports.MemoryPreparacionesRepository = MemoryPreparacionesRepository;
exports.MemoryPreparacionesRepository = MemoryPreparacionesRepository = __decorate([
    (0, common_1.Injectable)()
], MemoryPreparacionesRepository);
//# sourceMappingURL=memory-preparaciones.repository.js.map