import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configurarApp } from './app.config.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configurarApp(app);
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 3002);
  // Local por defecto hasta que el equipo conecte la seguridad de PM-07.
  const host = process.env.HOST ?? '127.0.0.1';
  await app.listen(port, host);
  console.log(`PM-02 · API de menús: http://${host}:${port}/api/menus`);
}

void bootstrap();
