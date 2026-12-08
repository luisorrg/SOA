"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PreparacionesModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const mysql_provider_1 = require("../database/mysql.provider");
const external_services_interface_1 = require("./interfaces/external-services.interface");
const http_inventario_gateway_1 = require("./providers/http-inventario.gateway");
const http_recetas_gateway_1 = require("./providers/http-recetas.gateway");
const memory_preparaciones_repository_1 = require("./providers/memory-preparaciones.repository");
const mock_external_providers_1 = require("./providers/mock-external.providers");
const mysql_preparaciones_repository_1 = require("./providers/mysql-preparaciones.repository");
const preparaciones_controller_1 = require("./preparaciones.controller");
const preparaciones_service_1 = require("./preparaciones.service");
let PreparacionesModule = class PreparacionesModule {
};
exports.PreparacionesModule = PreparacionesModule;
exports.PreparacionesModule = PreparacionesModule = __decorate([
    (0, common_1.Module)({
        controllers: [preparaciones_controller_1.PreparacionesController],
        providers: [
            preparaciones_service_1.PreparacionesService,
            {
                provide: external_services_interface_1.RECETAS_GATEWAY,
                inject: [config_1.ConfigService],
                useFactory: (cfg) => cfg.get('USE_REAL_PM05') === 'true'
                    ? new http_recetas_gateway_1.HttpRecetasGateway(cfg.get('PM05_BASE_URL', 'http://localhost:3005/api'))
                    : new mock_external_providers_1.MockRecetasGateway(),
            },
            {
                provide: external_services_interface_1.INVENTARIO_GATEWAY,
                inject: [config_1.ConfigService],
                useFactory: (cfg) => cfg.get('USE_REAL_IV02') === 'true'
                    ? new http_inventario_gateway_1.HttpInventarioGateway(cfg.get('IV02_BASE_URL', 'http://localhost:3000/api'))
                    : new mock_external_providers_1.MockInventarioGateway(),
            },
            {
                provide: external_services_interface_1.PREPARACIONES_REPOSITORY,
                inject: [config_1.ConfigService],
                useFactory: async (cfg) => {
                    if (cfg.get('USE_REAL_DB') !== 'true')
                        return new memory_preparaciones_repository_1.MemoryPreparacionesRepository();
                    const repo = new mysql_preparaciones_repository_1.MysqlPreparacionesRepository((0, mysql_provider_1.crearPool)(cfg));
                    await repo.init();
                    return repo;
                },
            },
        ],
    })
], PreparacionesModule);
//# sourceMappingURL=preparaciones.module.js.map