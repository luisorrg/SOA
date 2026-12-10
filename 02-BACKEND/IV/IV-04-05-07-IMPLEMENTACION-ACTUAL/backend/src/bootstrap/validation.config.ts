import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ApiErrors } from '../shared/http';

export function configureValidation(app: NestExpressApplication): void {
  // Valida las entradas y rechaza propiedades no admitidas por los DTO.
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      // Usa el mensaje en español del DTO cuando existe; si no, indica el campo.
      exceptionFactory: (errors) =>
        new BadRequestException(
          errors.map((e) => {
            const propio = Object.values(e.constraints ?? {}).find(
              (mensaje) => !mensaje.startsWith(e.property + ' ') && !mensaje.startsWith('property '),
            );

            return propio ?? 'Campo inválido: ' + e.property;
          }),
        ),
    }),
  );

  app.useGlobalFilters(new ApiErrors());
}