"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InsumosInsuficientesException = void 0;
const common_1 = require("@nestjs/common");
class InsumosInsuficientesException extends common_1.HttpException {
    constructor(faltantes, message = 'Stock insuficiente: no se descontó nada. Los lotes vencidos no cuentan como disponibles.') {
        super({
            statusCode: common_1.HttpStatus.CONFLICT,
            codigo: 'STOCK_INSUFICIENTE',
            error: 'Inventario insuficiente',
            message,
            faltantes,
        }, common_1.HttpStatus.CONFLICT);
    }
}
exports.InsumosInsuficientesException = InsumosInsuficientesException;
//# sourceMappingURL=insumos-insuficientes.exception.js.map