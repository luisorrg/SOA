export declare const ESTADOS_REPORTE: readonly ["PENDIENTE", "PARCIAL", "PAGADA", "CANCELADA", "REEMBOLSADA", "TODAS"];
export declare const METODOS_PAGO: readonly ["EFECTIVO", "TARJETA", "TRANSFERENCIA", "OTRO"];
export type EstadoReporte = (typeof ESTADOS_REPORTE)[number];
export type MetodoPago = (typeof METODOS_PAGO)[number];
export declare class FiltroReporteVentasDto {
    fechaInicio: string;
    fechaFin: string;
    metodo?: MetodoPago;
    estado: EstadoReporte;
}
