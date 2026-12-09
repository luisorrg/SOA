<div align="center">

# 🍽️ BD-03 | Cocina económica

### Backend REST para la gestión de usuarios, ventas, pagos, facturas y comprobantes

**NestJS · TypeScript · MySQL 8**

[![NestJS](https://img.shields.io/badge/NestJS-Backend-ea2845?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Tipado-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MySQL](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)
[![API REST](https://img.shields.io/badge/API-REST-2ea44f)]()

</div>

---

## 📌 Descripción

BD-03 es el módulo backend del proyecto **Cocina económica**. Proporciona servicios REST para administrar usuarios y operaciones relacionadas con ventas, pagos, facturación y comprobantes.

El proyecto está desarrollado con **NestJS y TypeScript**, y utiliza **MySQL 8** como sistema de base de datos. Está pensado para integrarse con el frontend desarrollado con React + Vite y con los módulos que conforman el sistema.

## 📚 Contenido

- [Tecnologías](#-tecnologías)
- [Estructura del repositorio](#-estructura-del-repositorio)
- [Instalación](#-instalación)
- [Configuración de la base de datos](#️-configuración-de-la-base-de-datos)
- [Variables de entorno](#-variables-de-entorno)
- [Ejecución](#️-ejecución)
- [Endpoints disponibles](#-endpoints-disponibles)
- [Ejemplos de peticiones](#-ejemplos-de-peticiones)
- [Integración con React + Vite](#-integración-con-react--vite)
- [Relaciones principales](#-relaciones-principales)
- [Consideraciones de integración](#️-consideraciones-de-integración)

## 🧰 Tecnologías

| Tecnología | Uso |
|---|---|
| NestJS | Framework para construir la API |
| TypeScript | Lenguaje principal |
| MySQL 8 | Base de datos relacional |
| `mysql2` | Conexión con MySQL |
| `bcrypt` | Hash de contraseñas |
| React + Vite | Integración con el frontend |

## 🗂️ Estructura del repositorio

```text
modulo-BC-03/
├── database/            (esquema unificado: ver base-de-datos/)
├── src/
│   ├── auth/
│   ├── usuarios/
│   ├── ventas/
│   ├── facturas/
│   └── ...
├── test/
├── .env
├── .gitignore
├── package.json
├── nest-cli.json
└── README.md
```

> La estructura anterior es una guía de navegación. Consulta las carpetas del repositorio para ver los archivos y módulos exactos disponibles en la versión actual.

## 🚀 Instalación

### 1. Requisitos previos

Antes de comenzar, asegúrate de tener instalado:

- [Node.js](https://nodejs.org/) (versión LTS recomendada).
- npm (se instala junto con Node.js).
- MySQL 8 o un servicio compatible.
- Git.

Verifica las instalaciones:

```bash
node -v
npm -v
git --version
```

### 2. Clonar el repositorio

```bash
git clone https://github.com/codiegoo/modulo-BC-03.git
cd modulo-BC-03
```

### 3. Instalar dependencias

Si vas a trabajar directamente sobre este repositorio:

```bash
npm install
```

Si estás incorporando el módulo a un proyecto NestJS nuevo, puedes crear el proyecto e instalar las dependencias base:

```bash
npm install -g @nestjs/cli
nest new bd03-api
cd bd03-api
npm install mysql2 bcrypt
npm install -D @types/bcrypt
```

Después, integra los archivos de `src/` y los recursos de base de datos correspondientes.

## 🗄️ Configuración de la base de datos

El esquema ya no vive en este repositorio por separado: se usa el **esquema unificado** de los tres módulos (BD-01, BD-02, BD-03), en la carpeta `base-de-datos/` compartida por el equipo. Copia esa carpeta en `database/` o ejecútala desde donde esté:

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS cocina_economica CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
for f in base-de-datos/migraciones/*.sql base-de-datos/datos_prueba/0*.sql; do
  mysql -u root -p cocina_economica < "$f"
done
```

`01_bd03.sql` y `02_integracion_bd01.sql` se eliminaron: la FK `ventas.pedido_id -> pedidos.id` ya la crea `090_bd03_ventas_pagos_facturacion.sql` (todas las llaves son `INT UNSIGNED`).

## 🔐 Variables de entorno

Configura las credenciales de conexión en el archivo `.env` de acuerdo con tu entorno:

```env
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=tu_password
DB_NAME=cocina_economica
DB_SSL=false
CORS_ORIGIN=http://localhost:5173

# Autenticación (obligatorio; mínimo 32 caracteres, si falta el servidor no arranca)
JWT_SECRET=<clave_aleatoria_de_32_o_mas_caracteres>
JWT_EXPIRES_IN_SECONDS=28800
PM07_SERVICE_TOKEN=<secreto aleatorio independiente de al menos 32 caracteres>

# Perfil Almacén (DP-08): false hasta que la propietaria/PM lo autorice
HABILITAR_ALMACEN=false
```

Para generar el `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Si el repositorio proporciona un archivo `.env.example`, úsalo como plantilla y conserva los nombres de variables que espera el código.

**Seguridad:** no subas credenciales reales, contraseñas ni archivos `.env` al repositorio. Utiliza `.env.example` con valores de ejemplo.

## ▶️ Ejecución

Inicia el servidor en modo desarrollo:

```bash
npm run start:dev
```

La API estará disponible, de acuerdo con la configuración predeterminada, en:

```text
http://localhost:3000
```

## Crear la primera administradora

Los usuarios de demostración de SQL tienen un hash inválido y no pueden iniciar sesión. Después de ejecutar las migraciones y los datos de prueba, ejecuta `npm run bootstrap:admin` desde PM-07. El script captura la contraseña sin mostrarla y configura la cuenta ADMIN inicial de demostración o crea una si no existe. Requiere una contraseña de al menos 12 caracteres. Consulta `GUIA_INTEGRACION_PM07.md`.

## 🔌 Endpoints disponibles

La siguiente tabla resume las rutas documentadas para el módulo:

| Método | Endpoint | Descripción |
|:---:|---|---|
| `POST` | `/api/auth/login` | Iniciar sesión (público) |
| `GET` | `/api/auth/me` | Consultar la sesión actual |
| `POST` | `/api/auth/logout` | Cerrar sesión |
| `POST` | `/api/auth/introspect` | Validar tokens desde IV-04/05/07 con credencial de servicio |
| `POST` | `/api/usuarios` | Crear usuario |
| `GET` | `/api/usuarios` | Listar usuarios |
| `GET` | `/api/usuarios/:id` | Consultar usuario por ID |
| `PATCH` | `/api/usuarios/:id/estado` | Activar o desactivar usuario |
| `PATCH` | `/api/usuarios/:id/rol` | Cambiar el rol de un usuario |
| `POST` | `/api/ventas` | Registrar venta desde pedido |
| `GET` | `/api/ventas` | Listar ventas |
| `GET` | `/api/ventas/:id` | Consultar venta y pagos |
| `POST` | `/api/ventas/:id/pagos` | Registrar pago |
| `POST` | `/api/facturas` | Crear factura de venta pagada |
| `GET` | `/api/facturas` | Listar facturas |
| `GET` | `/api/facturas/:id` | Consultar factura |
| `POST` | `/api/ventas/:ventaId/comprobantes` | Emitir ticket o recibo |
| `GET` | `/api/ventas/:ventaId/comprobantes` | Consultar comprobantes |

Todos los endpoints, salvo `POST /api/auth/login`, requieren el header `Authorization: Bearer <token>`.

| Recurso | Roles permitidos |
|---|---|
| `/api/usuarios/*` | `ADMIN` |
| `/api/ventas`, pagos, comprobantes y `/api/facturas` | `ADMIN`, `CAJERO` |

Detalle de permisos, errores y cómo validar la sesión desde otros servicios: [`GUIA_INTEGRACION_PM07.md`](GUIA_INTEGRACION_PM07.md). IV-04/05/07 usa `/api/auth/introspect` con una credencial servicio-a-servicio compartida por configuración, no el token de usuario como credencial del servicio.

## 📦 Ejemplos de peticiones

### Iniciar sesión

`POST /api/auth/login`

```json
{
  "identificador": "propietaria@cocina.test",
  "password": "tu_password"
}
```

La respuesta trae el `token`, que se envía en cada petición protegida como `Authorization: Bearer <token>`.

> En ventas, pagos, facturas y comprobantes **ya no se envía `usuarioId`**: el servicio toma la cuenta autenticada del token.

### Crear usuario

`POST /api/usuarios`

```json
{
  "nombre": "Ana López",
  "correo": "ana@cocina.test",
  "password": "ClaveSegura123",
  "rolId": 2,
  "telefono": "6681234567"
}
```

### Registrar venta

`POST /api/ventas`

```json
{
  "pedidoId": 1,
  "clienteId": null,
  "descuento": 0
}
```

> El backend toma subtotal y partidas de `pedidos_partidas` (BD-01) y los copia a `venta_partidas`; el navegador no envía importes.

### Registrar pago

`POST /api/ventas/:id/pagos`

```json
{
  "metodo": "EFECTIVO",
  "monto": 190,
  "referencia": "Caja-01"
}
```

### Crear factura

`POST /api/facturas`

```json
{
  "ventaId": 1,
  "rfcReceptor": "XAXX010101000",
  "razonSocial": "PUBLICO EN GENERAL"
}
```

### Crear comprobante

`POST /api/ventas/:ventaId/comprobantes`

```json
{
  "pagoId": 3,
  "tipo": "TICKET",
  "contenido": {
    "nota": "Consumo en mostrador"
  }
}
```

## 🔗 Integración con React + Vite

En el proyecto frontend, crea un archivo `.env`:

```env
VITE_API_URL=http://localhost:3000
```

Reinicia Vite después de modificar las variables de entorno.

Ejemplo de cliente HTTP:

```typescript
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.message ?? `Error HTTP ${response.status}`);
  }

  return data as T;
}

// Ejemplo de uso:
const usuarios = await api('/api/usuarios');
```

## 🧩 Relaciones principales

```mermaid
erDiagram
    ROLES ||--o{ USUARIOS : asigna
    USUARIOS ||--o{ VENTAS : registra
    CLIENTES o|--o{ VENTAS : realiza
    PEDIDOS ||--o| VENTAS : origina
    VENTAS ||--|{ VENTA_PARTIDAS : copia
    PEDIDOS_PARTIDAS ||--o| VENTA_PARTIDAS : congela
    VENTAS ||--o{ PAGOS : recibe
    VENTAS ||--o{ COMPROBANTES : genera
    PAGOS o|--o{ COMPROBANTES : ampara
    VENTAS ||--o| FACTURAS : puede_generar
```

El diagrama completo de los tres módulos está en `base-de-datos/README.md`.

## ⚠️ Consideraciones de integración

Este módulo es una base de desarrollo. Antes de utilizarlo en producción, considera lo siguiente:

- **Autenticación:** login, logout, JWT y guards de roles están implementados (PM-07). Los tokens cerrados con logout se guardan en memoria, así que un reinicio del servidor los vuelve válidos hasta que expiren.
- **Auditoría:** las altas, bajas y cambios de rol se registran en la bitácora del servidor; guardarlas en base de datos requiere cambios en el esquema.
- **Pendientes de decisión (DA-02):** funciones múltiples por cuenta (`RN-01`), reautenticación de la propietaria (`DP-04`) y perfil Almacén (`DP-08`).
- **Cálculo de ventas:** no confíes en importes enviados por el navegador. Consulta el pedido de BD-01 y calcula los importes en el backend.
- **Contrato entre módulos:** ya unificado en `base-de-datos/` (llaves `INT UNSIGNED`, estados en MAYÚSCULAS, columnas `creado_en` / `actualizado_en`).
- **Bebidas (INT-06):** al quedar una venta `PAGADA`, el backend debe llamar a `POST /consumos` de inventario con la llave `venta-{id}-bebidas` para los platillos que tienen `ingrediente_id`.
- **CFDI:** el registro de una factura en la base de datos no equivale al timbrado fiscal ante el SAT. Para facturación real se necesita integrar un PAC autorizado.
- **Validaciones y pruebas:** incorpora DTOs con `class-validator`, pruebas automatizadas y manejo centralizado de errores.

---

<div align="center">

**BD-03 | Cocina económica**

Backend REST · NestJS · TypeScript · MySQL 8

<sub>Repositorio: <a href="https://github.com/codiegoo/modulo-BC-03">github.com/codiegoo/modulo-BC-03</a></sub>

</div>
