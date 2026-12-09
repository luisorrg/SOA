import { Module } from '@nestjs/common';
import { ComprasModule } from './compras/compras.module.js';
import { DatabaseModule } from './database/database.module.js';
import { ProveedoresModule } from './proveedores/proveedores.module.js';

@Module({
  imports: [DatabaseModule, ProveedoresModule, ComprasModule],
})
export class AppModule {}
