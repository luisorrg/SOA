import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

// Descripciones comunes de las respuestas de error documentadas.
const errors: Record<string, string> = {
  '400': 'Datos de entrada inválidos',
  '401': 'Token ausente, inválido o vencido',
  '403': 'Permiso insuficiente o cuenta inactiva',
  '404': 'Recurso inexistente',
  '409': 'Conflicto de estado o solicitud repetida con cambios',
  '413': 'Cuerpo demasiado grande',
  '429': 'Límite de solicitudes alcanzado',
  '500': 'Error interno',
  '503': 'Dependencia temporalmente no disponible',
};

export function configureSwagger(app: NestExpressApplication): void {
  const spec = new DocumentBuilder()
    .setTitle('Cocina económica')
    .setVersion('1.0.0')
    .setDescription(
      'Servicios IV-04, IV-05 e IV-07. URL base /api. Autorice con un token Bearer. ' +
      'Los importes son cadenas decimales. Para reintentar pagos y comprobantes, ' +
      'conserve la clave Idempotency-Key y el mismo cuerpo. ' +
      'Los documentos emitidos son internos sin validez fiscal.',
    )
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, spec);

  // Estandariza los esquemas de seguridad y las respuestas de error.
  for (const [path, item] of Object.entries(document.paths)) {
    for (const operation of [item.get, item.post]) {
      if (!operation) continue;

      if (path.startsWith('/api/')) {
        operation.security = [{ bearer: [] }];
      }

      for (const [code, description] of Object.entries(errors)) {
        const original = operation.responses[code];

        if (original && '$ref' in original) continue;

        operation.responses[code] = {
          description: original?.description || description,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['codigo', 'mensaje', 'solicitudId'],
                properties: {
                  codigo: { type: 'string' },
                  mensaje: {
                    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
                  },
                  solicitudId: { type: 'string' },
                },
              },
            },
          },
        };
      }
    }
  }

  SwaggerModule.setup('docs', app, document, {
    jsonDocumentUrl: '/openapi.json',
    raw: ['json'],
    customSiteTitle: 'Cocina económica · Documentación',
    swaggerOptions: {
      persistAuthorization: false,
      validatorUrl: null,
    },
  });
}