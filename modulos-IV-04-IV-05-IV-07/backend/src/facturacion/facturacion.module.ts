import { Module } from '@nestjs/common';
import { DocumentosRepository } from './documentos.repository';
import { FacturacionController } from './facturacion.controller';
import { FacturacionService } from './facturacion.service';

// Registra los componentes del módulo de facturación interna.
@Module({
  controllers: [FacturacionController],
  providers: [FacturacionService, DocumentosRepository],
})
export class FacturacionModule {}