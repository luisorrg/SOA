// Presenta los accesos a la documentación de la API.
export function Footer() {
  return (
    <footer className="site-footer wrap no-print">
      <div>
        <a href="/docs">Documentación</a>
        <span aria-hidden="true">/</span>
        <a href="/openapi.json">OpenAPI</a>
      </div>
    </footer>
  );
}