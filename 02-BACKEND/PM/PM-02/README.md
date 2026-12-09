# PM-02 · Menú del día

**Proyecto:** Sistema de cocina económica — Arquitectura Orientada a Servicios (SOA).

**Responsable:** Jesús Alexander · Backend de pedidos y menú.

Servicio REST para programar, publicar y consultar menús por fecha, indicando qué platillos del catálogo están disponibles. Cumple la asignación PM-02 de `Reparto_de_tareas_restaurante.xlsx`; no incluye interfaz gráfica, catálogo, pedidos, inventario ni facturación.

## 1. Tecnologías y dependencias

- Node.js 24 o superior (en la familia LTS es recomendable 24).
- NestJS + TypeScript; versiones fijadas en `package-lock.json` a partir del proyecto PM-01.
- MySQL 8.0.16 o superior, con el esquema unificado del equipo, y `mysql2/promise`.
- Pruebas HTTP con Node Test Runner (sin dependencias adicionales).

PM-02 es un proyecto ejecutable de manera independiente. Lee el catálogo de PM-01 en la base de datos compartida, sin copiar ni modificar platillos y sin requerir que el servidor HTTP de PM-01 esté levantado. Los cambios de disponibilidad que guarde PM-01 se reflejan en PM-02 en la siguiente consulta. PM-03 y FE-01 pueden consumir esta API mediante HTTP. Esta decisión sigue el esquema unificado del equipo; confirmar con DA-03 si exigen una integración HTTP específica entre PM-01 y PM-02.

## 2. Preparar la base de datos

Usar **BD.zip**, no las migraciones de BD-01.rar (son de la versión anterior). El SQL unificado contenido en BD.zip coincide con el de base-de-datos/ de PM-01.rar.

Si el equipo ya tiene una instancia integrada, no es necesario volver a crear sus tablas. Configurar la conexión que proporcione el equipo. Para pruebas locales, descomprimir BD.zip y seguir `BD/base-de-datos/README.md`:

1. Crear una base de datos vacía llamada `cocina_economica` con el juego de caracteres/cotejamiento indicado en ese README.
2. Ejecutar las nueve migraciones de `migraciones/` en orden numérico.
3. Ejecutar los cuatro archivos numerados de `datos_prueba/` en orden y después `verificacion.sql`.
4. Confirmar que existen `platillos`, `menu_fecha`, `menu_platillos` y la vista `vw_menu_fecha`.

No ejecutar migraciones antiguas y nuevas sobre la misma instancia. Este módulo no realiza migraciones automáticamente ni entrega SQL alternativo. Para los ejercicios del apartado 5 se requieren los datos de prueba de BD.zip.

## 3. Instalación y arranque

Abrir una terminal en `modulo-PM-02`. Verificar `node -v` (24+) y `npm -v`.

```bash
npm ci
```

Crear una configuración local:

- Windows PowerShell: `Copy-Item .env.example .env`
- macOS/Linux: `cp .env.example .env`

Completar `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` y `DB_SSL` con los datos de la instancia. No subir el archivo .env al repositorio. Para MySQL local, `DB_SSL=false`; si se requiere TLS, `DB_SSL=true` (verifica certificados).

```bash
npm start
```

La API estará en `http://127.0.0.1:3002/api/menus`. El puerto 3002 es una propuesta configurable (`PORT`). Si el equipo lo cambia, actualizar también la URL de los consumidores. La dirección de escucha se configura mediante `HOST`.

- `npm run build`: compilar TypeScript.
- `npm run start:prod`: ejecutar el código ya compilado.
- `npm run start:dev`: compilar y ejecutar con monitor de cambios en dist; para compilar continuamente los cambios del código fuente, ejecutar `npm run build:watch` en otra terminal.

La aplicación no exige autenticación todavía porque el contrato de PM-07 no está en los archivos proporcionados. Solo está preparada para pruebas locales; no publicarla en internet sin integrar el guard/roles acordados con PM-07. CORS limita el origen web por defecto a http://localhost:5173; no sustituye la autenticación. Configurar CORS_ORIGIN para el frontend del equipo.

## 4. Contrato de la API

Ruta base: `/api/menus`.

| Método | Ruta | Función | Éxito |
|---|---|---|---|
| POST | /api/menus | Programar un borrador | 201 |
| GET | /api/menus | Listar menús; filtro opcional `?estado=BORRADOR` o `?estado=PUBLICADO` | 200 |
| GET | /api/menus/:id | Obtener menú por ID (incluye borradores) | 200 |
| PUT | /api/menus/:id | Reemplazar fecha y platillos de un borrador | 200 |
| PATCH | /api/menus/:id/publicar | Publicar un borrador; no requiere cuerpo | 200 |
| GET | /api/menus/fecha/:fecha | Obtener el menú publicado de una fecha con disponibilidad actual | 200 |

En POST y PUT enviar JSON:

```json
{
  "fecha": "2026-12-04",
  "platillos_ids": [10, 11, 13]
}
```

- `fecha`: fecha civil válida YYYY-MM-DD. No se convierte a UTC ni se cambia el día según la zona horaria.
- `platillos_ids`: arreglo de enteros positivos de catálogo, sin duplicados. El orden del arreglo es el orden de presentación. Máximo 255 elementos por el tipo SQL TINYINT UNSIGNED de `orden`.
- Se admiten borradores vacíos, pero no se pueden publicar. No se restringen fechas pasadas, para permitir pruebas con el escenario histórico del equipo; una política adicional debe acordarse con Análisis.

Respuesta ilustrativa de GET por fecha:

```json
{
  "id": 100,
  "fecha": "2026-12-01",
  "estado": "PUBLICADO",
  "publicado_en": "2026-11-30 18:00:00.000",
  "creado_en": "2026-11-30 18:00:00.000",
  "actualizado_en": "2026-11-30 18:00:00.000",
  "platillos_ids": [10, 11],
  "platillos": [
    {
      "id": 10,
      "nombre": "Tacos al pastor",
      "tipo": "GUISO",
      "precio": 85,
      "orden": 1,
      "activo": true,
      "disponible": true
    },
    {
      "id": 11,
      "nombre": "Hamburguesa sencilla",
      "tipo": "INDIVIDUAL",
      "precio": 65,
      "orden": 2,
      "activo": true,
      "disponible": false
    }
  ]
}
```

Ejemplo reducido, no respuesta literal del menú 100 de los datos de prueba. Los campos DATETIME se devuelven como texto de MySQL (sin zona horaria); `publicado_en` es null para borradores. `precio` corresponde al precio vigente de PM-01, no al precio histórico aplicado por PM-03 en un pedido.

### Disponibilidad y consumidores

- GET por fecha devuelve 404 cuando no hay menú publicado; **nunca expone un borrador**.
- Solo devuelve asociaciones activas del menú y platillos activos del catálogo. Los platillos agotados aparecen con `disponible: false`.
- En las consultas de administración (lista y por ID), los platillos desactivados del catálogo que estaban asociados siguen visibles, con `activo: false` y `disponible: false`.
- `platillos_ids` coincide con los platillos de esa respuesta y se construye a partir de las relaciones, no se almacena como JSON duplicado.
- El orden se conserva. Si un platillo se oculta por desactivación, puede haber huecos en `orden`.
- PM-03 debe validar que el platillo solicitado esté en la respuesta publicada y tenga `disponible === true` antes de admitir un pedido, y revalidar las condiciones que le correspondan al registrar el pedido. PM-02 no reserva porciones ni calcula existencias: esas reglas son de PM-03, PM-06 e inventario.

### Errores

| HTTP | Causa |
|---|---|
| 400 | Fecha inválida, cuerpo incorrecto, identificador inválido, duplicados en el arreglo, platillo inexistente/desactivado |
| 404 | Menú no encontrado o sin publicación para la fecha solicitada |
| 409 | Fecha ya registrada, menú vacío al publicar, intento de editar un publicado, conflicto concurrente |
| 500 | Fallo inesperado del servidor (no se devuelven detalles SQL) |

Formato de error estándar de NestJS; `message` puede ser texto o una lista de validaciones, y `statusCode` es el código HTTP.

## 5. Demostración rápida

Con el servicio ejecutándose y los datos de prueba de BD.zip cargados, abrir esta URL en un navegador:

```text
http://127.0.0.1:3002/api/menus/fecha/2026-12-01
```

Debe devolver el menú 100, en estado PUBLICADO, con los IDs 10, 11, 12, 13 y 22. Por su parte `/api/menus/fecha/2026-12-02` debe devolver 404 antes de publicar el borrador 101.

Para realizar el flujo completo sin tocar esos menús, importar la colección `docs/PM-02.postman_collection.json` en Postman y ejecutarla en orden. Utiliza una fecha de prueba distinta; cámbiala antes si ya existe en tu base.

1. Programar un menú de prueba (201).
2. Consultarlo por ID (200) y por fecha (404 mientras sea borrador).
3. Editarlo opcionalmente (200).
4. Publicarlo (200).
5. Consultarlo por fecha (200).
6. Reintentar publicar (200, sin modificar el timestamp original).
7. Intentar crear otro menú para la misma fecha (409).

Cambiar la disponibilidad de uno de los platillos desde el servicio PM-01 y repetir la consulta. Debe cambiar el campo `disponible` sin alterar el menú. Usar una instancia de pruebas para esta demostración y restaurar los cambios de PM-01 si se requieren después.

## 6. Pruebas

```bash
npm test
```

Compila y ejecuta pruebas automáticas HTTP (servidor NestJS real, base de datos simulada). Cubren validaciones, programación, edición, publicación, consulta por fecha, disponibilidad dinámica, orden, borradores, consultas administrativas, conflictos y rollback. El doble de base de datos no sustituye la verificación del motor MySQL.

### Prueba de integración con MySQL real

Usar una **instancia exclusivamente de pruebas** y un usuario con permiso para crear/eliminar bases temporales. No configurar credenciales de producción. Copiar `.env.test.example` a `.env.test` y completar las variables `PM02_TEST_DB_*` y `PM02_MIGRATIONS_DIR` (ruta de la carpeta de migraciones de BD.zip). El script crea una base `cocina_pm02_test_<sufijo aleatorio>`, aplica las migraciones 020, 050 y 060 originales, arranca la API real, comprueba el flujo y la concurrencia, y elimina esa base en el bloque finally. No usa DB_NAME de la aplicación.

```bash
npm run test:integration
```

La prueba se entrega preparada, pero no se ejecutó en el entorno de desarrollo de esta entrega porque no disponía de un servidor MySQL. Requiere una instancia y credenciales de pruebas. Consulta `docs/RESULTADOS_PRUEBAS.md` para ver qué se verificó.

## 7. Estructura y responsabilidades

```text
modulo-PM-02/
├── src/
│   ├── database/mysql.provider.ts
│   ├── menus/
│   │   ├── dto/menu.dto.ts
│   │   ├── menu.types.ts
│   │   ├── menus.controller.ts
│   │   ├── menus.service.ts
│   │   └── menus.module.ts
│   ├── app.config.ts
│   ├── app.module.ts
│   └── main.ts
├── test/
│   ├── helpers/fake-mysql.mjs
│   ├── app.test.mjs
│   ├── menus.test.mjs
│   └── mysql.integration.mjs
├── docs/PM-02.postman_collection.json
├── .env.example
├── .env.test.example
├── package.json
├── package-lock.json
└── README.md
```

- Controller: rutas y validación de parámetros HTTP.
- DTO: contrato y validación del cuerpo mediante ValidationPipe.
- Service: reglas de negocio, SQL parametrizado, transacciones y mapeo al contrato.
- DatabaseModule: pool MySQL reutilizable; lo cierra al apagar NestJS.

### Reglas y decisiones de diseño

1. Programar crea exclusivamente BORRADOR.
2. Solo se editan borradores. Permitir editar un publicado podría invalidar pedidos históricos (el SQL unificado verifica que las partidas pertenecen al menú publicado).
3. Los platillos deben existir y estar activos al programar/editar/publicar. Estar agotado no impide programar: la disponibilidad puede cambiar.
4. Una fecha es única por restricción UNIQUE. Publicar no se ejecuta dos veces: un reintento conserva el timestamp.
5. Cabecera y asociaciones se escriben en una transacción; si falla una operación se hace rollback. Se bloquea la cabecera de un menú al editar/publicar y se bloquea el catálogo durante validación y escritura. No se escriben tablas de otros módulos.
6. Nunca se elimina un menú publicado ni se altera el catálogo. Las relaciones históricas permanecen.
7. No se crean tablas ni se renombran columnas; `menu_fecha` y `menu_platillos` son la fuente del menú. La API calcula los IDs del resultado directamente a partir de las relaciones para evitar duplicados y truncamiento de GROUP_CONCAT.

Las rutas, políticas de edición, códigos de error, puerto y formato de respuesta son propuestas de contrato para revisión con PM-03, FE-01 y DA-03; el Excel proporciona funcionalidades, no un contrato de rutas. El módulo contiene todo el núcleo solicitado, no implementa autenticación ni servicios ajenos.

## 8. Entrega al equipo

Agregar solo esta carpeta al repositorio central, sin node_modules, dist ni .env. Compartir el contrato de la sección 4 y la colección Postman con PM-03 y FE-01. Confirmar el esquema y puerto, ejecutar la integración con el MySQL del equipo y coordinar la protección de las rutas con PM-07.
