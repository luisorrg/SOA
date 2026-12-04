import { Module } from '@nestjs/common';
import { RecetasModule } from './recetas/recetas.module';

@Module({
  imports: [RecetasModule],
})
export class AppModule {}