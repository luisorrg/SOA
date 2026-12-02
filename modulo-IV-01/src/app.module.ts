import { Module } from '@nestjs/common';
import { InventarioModule } from './inventario/inventario.module.js';

@Module({ imports: [InventarioModule] })
export class AppModule {}
