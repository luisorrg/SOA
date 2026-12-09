import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configurarApp } from './configurar-app.js';

async function bootstrap() {
  const app = configurarApp(await NestFactory.create(AppModule));
  const origenes = (process.env.CORS_ORIGIN ?? 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((origen) => origen.trim())
    .filter(Boolean);
  app.enableCors({
    origin: origenes,
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-usuario-id', 'x-usuario-rol'],
  });
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 3005);
  await app.listen(port);
  console.log(`PM-04 · Estados de pedidos en http://localhost:${port}/pedidos`);
}
await bootstrap();
