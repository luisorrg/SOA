import { Module } from '@nestjs/common';
import { MenusModule } from './menus/menus.module.js';

@Module({
  imports: [MenusModule],
})
export class AppModule {}
