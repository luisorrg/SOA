import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configurarApp } from './configurar-app.js';

async function bootstrap() {
  const app = configurarApp(await NestFactory.create(AppModule));
  app.enableCors();
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
