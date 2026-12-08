# Evidencia de verificación de PM-02

- Node.js v24.22.3.
- Instalación de dependencias con el archivo package-lock.json: correcta.
- Compilación TypeScript: correcta.
- Arranque del AppModule real con el pool configurado: correcto; se comprobó la validación de una petición sin acceder al servidor de base de datos.
- Pruebas automáticas HTTP: 15 aprobadas, 0 fallidas. Se utilizó un servidor NestJS real y, para operaciones de lectura/escritura, un doble de mysql2.
- Pruebas con MySQL real: pendientes de ejecución, porque el entorno de esta entrega no dispone de un servidor MySQL. Usar npm run test:integration según el README.
- Integración de autenticación/roles PM-07: pendiente del contrato del equipo.

| Caso de prueba | Resultado |
|---|---|
| Arranque del módulo real y validación de ruta | Aprobado |
| Creación de borrador, orden y disponibilidad | Aprobado |
| Publicación, reintento y consulta por fecha | Aprobado |
| Disponibilidad dinámica y conservación de asociaciones | Aprobado |
| Asociación de menú inactiva | Aprobado |
| Edición de borrador | Aprobado |
| Edición de publicado rechazada | Aprobado |
| Duplicidad de fecha en creación y edición | Aprobado |
| Platillos inexistentes o desactivados y rollback | Aprobado |
| Publicación de un borrador vacío rechazada | Aprobado |
| Revalidación del catálogo al publicar | Aprobado |
| Rollback al fallar un detalle del menú | Aprobado |
| Fechas, tipos, duplicados, campos obligatorios y desconocidos | Aprobado |
| Parámetros inválidos y búsquedas sin resultados | Aprobado |
| Listado y filtro por estado | Aprobado |

La simulación comprueba el comportamiento del servicio, pero no acredita aún la ejecución real de las consultas ni las restricciones y bloqueos en MySQL. Se incluye una suite para comprobarlo usando las migraciones unificadas 020, 050 y 060.

Reproducción: desde modulo-PM-02, ejecutar npm ci y npm test.
