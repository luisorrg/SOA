import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function iniciar(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: (process.env.CORS_ORIGIN ?? '*').split(',').map((origen) => origen.trim()),
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
    exposedHeaders: ['Idempotency-Replayed'],
  });

  app.enableShutdownHooks();

  const puerto = Number(process.env.PORT ?? 3002);
  await app.listen(puerto);
  console.log(`modulo-IV-03 escuchando en http://localhost:${puerto}`);
}

void iniciar();
