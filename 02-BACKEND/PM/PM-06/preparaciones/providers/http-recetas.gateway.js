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
Object.defineProperty(exports, "__esModule", { value: true });
exports.HttpRecetasGateway = void 0;
const common_1 = require("@nestjs/common");
let HttpRecetasGateway = class HttpRecetasGateway {
    constructor(baseUrl) {
        this.baseUrl = baseUrl;
    }
    async calcular(platilloId, porciones) {
        const url = `${this.baseUrl}/recetas/platillo/${platilloId}/calcular?porciones=${porciones}`;
        let res;
        try {
            res = await fetch(url, { signal: AbortSignal.timeout(5000) });
        }
        catch {
            throw new common_1.ServiceUnavailableException('PM-05 (Recetas) no responde');
        }
        if (res.status === 404) {
            throw new common_1.NotFoundException(`El platillo ${platilloId} no tiene receta registrada en PM-05`);
        }
        if (!res.ok)
            throw new common_1.BadGatewayException(`PM-05 respondió ${res.status}`);
        return (await res.json());
    }
};
exports.HttpRecetasGateway = HttpRecetasGateway;
exports.HttpRecetasGateway = HttpRecetasGateway = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [String])
], HttpRecetasGateway);
//# sourceMappingURL=http-recetas.gateway.js.map