import { RequestMethod } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { Config } from '../shared/config';
import { errorBody, trace } from '../shared/http';

export function configureHttp(app: NestExpressApplication, config: Config): void {
  app.disable('x-powered-by');
  app.use(trace);

  // Configura las medidas de seguridad y los orígenes autorizados.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'upgrade-insecure-requests': config.local ? null : [],
          'script-src': ["'self'"],
          'img-src': ["'self'", 'data:'],
        },
      },
      strictTransportSecurity: config.local ? false : undefined,
    }),
  );

  app.enableCors({
    origin: config.origins,
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'Retry-After', 'Content-Disposition'],
  });

  // Limita las solicitudes a la API y el tamaño de los cuerpos JSON.
  app.use(
    '/api',
    rateLimit({
      windowMs: 60000,
      limit: 240,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (_req, res) =>
        res.status(429).json(errorBody(res, 429, 'Demasiadas solicitudes. Reintente más tarde')),
    }),
  );

  app.use(express.json({ limit: '32kb' }));

  // Mantiene el portal y la comprobación de disponibilidad fuera del prefijo.
  app.setGlobalPrefix('api', {
    exclude: [
      { path: '/', method: RequestMethod.GET },
      { path: 'health', method: RequestMethod.GET },
    ],
  });
}