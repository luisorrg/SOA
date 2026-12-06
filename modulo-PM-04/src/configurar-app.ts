import { ValidationPipe, type INestApplication } from '@nestjs/common';

/** Configuración compartida por la app real y las pruebas e2e. */
export function configurarApp<T extends INestApplication>(app: T): T {
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  return app;
}
