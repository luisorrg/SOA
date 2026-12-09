import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PreparacionesModule } from './preparaciones/preparaciones.module';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), PreparacionesModule],
})
export class AppModule {}
