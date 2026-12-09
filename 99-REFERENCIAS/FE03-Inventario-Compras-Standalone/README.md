# FE-03 · Frontend de inventario y compras

Interfaz React + TypeScript + Vite para el alcance FE-03 de SOA. Incluye consulta de existencias, lotes/caducidades, kardex, proveedores, compras y recepción de compras.

## Integración con los servicios

Configura los servicios antes de iniciar:

- IV-01: `http://localhost:3000` (ingredientes, existencias y lotes)
- IV-02: `http://localhost:3001` (historial de movimientos; configura `PORT=3001` en su `.env`, porque IV-01 e IV-02 usan 3000 por defecto)
- IV-03: `http://localhost:3002` (proveedores, compras y recepción)

IV-01 e IV-02 no pueden escuchar simultáneamente en el mismo puerto: conserva IV-01 en 3000 y cambia IV-02 a 3001. Los tres servicios pueden estar en otros puertos. En el navegador abre la consola y configura `localStorage` si es necesario:

```js
localStorage.setItem('fe03-iv1', 'http://localhost:3000');
localStorage.setItem('fe03-iv2', 'http://localhost:3001');
localStorage.setItem('fe03-iv3', 'http://localhost:3002');
location.reload();
```

## Instalación

Requiere Node.js 20.19+ o 22.12+.

```bash
npm install
npm run dev
```

Para validar la compilación:

```bash
npm run build
```

## Alcance implementado

- IV-01: catálogo de ingredientes, existencias por ingrediente, alertas de mínimo y lotes con estado/caducidad.
- IV-02: historial de movimientos con sus tipos, lotes, cantidades y saldos.
- IV-03: alta de proveedores, registro de compras con partidas y recepción total/parcial. La recepción exige una línea por cada partida según el contrato del backend.

## Notas para integración

- La pantalla se entrega aislada en una carpeta independiente para no sobrescribir archivos de otros integrantes. El PM puede integrar `FE03-Inventario-Compras` como frontend independiente o trasladar sus componentes al frontend común.
- La interfaz envía `Idempotency-Key` al registrar proveedores, compras y recepciones.
- Para crear compras y recepciones, IV-03 requiere un `usuarioId` existente y activo. El valor inicial está configurado en `1` en `src/App.tsx`; cámbialo por el ID de usuario de pruebas válido en la base de datos.
- Los servicios deben permitir CORS desde el origen de Vite. El backend IV-03 del ZIP ya expone CORS; revisa también IV-01 e IV-02.
- La interfaz no sustituye las validaciones del backend. Las cantidades, compatibilidad de unidades, caducidades e idempotencia deben ser validadas por los módulos API.
