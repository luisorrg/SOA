import { portalStyles } from './portal.styles';

/**
 * Plantilla pública de acceso a la documentación,
 * disponibilidad y módulos de la API.
 */
export const portalHtml = `
  <!DOCTYPE html>
  <html lang="es">
    <head>
      <meta charset="utf-8">
      <meta
        name="viewport"
        content="width=device-width, initial-scale=1"
      >

      <title>Cocina económica · API de servicios</title>

      <style>
        ${portalStyles}
      </style>
    </head>

    <body>
      <header>
        <div>Cocina económica / Servicios</div>
      </header>

      <main>
        <h1>API de cocina económica</h1>

        <p>
          Integra la operación de caja, los documentos internos
          y la consulta de compras mediante la API REST.
        </p>

        <div class="links">
          <a class="btn" href="/docs">
            Ver documentación
          </a>

          <a href="/openapi.json">
            Contrato OpenAPI
          </a>

          <a href="/health">
            Estado del servicio
          </a>
        </div>

        <section>
          <h2>Ventas y pagos</h2>

          <p>
            Genera ventas desde pedidos y consulta sus abonos
            y saldos.
          </p>
        </section>

        <section>
          <h2>Facturación interna</h2>

          <p>
            Emite y consulta facturas y comprobantes internos
            sin validez fiscal.
          </p>
        </section>

        <section>
          <h2>Reporte de compras</h2>

          <p>
            Consulta partidas y concilia importes registrados
            y recibidos por periodo y proveedor.
          </p>
        </section>
      </main>
    </body>
  </html>
`;