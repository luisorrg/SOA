import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Request, Response, NextFunction } from 'express';

// Códigos de error estandarizados para las respuestas de la API.
const codes: Record<number, string> = {
  400: 'ENTRADA_INVALIDA',
  401: 'NO_AUTENTICADO',
  403: 'SIN_PERMISO',
  404: 'NO_ENCONTRADO',
  409: 'CONFLICTO',
  413: 'CUERPO_DEMASIADO_GRANDE',
  415: 'CONTENIDO_INVALIDO',
  422: 'OPERACION_INVALIDA',
  429: 'LIMITE_SOLICITUDES',
  500: 'ERROR_INTERNO',
  503: 'SERVICIO_NO_DISPONIBLE',
};

// Identifica cada solicitud y registra su resultado y tiempo de respuesta.
export function trace(req: Request, res: Response, next: NextFunction) {
  const provided = req.get('X-Request-Id');
  const id = provided && /^[\w.-]{1,64}$/.test(provided) ? provided : randomUUID();

  res.setHeader('X-Request-Id', id);
  const start = Date.now();

  res.once('finish', () =>
    console.log(
      JSON.stringify({
        fecha: new Date().toISOString(),
        solicitud: id,
        metodo: req.method,
        ruta: req.route?.path ?? 'http',
        estado: res.statusCode,
        ms: Date.now() - start,
      }),
    ),
  );

  next();
}

export function errorBody(res: Response, status: number, message: string | string[]) {
  return {
    codigo: codes[status] ?? 'ERROR_HTTP',
    mensaje: message,
    solicitudId: res.getHeader('X-Request-Id'),
  };
}

// Centraliza el tratamiento de excepciones y evita exponer detalles internos.
@Catch()
export class ApiErrors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let status = 500;
    let message: string | string[] = 'Error interno del servicio';

    if (error instanceof HttpException) {
      status = error.getStatus();
      const detail = error.getResponse();

      message = typeof detail === 'string'
        ? detail
        : ((detail as { message?: string | string[] }).message ?? error.message);
    } else {
      const e = error as { code?: string; type?: string; status?: number };

      // Traduce los errores de infraestructura a respuestas HTTP controladas.
      if (
        [
          'ECONNREFUSED',
          'ETIMEDOUT',
          'ENOTFOUND',
          'PROTOCOL_CONNECTION_LOST',
          'ER_LOCK_DEADLOCK',
          'ER_LOCK_WAIT_TIMEOUT',
          'ER_CON_COUNT_ERROR',
        ].includes(e?.code ?? '')
      ) {
        status = 503;
        message = 'Base de datos ocupada o no disponible. Reintente la misma operación';
      } else if (e?.code === 'ER_BAD_FIELD_ERROR') {
        status = 503;
        message = 'Faltan columnas fiscales en la base de datos. Ejecute la migración 100_bd03_clientes_datos_fiscales.sql';
      } else if (e?.code === 'ER_DUP_ENTRY') {
        status = 409;
        message = 'Conflicto con un registro existente';
      } else if (e?.type === 'entity.too.large') {
        status = 413;
        message = 'El cuerpo supera el tamaño permitido';
      } else if (e?.type === 'entity.parse.failed') {
        status = 400;
        message = 'JSON inválido';
      }
    }

    if (status >= 500) {
      console.error(
        JSON.stringify({
          solicitud: res.getHeader('X-Request-Id'),
          estado: status,
          error: (error as { code?: string })?.code ?? 'servicio',
        }),
      );
    }

    if (status === 401) {
      res.setHeader('WWW-Authenticate', 'Bearer');
    }

    if (status === 503) {
      res.setHeader('Retry-After', '3');
    }

    res.status(status).json(errorBody(res, status, message));
  }
}
