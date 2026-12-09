# Matriz de asignaciones del Excel y estado del ZIP

| Código | Responsabilidad del Excel | Evidencia localizada | Estado de integración / observación |
|---|---|---|---|
| FE-01 | Administración, acceso y menú | frontend principal FE01; Login, App y servicios de autenticación | Login conectado a PM-07; Usuarios, Perfiles, Platillos (PM-01) y Menú del día (PM-02) consumen sus APIs reales |
| FE-02 | Pedidos y preparación | frontend principal FE02 | consume PM-05/PM-06; verificar PM-03/04 y estados |
| FE-03 | Inventario y compras | frontend principal FE03 | URL originales tenían puertos desalineados; actualizados en copia organizada |
| FE-04 | Caja, facturación y reportes | frontend principal FE04 | validar contra IV-04/05/06/07 |
| IV-01 | Catálogo y listado inventario | IV-01 | implementado como proyecto NestJS; validar rutas/DB |
| IV-02 | Movimientos, lotes, caducidad | IV-02 | implementado; port configurable |
| IV-03 | Compras y recepción | IV-03 | implementado; IV02_URL debe apuntar a 3001 |
| IV-04 | Ventas y pagos | módulo Ventas en paquete agrupado | permanece agrupado con IV-05 e IV-07 por acuerdo del equipo; una sola API/proceso |
| IV-05 | Facturación | módulo Facturacion en paquete agrupado | permanece agrupado con IV-04 e IV-07 por acuerdo del equipo; una sola API/proceso |
| IV-06 | Reporte ventas | proyecto IV-06 | separado; confirmar no duplicar con IV-04/05/07 |
| IV-07 | Reporte compras | módulo Compras en paquete agrupado | permanece agrupado con IV-04 e IV-05 por acuerdo del equipo; una sola API/proceso |
| PM-01 | Catálogo platillos | `02-BACKEND/PM/PM-01` (catálogo del paquete modulo-PM-01) | implementado e integrado en el puerto 3011; lo consumen FE-01, FE-02 (pedidos), PM-02 y PM-05 |
| PM-02 | Menú del día | PM-02 | servicio Node/TS con scripts de build/start |
| PM-03 | Registro pedidos | PM-03 | servicio Node/TS con contrato SOA y pruebas |
| PM-04 | Estados pedidos | PM-04 | persiste en `pedidos`/`pedidos_historial` (MySQL); FE-02 cambia estados con el usuario de la sesión |
| PM-05 | Recetas/rendimientos | PM-05 | valida platillos contra PM-01 real (USE_REAL_PM01=true) |
| PM-06 | Preparación/consumo | PM-06 | servicio implementado; integra PM-05 e IV-02 |
| PM-07 | Usuarios/seguridad | PM-07 | login, me, logout e introspección de tokens para IV agrupado; requiere secreto compartido y primer admin real |
| BD-01 | Datos menú/pedidos/cocina | migraciones 050–080 y datos prueba | revisar con DA-02 y PM-01–06 |
| BD-02 | Datos compras/inventario | migraciones 020–040 | revisar unidades, lotes, movimientos y claves idempotentes |
| BD-03 | Datos usuarios/ventas/facturación | migraciones 010 y 090 | revisar con PM-07 e IV-04/05 |
| DA-01–04 | análisis, procesos, arquitectura, manuales | documentación dispersa en proyectos | faltan artefactos consolidados de análisis/contratos/entrega |
| QA-01–04 | pruebas y calidad | tests unitarios/contratos y colecciones HTTP | falta evidencia integrada de extremo a extremo |

## Decisiones pendientes del Excel

El propio Excel deja pendientes de aprobación con el cliente: actores/permisos; regla de caducidad; cuándo se descuenta inventario; estados y cancelaciones; y alcance fiscal de facturación. No deben inventarse reglas en el código antes de registrar esas decisiones.
