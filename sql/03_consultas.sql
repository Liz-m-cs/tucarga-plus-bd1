-- ============================================================================
-- PROYECTO: TuCarga+ (Base de Datos I - Santa Cruz de la Sierra, Bolivia)
-- ARCHIVO: 03_consultas.sql
-- MOTOR: PostgreSQL
-- ============================================================================

-- C-01 (Basica - filtros, orden y funciones): camiones disponibles y kilometraje
SELECT
    id_vehiculo,
    UPPER(placa) AS placa,
    estado,
    ROUND(odometro_actual_km, 2) AS odometro_km
FROM vehiculos
WHERE estado = 'disponible'
ORDER BY odometro_actual_km ASC;

-- C-02 (Basica - filtros y funciones): facturas pendientes de cobro
SELECT
    id_factura,
    numero_factura,
    fecha_emision,
    estado_pago,
    COALESCE(total_general, 0) AS total_bs
FROM facturas
WHERE estado_pago = 'pendiente'
ORDER BY fecha_emision ASC;

-- C-03 (Basica - orden y funciones): viajes ordenados por mayor monto total
SELECT
    id_viaje,
    estado,
    tipo_tarifa_ruta,
    ROUND(total_viaje, 2) AS total_viaje_bs
FROM viajes
ORDER BY total_viaje DESC, id_viaje ASC;

-- C-04 (JOIN): trazabilidad completa de cliente, origen, destino, vehiculo y conductor
SELECT
    v.id_viaje,
    c.razon_social AS cliente,
    do.alias_sitio AS origen,
    dd.alias_sitio AS destino,
    vh.placa AS vehiculo,
    cd.nombre_completo AS conductor,
    v.estado
FROM viajes v
INNER JOIN clientes c ON c.id_cliente = v.id_cliente
INNER JOIN direcciones do ON do.id_direccion = v.id_direccion_origen
INNER JOIN direcciones dd ON dd.id_direccion = v.id_direccion_destino
INNER JOIN vehiculos vh ON vh.id_vehiculo = v.id_vehiculo
INNER JOIN conductores cd ON cd.id_conductor = v.id_conductor
ORDER BY v.id_viaje;

-- C-05 (JOIN): viajes con incidentes registrados en ruta
SELECT
    v.id_viaje,
    vh.placa,
    i.tipo_incidente,
    i.fecha_hora_inicio,
    i.descripcion
FROM viajes v
INNER JOIN incidentes_viaje i ON i.id_viaje = v.id_viaje
INNER JOIN vehiculos vh ON vh.id_vehiculo = v.id_vehiculo
ORDER BY v.id_viaje, i.id_incidente;

-- C-06 (JOIN - LEFT JOIN ... IS NULL): viajes sin evidencia POD registrada
SELECT
    v.id_viaje,
    c.razon_social AS cliente,
    v.estado,
    v.total_viaje
FROM viajes v
INNER JOIN clientes c ON c.id_cliente = v.id_cliente
LEFT JOIN evidencias_entrega_pod pod ON pod.id_viaje = v.id_viaje
WHERE pod.id_evidencia IS NULL
ORDER BY v.id_viaje;

-- C-07 (JOIN): detalle de materiales transportados por viaje
SELECT
    v.id_viaje,
    tm.nombre AS material,
    tm.unidad_medida,
    dc.cantidad,
    dc.peso_toneladas,
    dc.volumen_m3
FROM detalle_carga_viaje dc
INNER JOIN viajes v ON v.id_viaje = dc.id_viaje
INNER JOIN tipos_material tm ON tm.id_material = dc.id_material
ORDER BY v.id_viaje, dc.id_detalle;

-- C-08 (Agregacion - GROUP BY): peso total, volumen total e items por viaje
SELECT
    v.id_viaje,
    COUNT(dc.id_detalle) AS cantidad_items,
    SUM(dc.peso_toneladas) AS peso_total_ton,
    SUM(dc.volumen_m3) AS volumen_total_m3
FROM viajes v
INNER JOIN detalle_carga_viaje dc ON dc.id_viaje = v.id_viaje
GROUP BY v.id_viaje
ORDER BY v.id_viaje;

-- C-09 (Agregacion - GROUP BY): total de viajes y monto acumulado por cliente
SELECT
    c.id_cliente,
    c.razon_social,
    COUNT(v.id_viaje) AS total_viajes,
    COALESCE(SUM(v.total_viaje), 0) AS monto_acumulado_bs
FROM clientes c
LEFT JOIN viajes v ON v.id_cliente = c.id_cliente
GROUP BY c.id_cliente, c.razon_social
ORDER BY c.id_cliente;

-- C-10 (Agregacion con HAVING): clientes que superan Bs. 500 en viajes registrados
SELECT
    c.id_cliente,
    c.razon_social,
    COUNT(v.id_viaje) AS total_viajes,
    SUM(v.total_viaje) AS monto_acumulado_bs
FROM clientes c
INNER JOIN viajes v ON v.id_cliente = c.id_cliente
GROUP BY c.id_cliente, c.razon_social
HAVING SUM(v.total_viaje) > 500
ORDER BY monto_acumulado_bs DESC;

-- C-11 (Subconsulta): Viajes cuyo total_viaje supera el promedio general de viajes
SELECT
    v.id_viaje,
    c.razon_social AS cliente,
    veh.placa AS vehiculo,
    v.estado,
    v.total_viaje
FROM viajes v
JOIN clientes c ON c.id_cliente = v.id_cliente
JOIN vehiculos veh ON veh.id_vehiculo = v.id_vehiculo
WHERE v.total_viaje > (
    SELECT AVG(total_viaje)
    FROM viajes
)
ORDER BY v.total_viaje DESC;

-- C-12 (Subconsulta con CASE y formato de fecha): vehiculos en rutas ida_y_vuelta y estado operativo
SELECT
    vh.id_vehiculo,
    vh.placa,
    TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD') AS fecha_consulta,
    CASE
        WHEN vh.estado = 'disponible' THEN 'Listo para asignar'
        WHEN vh.estado = 'en_transito' THEN 'En ruta activa'
        WHEN vh.estado = 'mantenimiento' THEN 'En taller / revision'
        ELSE 'Fuera de servicio'
    END AS diagnostico_operativo
FROM vehiculos vh
WHERE vh.id_vehiculo IN (
    SELECT DISTINCT v.id_vehiculo
    FROM viajes v
    WHERE v.tipo_tarifa_ruta = 'ida_y_vuelta'
)
ORDER BY vh.id_vehiculo;
