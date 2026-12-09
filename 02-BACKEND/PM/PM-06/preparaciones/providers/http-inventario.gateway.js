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
exports.HttpInventarioGateway = void 0;
const common_1 = require("@nestjs/common");
const insumos_insuficientes_exception_1 = require("../errors/insumos-insuficientes.exception");
let HttpInventarioGateway = class HttpInventarioGateway {
    constructor(baseUrl) {
        this.baseUrl = baseUrl;
    }
    async descontar(s) {
        let res;
        try {
            res = await fetch(`${this.baseUrl}/consumos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Idempotency-Key': s.idempotencyKey },
                body: JSON.stringify({
                    usuarioId: s.usuarioId,
                    origenTipo: s.origenTipo,
                    origenId: s.origenId,
                    insumos: s.items,
                }),
                signal: AbortSignal.timeout(5000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('IV-02 (Inventario) no responde');
        }
        if (res.ok)
            return;
        const body = await res.json().catch(() => ({}));
        if (res.status === 409 && body?.codigo === 'STOCK_INSUFICIENTE') {
            throw new insumos_insuficientes_exception_1.InsumosInsuficientesException(body.faltantes ?? [], body.message);
        }
        if (res.status === 409 && body?.codigo === 'CONSUMO_DUPLICADO')
            return;
        const detalle = Array.isArray(body?.message) ? body.message.join('; ') : body?.message ?? `HTTP ${res.status}`;
        throw new common_1.BadGatewayException(`IV-02 rechazó la solicitud (${res.status}${body?.codigo ? ' ' + body.codigo : ''}): ${detalle}`);
    }
};
exports.HttpInventarioGateway = HttpInventarioGateway;
exports.HttpInventarioGateway = HttpInventarioGateway = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [String])
], HttpInventarioGateway);
//# sourceMappingURL=http-inventario.gateway.js.map