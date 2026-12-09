import { Module } from '@nestjs/common';
import { ProveedoresRepositorio } from './proveedores.repositorio.js';
import { ProveedoresRouter } from './proveedores.router.js';
import { ProveedoresService } from './proveedores.service.js';

@Module({
  controllers: [ProveedoresRouter],
  providers: [ProveedoresService, ProveedoresRepositorio],
})
export class ProveedoresModule {}
