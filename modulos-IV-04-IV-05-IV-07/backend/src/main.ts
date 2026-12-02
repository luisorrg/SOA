import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { CONFIG, Config } from './shared/config';
import { configureHttp } from './bootstrap/http.config';
import { configureValidation } from './bootstrap/validation.config';
import { configureSwagger } from './bootstrap/swagger.config';

// Inicializa la aplicación y registra sus configuraciones globales.
export async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    logger: ['warn', 'error'],
  });

  const config = app.get<Config>(CONFIG);

  configureHttp(app, config);
  configureValidation(app);
  configureSwagger(app);

  return app;
}

// Inicia el servidor y habilita el cierre controlado de sus recursos.
async function main(): Promise<void> {
  const app = await createApp();
  const config = app.get<Config>(CONFIG);

  app.enableShutdownHooks();
  await app.listen(config.port, config.host);

  console.log(
    JSON.stringify({ servicio: 'cocina-economica', puerto: config.port, estado: 'escuchando' }),
  );
}

if (require.main === module) {
  main().catch(() => {
    console.error('No se pudo iniciar la API. Revise la configuración y el puerto.');
    process.exitCode = 1;
  });
}