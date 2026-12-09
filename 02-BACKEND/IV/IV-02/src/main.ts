import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    // Idempotency-Key lo manda el frontend en cada escritura; Idempotency-Replayed
    // debe ser legible desde el navegador para saber si la respuesta fue un reintento.
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
    exposedHeaders: ['Idempotency-Replayed'],
    credentials: true,
  });

  const puerto = Number(process.env.PORT ?? 3000);
  await app.listen(puerto);
  console.log(`IV-02 · Movimientos de inventario en http://localhost:${puerto}`);
}

void bootstrap();
