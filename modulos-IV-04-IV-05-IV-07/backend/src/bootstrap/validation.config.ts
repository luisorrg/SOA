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
      exceptionFactory: (errors) =>
        new BadRequestException(errors.map((e) => 'Campo inválido: ' + e.property)),
    }),
  );

  app.useGlobalFilters(new ApiErrors());
}