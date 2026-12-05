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
exports.PreparacionesController = void 0;
const common_1 = require("@nestjs/common");
const create_preparacion_dto_1 = require("./dto/create-preparacion.dto");
const descontar_preparacion_dto_1 = require("./dto/descontar-preparacion.dto");
const preparaciones_service_1 = require("./preparaciones.service");
let PreparacionesController = class PreparacionesController {
    constructor(service) {
        this.service = service;
    }
    async registrar(dto, res) {
        const { preparacion, yaRegistrada } = await this.service.registrar(dto);
        res.status(yaRegistrada ? 200 : 201);
        return { ...preparacion, yaRegistrada };
    }
    listar() {
        return this.service.listar();
    }
    obtener(id) {
        return this.service.obtener(id);
    }
    descontar(id, dto) {
        return this.service.descontar(id, dto.usuarioId);
    }
};
exports.PreparacionesController = PreparacionesController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_preparacion_dto_1.CreatePreparacionDto, Object]),
    __metadata("design:returntype", Promise)
], PreparacionesController.prototype, "registrar", null);
__decorate([
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PreparacionesController.prototype, "listar", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], PreparacionesController.prototype, "obtener", null);
__decorate([
    (0, common_1.Post)(':id/descontar'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, descontar_preparacion_dto_1.DescontarPreparacionDto]),
    __metadata("design:returntype", void 0)
], PreparacionesController.prototype, "descontar", null);
exports.PreparacionesController = PreparacionesController = __decorate([
    (0, common_1.Controller)('preparaciones'),
    __metadata("design:paramtypes", [preparaciones_service_1.PreparacionesService])
], PreparacionesController);
//# sourceMappingURL=preparaciones.controller.js.map