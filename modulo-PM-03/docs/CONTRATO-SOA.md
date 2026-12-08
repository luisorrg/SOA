# Contrato de integración PM-02 ↔ PM-03

- PM-02 es propietario de la programación/publicación del menú y de la asociación `menu_platillos`.
- PM-03 es propietario del registro de pedidos y de las partidas históricas.
- En la versión entregada, ambos servicios comparten la BD unificada: PM-03 consulta `menu_fecha`, `menu_platillos` y `platillos` en modo lectura; escribe únicamente `pedidos`, `pedidos_partidas` y `pedidos_historial`.
- Para registrar un pedido PM-03 requiere un menú `PUBLICADO` en `fecha_menu`, asociación activa del platillo y flags `platillos.activo=1`, `platillos.disponible=1`.
- PM-03 toma `platillos.precio` en el momento de la transacción y lo copia a `pedidos_partidas.precio_unitario`; el total se obtiene sumando `importe`.
- No se realiza reserva ni descuento de inventario en PM-03.

Si el diseño SOA aprobado exige comunicación exclusivamente HTTP entre módulos y prohíbe consultas cruzadas a la BD, este contrato debe evolucionar a consumir un endpoint de menú de PM-02. El README y el código de PM-02 incluidos en el material establecen que PM-03 puede consultar las tablas compartidas y que el servidor HTTP de PM-02 no necesita estar levantado.
