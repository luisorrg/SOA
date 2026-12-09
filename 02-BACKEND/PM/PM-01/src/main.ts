import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

// Lista de orígenes permitidos separada por comas. Se aceptan localhost y
// 127.0.0.1 por defecto porque el navegador los trata como orígenes distintos.
function origenesPermitidos(): string[] {
  return (process.env.CORS_ORIGIN ?? 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((origen) => origen.trim())
    .filter(Boolean);
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: origenesPermitidos(),
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 3011);
  await app.listen(port);

  console.log(`PM-01 Catálogo de platillos activo en http://localhost:${port}/api/platillos`);
}

void bootstrap();
