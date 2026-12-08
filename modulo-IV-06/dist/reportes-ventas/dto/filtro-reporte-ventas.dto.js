var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { IsDateString, IsIn, IsOptional, Matches } from 'class-validator';
export const ESTADOS_REPORTE = [
    'PENDIENTE',
    'PARCIAL',
    'PAGADA',
    'CANCELADA',
    'REEMBOLSADA',
    'TODAS',
];
export const METODOS_PAGO = [
    'EFECTIVO',
    'TARJETA',
    'TRANSFERENCIA',
    'OTRO',
];
export class FiltroReporteVentasDto {
    fechaInicio;
    fechaFin;
    metodo;
    estado = 'PAGADA';
}
__decorate([
    IsDateString({ strict: true, strictSeparator: true }),
    Matches(/^\d{4}-\d{2}-\d{2}$/),
    __metadata("design:type", String)
], FiltroReporteVentasDto.prototype, "fechaInicio", void 0);
__decorate([
    IsDateString({ strict: true, strictSeparator: true }),
    Matches(/^\d{4}-\d{2}-\d{2}$/),
    __metadata("design:type", String)
], FiltroReporteVentasDto.prototype, "fechaFin", void 0);
__decorate([
    IsOptional(),
    IsIn(METODOS_PAGO),
    __metadata("design:type", String)
], FiltroReporteVentasDto.prototype, "metodo", void 0);
__decorate([
    IsOptional(),
    IsIn(ESTADOS_REPORTE),
    __metadata("design:type", String)
], FiltroReporteVentasDto.prototype, "estado", void 0);
//# sourceMappingURL=filtro-reporte-ventas.dto.js.map