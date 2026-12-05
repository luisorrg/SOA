# PM-03 – Registro de pedidos
## Documentación técnica del módulo
## Desarrollado por Betzy Bojorquez Buelna

### 1. Introducción

El módulo PM-03 – Registro de pedidos forma parte del sistema de cocina económica. Su propósito es proporcionar un servicio que permita registrar, almacenar y consultar los pedidos realizados por los clientes.

Está desarrollado con **NestJS y Node.js**, utilizando una API REST para recibir solicitudes y una base de datos MySQL para almacenar la información.

El módulo permite registrar pedidos con uno o varios platillos, validar su disponibilidad, calcular automáticamente los importes y generar un folio único para identificar cada operación.

Además, se integra con el módulo PM-02 – Menú y disponibilidad mediante una base de datos compartida, de la cual obtiene la información necesaria para comprobar que los platillos solicitados pertenezcan a un menú publicado.

### 2. Objetivo del módulo

Desarrollar un servicio independiente que permita gestionar el registro y la consulta de pedidos, garantizando que la información almacenada sea válida y corresponda con los platillos disponibles en el menú.

**Objetivos específicos:**

- Registrar pedidos asociados a un usuario.
- Permitir agregar varios platillos en un mismo pedido.
- Validar que exista un menú publicado para la fecha solicitada.
- Comprobar que los platillos estén activos y disponibles.
- Calcular automáticamente los precios e importes.
- Generar un folio para identificar cada pedido.
- Almacenar la información general, las partidas y el historial del pedido.
- Consultar los pedidos registrados y sus detalles.

### 3. Tecnologías utilizadas

| Tecnología | Función |
|---|---|
| Node.js 24 | Entorno de ejecución de JavaScript. |
| NestJS 12 | Framework utilizado para desarrollar la API REST. |
| TypeScript | Lenguaje utilizado para implementar la lógica del módulo. |
| MySQL 8 | Sistema gestor de base de datos. |
| mysql2 | Cliente utilizado para establecer la conexión con MySQL. |
| class-validator | Validación de los datos recibidos en las solicitudes. |
| class-transformer | Transformación de los datos recibidos para su validación. |
| Postman | Herramienta utilizada para probar los endpoints de la API. |

### 4. Arquitectura y funcionamiento

PM-03 funciona como un servicio independiente que recibe solicitudes HTTP, procesa la información y realiza operaciones sobre la base de datos.

Su funcionamiento general se divide en las siguientes etapas:

1. **Recepción de la solicitud:** el cliente envía los datos del pedido mediante una petición HTTP.
2. **Validación de datos:** se comprueba que los campos obligatorios, cantidades e identificadores sean correctos.
3. **Consulta del menú:** el servicio verifica que exista un menú publicado para la fecha solicitada.
4. **Validación de platillos:** comprueba que cada platillo pertenezca al menú y esté activo y disponible.
5. **Cálculo del pedido:** obtiene los precios de la base de datos y calcula los importes y el total.
6. **Almacenamiento:** registra la información del pedido, sus partidas y el historial.
7. **Respuesta:** devuelve los datos del pedido registrado o el error correspondiente.

**Flujo general del módulo:**

```text
       CLIENTE
          |
          v
    API REST PM-03
          |
          v
   Validación de datos
          |
          v
   Consulta de MySQL
          |
          v
  Validación del menú
  y de los platillos
          |
          v
   Cálculo de importes
          |
          v
   Registro del pedido
          |
          v
  Pedidos + Partidas
       + Historial
          |
          v
   Respuesta HTTP
```

### 5. Estructura del proyecto

El proyecto está organizado mediante la estructura modular de NestJS, separando las responsabilidades de conexión a la base de datos y administración de pedidos.

Los principales elementos son:

| Archivo o componente | Responsabilidad |
|---|---|
| `main.ts` | Punto de entrada de la aplicación e inicialización del servidor. |
| `app.module.ts` | Módulo principal que organiza los módulos de la aplicación. |
| `database.module.ts` | Configura y proporciona la conexión a MySQL. |
| `pedidos.module.ts` | Agrupa los componentes relacionados con los pedidos. |
| `pedidos.controller.ts` | Define las rutas HTTP para registrar y consultar pedidos. |
| `pedidos.service.ts` | Contiene la lógica de negocio y las operaciones sobre la base de datos. |
| `crear-pedido.dto.ts` | Define y valida la estructura de los datos para crear un pedido. |

Esta organización facilita el mantenimiento del código y permite separar la recepción de solicitudes de la lógica encargada de procesarlas.

### 6. Conexión con la base de datos

PM-03 utiliza MySQL como sistema de almacenamiento y se conecta a la base de datos compartida del equipo:

```text
cocina_economica
```

La conexión se configura mediante variables de entorno almacenadas en el archivo `.env`. Esto permite mantener las credenciales fuera del código fuente.

El archivo `.env` debe contener los datos necesarios para establecer la conexión, como el host, puerto, usuario, contraseña y nombre de la base de datos, de acuerdo con la configuración del proyecto.

El archivo `.env` no debe compartirse ni subirse al repositorio.

### 7. Tablas utilizadas

PM-03 interactúa con las siguientes tablas de la base de datos:

| Tabla | Uso dentro de PM-03 |
|---|---|
| `usuarios` | Verifica que el usuario asociado al pedido exista. |
| `platillos` | Obtiene el nombre, precio y disponibilidad de los platillos. |
| `menu_fecha` | Comprueba que exista un menú publicado para la fecha solicitada. |
| `menu_platillos` | Verifica que los platillos estén asociados activamente al menú. |
| `pedidos` | Almacena la información general del pedido. |
| `pedidos_partidas` | Almacena los platillos, cantidades, precios e importes. |
| `pedidos_historial` | Registra el evento de creación del pedido. |

Las primeras cuatro tablas permiten consultar y validar información que también utiliza PM-02. Las últimas tres almacenan la información generada por PM-03.

### 8. Integración con PM-02 – Menú y disponibilidad

La integración entre PM-02 y PM-03 se realiza mediante la base de datos MySQL compartida.

PM-02 se encarga de administrar y publicar los menús, así como de mantener las asociaciones entre los menús y los platillos.

PM-03 consulta esa información para verificar que los platillos solicitados puedan incluirse en un pedido.

**Es importante aclarar que PM-03 no realiza llamadas HTTP al servidor de PM-02.** La comunicación entre ambos módulos se lleva a cabo mediante las tablas compartidas de MySQL. Por esta razón, PM-02 no necesita tener su servidor HTTP encendido para que PM-03 pueda consultar los datos del menú.

### 9. Funcionalidades principales

#### 9.1. Registro de pedidos

Permite crear un pedido mediante una solicitud POST. El pedido puede contener uno o varios platillos, cada uno con su cantidad y observaciones particulares.

#### 9.2. Consulta de pedidos

Permite obtener la lista de pedidos almacenados en la base de datos. También admite establecer un límite de resultados.

#### 9.3. Consulta de pedido por identificador

Permite consultar un pedido específico mediante su ID, incluyendo sus datos generales, partidas y total.

#### 9.4. Cálculo automático de importes

El servidor obtiene el precio de cada platillo directamente de la base de datos y calcula el importe correspondiente multiplicando el precio unitario por la cantidad solicitada.

El total del pedido se obtiene sumando los importes de todas sus partidas.

#### 9.5. Generación de folios

Cada pedido recibe un folio con el siguiente formato:

```text
P-YYYYMMDD-NNNN
```

Ejemplo:

```text
P-20261204-0001
```

Este identificador facilita la consulta y el seguimiento de los pedidos.

### 10. API REST – Endpoints disponibles

La API utiliza la siguiente dirección base durante el desarrollo:

```text
http://127.0.0.1:3003
```

La ruta principal es:

```text
/api/pedidos
```

| Método | Endpoint | Descripción |
|---|---|---|
| POST | `/api/pedidos` | Registra un nuevo pedido. |
| GET | `/api/pedidos` | Obtiene la lista de pedidos. |
| GET | `/api/pedidos/:id` | Consulta un pedido por su identificador. |

#### 10.1. POST – Registrar pedido

**Ruta:**

```http
POST http://127.0.0.1:3003/api/pedidos
```

**Ejemplo de solicitud JSON:**

```json
{
  "usuario_id": 2,
  "fecha_menu": "2026-12-01",
  "nombre_cliente": "Cliente mostrador",
  "modalidad": "PARA_LLEVAR",
  "canal": "WHATSAPP",
  "observaciones": "Sin cebolla",
  "partidas": [
    {
      "platillo_id": 10,
      "cantidad": 2
    },
    {
      "platillo_id": 13,
      "cantidad": 2,
      "observaciones": "Sin hielo"
    }
  ]
}
```

**Descripción de los campos:**

| Campo | Tipo | Descripción |
|---|---|---|
| `usuario_id` | Número | Identificador del usuario que realiza el pedido. |
| `fecha_menu` | Fecha | Fecha del menú que se utilizará. Es opcional. |
| `nombre_cliente` | Texto | Nombre del cliente. Es opcional. |
| `modalidad` | Texto | Indica si el pedido es para comer en el establecimiento o para llevar. |
| `canal` | Texto | Medio por el que se recibe el pedido. |
| `observaciones` | Texto | Indicaciones generales del pedido. |
| `partidas` | Arreglo | Lista de platillos incluidos en el pedido. |
| `platillo_id` | Número | Identificador del platillo solicitado. |
| `cantidad` | Número | Número de unidades solicitadas. |
| `observaciones` | Texto | Indicaciones particulares para una partida. |

Los valores permitidos para `modalidad` son:

- `COMER_AQUI`
- `PARA_LLEVAR`

Los valores permitidos para `canal` son:

- `MOSTRADOR`
- `TELEFONO`
- `WHATSAPP`

**Ejemplo de respuesta:**

```json
{
  "id": 4,
  "folio": "P-20261204-0001",
  "estado": "PENDIENTE",
  "fecha_menu": "2026-12-01",
  "modalidad": "PARA_LLEVAR",
  "canal": "WHATSAPP",
  "partidas": [
    {
      "platillo_id": 10,
      "nombre": "Tacos al pastor",
      "cantidad": 2,
      "precio_unitario": 85,
      "importe": 170,
      "observaciones": null
    },
    {
      "platillo_id": 13,
      "nombre": "Agua de jamaica",
      "cantidad": 2,
      "precio_unitario": 20,
      "importe": 40,
      "observaciones": "Sin hielo"
    }
  ],
  "total": 210,
  "moneda": "MXN"
}
```

La respuesta muestra un pedido de ejemplo registrado durante las pruebas del módulo.

#### 10.2. GET – Consultar todos los pedidos

**Ruta:**

```http
GET http://127.0.0.1:3003/api/pedidos
```

Permite obtener los pedidos registrados en la base de datos.

También se puede utilizar el parámetro `limite` para controlar la cantidad de resultados:

```http
GET http://127.0.0.1:3003/api/pedidos?limite=10
```

El límite permitido es de 1 a 100 registros.

#### 10.3. GET – Consultar pedido por ID

**Ruta:**

```http
GET http://127.0.0.1:3003/api/pedidos/4
```

Permite consultar un pedido específico mediante su identificador.

La respuesta incluye la información general del pedido, sus partidas y el total calculado.

### 11. Validaciones y reglas de negocio

Para garantizar la integridad de la información, PM-03 aplica diferentes validaciones.

**Validaciones de los datos recibidos:**

- El usuario debe proporcionar un identificador entero positivo.
- El pedido debe contener al menos una partida.
- Se permite un máximo de 100 partidas por pedido.
- Los identificadores de los platillos deben ser enteros positivos y no pueden repetirse.
- Las cantidades deben ser números enteros entre 1 y 65535.
- Las observaciones deben respetar la longitud máxima establecida.
- La modalidad y el canal deben pertenecer a los valores permitidos.

**Validaciones del menú y los platillos:**

1. Debe existir un menú con estado `PUBLICADO` para la fecha indicada.
2. El platillo debe estar relacionado con ese menú.
3. La asociación debe tener `menu_platillos.activo = 1`.
4. El catálogo debe indicar `platillos.activo = 1`.
5. El catálogo debe indicar `platillos.disponible = 1`.
6. El precio del platillo debe ser válido.

**Validaciones de importes:**

El cliente no puede establecer directamente los precios ni el total del pedido. Estos valores se obtienen y calculan en el servidor para evitar que se registren importes incorrectos.

### 12. Transacciones y seguridad de los registros

El registro de pedidos utiliza transacciones de MySQL para mantener la consistencia de la información.

La operación contempla:

1. Iniciar una transacción.
2. Validar la información necesaria para registrar el pedido.
3. Insertar la cabecera en `pedidos`.
4. Insertar las partidas en `pedidos_partidas`.
5. Registrar el evento correspondiente en `pedidos_historial`.
6. Confirmar la transacción mediante `COMMIT`.

Si ocurre un error durante el proceso, se ejecuta `ROLLBACK` para deshacer los cambios realizados dentro de la transacción.

De esta manera, se evita que un pedido quede almacenado de forma incompleta.

### 13. Manejo de errores

La API devuelve códigos HTTP para identificar los problemas que pueden presentarse durante las solicitudes.

| Código | Significado | Ejemplo |
|---|---|---|
| 400 | Solicitud incorrecta. | Cantidad igual a cero o platillo que no pertenece al menú. |
| 404 | Recurso no encontrado. | No existe un menú publicado para la fecha o no se encuentra el pedido. |
| 409 | Conflicto con el estado o los datos. | Platillo agotado o conflicto de folio. |
| 500 | Error interno del servidor. | Error inesperado durante el procesamiento. |

Los errores internos no deben exponer detalles de las consultas SQL al cliente.

### 14. Instalación y ejecución

Para ejecutar PM-03 localmente se deben seguir estos pasos:

**Paso 1. Instalar las dependencias**

Abrir una terminal dentro de la carpeta del proyecto y ejecutar:

```bash
npm install
```

**Paso 2. Configurar la conexión a MySQL**

Crear el archivo `.env` a partir de `.env.example`:

```powershell
Copy-Item .env.example .env
```

Completar los datos de conexión correspondientes a la base de datos `cocina_economica`.

**Paso 3. Iniciar el servidor**

```bash
npm run start:dev
```

El servidor estará disponible en:

```text
http://127.0.0.1:3003
```

**Paso 4. Compilar el proyecto**

```bash
npm run build
```

**Paso 5. Ejecutar las pruebas automatizadas**

```bash
npm test
```

### 15. Pruebas de funcionamiento realizadas

Se realizaron pruebas utilizando Postman y consultas a la base de datos para verificar el funcionamiento de los endpoints y las reglas de negocio.

| Prueba | Resultado |
|---|---|
| Inicio del servidor NestJS | Correcto |
| Compilación del proyecto | Correcto |
| Consulta de todos los pedidos | Correcto |
| Consulta de un pedido por ID | Correcto |
| Registro de un pedido válido | Correcto |
| Validación de cantidad igual a cero | Rechazada correctamente |
| Validación de un platillo inexistente en el menú | Rechazada correctamente |
| Validación de una solicitud con partidas válidas e inválidas | Rechazada correctamente |
| Verificación de registros después de una solicitud inválida | Sin registros parciales |

**Ejemplo de prueba de registro:**

Se registró un pedido con dos tacos al pastor y dos aguas de jamaica.

| Platillo | Cantidad | Precio unitario | Importe |
|---|---:|---:|---:|
| Tacos al pastor | 2 | $85 | $170 |
| Agua de jamaica | 2 | $20 | $40 |
| **Total** | | | **$210 MXN** |

El pedido fue registrado con el folio `P-20261204-0001` y estado `PENDIENTE`.

Posteriormente, se consultó mediante su identificador y se comprobó que la información general, las partidas y el total se habían almacenado correctamente.

También se intentó registrar un pedido con el platillo ID 9999, que no pertenecía al menú publicado. La API rechazó la solicitud. Se realizó otra prueba con una cantidad igual a cero, que también fue rechazada.

Después de las pruebas de validación, la base de datos conservó cuatro pedidos y ocho partidas, sin generar registros adicionales por las solicitudes rechazadas.

### 16. Pruebas con Postman

Para facilitar las pruebas se cuenta con una colección de Postman ubicada en:

```text
docs/PM-03.postman_collection.json
```

Para utilizarla:

1. Abrir Postman.
2. Seleccionar la opción de importar.
3. Elegir el archivo `PM-03.postman_collection.json`.
4. Iniciar el servidor PM-03.
5. Verificar que la conexión a MySQL esté activa.
6. Ejecutar las solicitudes de registro y consulta.

Para registrar un pedido correctamente, se debe utilizar un usuario existente y seleccionar platillos asociados a un menú publicado y disponibles en la base de datos.

### 17. Consideraciones finales

El módulo PM-03 permite administrar el registro y la consulta de pedidos mediante una API REST independiente. Su implementación contempla validaciones de datos, consulta de disponibilidad, cálculo automático de importes, generación de folios y almacenamiento mediante transacciones.

Su integración con PM-02 se realiza mediante la base de datos compartida `cocina_economica`, lo que permite consultar los menús y platillos sin depender de la disponibilidad del servidor HTTP de PM-02.

Con estas funcionalidades, PM-03 cumple la responsabilidad de gestionar el registro de pedidos dentro del sistema de cocina económica, manteniendo la información organizada y validada.

---

**Proyecto:** Sistema de Cocina Económica  
**Módulo:** PM-03 – Registro de pedidos  
**Framework:** NestJS 12  
**Lenguaje:** TypeScript  
**Entorno:** Node.js 24  
**Base de datos:** MySQL 8  
**Puerto local:** 3003  
**Ruta principal:** `/api/pedidos`