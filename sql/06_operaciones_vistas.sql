-- ============================================================================
-- PROYECTO: TuCarga+ (Base de Datos I - Santa Cruz de la Sierra, Bolivia)
-- ARCHIVO: 06_operaciones_vistas.sql
-- MOTOR: PostgreSQL
-- NOTA: 3 operaciones habituales del negocio (secuencias de INSERT/UPDATE con
--       verificacion SELECT) y vistas orientadas a roles de TuCarga+.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- OPERACION 1: Registrar un nuevo viaje con su detalle de carga en Santa Cruz
-- ----------------------------------------------------------------------------
BEGIN;

-- Paso 1: Insertar el viaje (id_viaje = 16)
INSERT INTO viajes (
    id_viaje, id_cliente, id_vehiculo, id_conductor,
    id_direccion_origen, id_direccion_destino, id_factura,
    id_viaje_anterior_backhaul, estado, tipo_tarifa_ruta,
    porcentaje_anticipo, anticipo_pagado, tarifa_km_aplicada,
    distancia_pactada_km, subtotal_km, total_viaje
) VALUES (
    16, 1, 1, 1,
    1, 2, NULL,
    NULL, 'programado', 'solo_ida',
    NULL, FALSE, 14.50,
    25.00, 362.50, 362.50
);

-- Paso 2: Insertar el detalle de carga asociado al viaje (id_detalle = 16)
INSERT INTO detalle_carga_viaje (
    id_detalle, id_viaje, id_material, cantidad,
    peso_toneladas, volumen_m3, observaciones
) VALUES (
    16, 16, 1, 100.00,
    5.00, 6.00, '100 bolsas de cemento IP-40 hacia Las Palmas SCZ'
);

COMMIT;

-- Verificacion Operacion 1:
SELECT
    v.id_viaje,
    v.estado,
    v.distancia_pactada_km,
    v.total_viaje,
    d.id_detalle,
    tm.nombre AS material,
    d.cantidad,
    d.peso_toneladas,
    d.volumen_m3
FROM viajes v
JOIN detalle_carga_viaje d ON d.id_viaje = v.id_viaje
JOIN tipos_material tm ON tm.id_material = d.id_material
WHERE v.id_viaje = 16;


-- ----------------------------------------------------------------------------
-- OPERACION 2: Actualizar tarifa por km urbana de una categoria y registrar
--              un nuevo viaje aplicando la tarifa vigente
-- ----------------------------------------------------------------------------
BEGIN;

-- Paso 1: Actualizar tarifa_km_urbana en categorias_vehiculo (id_categoria = 1)
UPDATE categorias_vehiculo
SET tarifa_km_urbana = 15.50
WHERE id_categoria = 1;

-- Paso 2: Registrar un viaje cotizado tomando la nueva tarifa vigente (15.50 Bs./km)
INSERT INTO viajes (
    id_viaje, id_cliente, id_vehiculo, id_conductor,
    id_direccion_origen, id_direccion_destino, id_factura,
    id_viaje_anterior_backhaul, estado, tipo_tarifa_ruta,
    porcentaje_anticipo, anticipo_pagado, tarifa_km_aplicada,
    distancia_pactada_km, subtotal_km, total_viaje
) VALUES (
    17, 1, 1, 1,
    1, 3, NULL,
    NULL, 'cotizado', 'solo_ida',
    NULL, FALSE, 15.50,
    20.00, 310.00, 310.00
);

COMMIT;

-- Verificacion Operacion 2 (se preserva tarifa historica en viajes previos y aplica la nueva en viaje 17):
SELECT id_categoria, nombre, tarifa_km_urbana
FROM categorias_vehiculo
WHERE id_categoria = 1;

SELECT id_viaje, estado, tarifa_km_aplicada, distancia_pactada_km, total_viaje
FROM viajes
WHERE id_viaje IN (1, 17)
ORDER BY id_viaje;


-- ----------------------------------------------------------------------------
-- OPERACION 3: Marcar una factura como anulada y desvincular su viaje
-- ----------------------------------------------------------------------------
BEGIN;

-- Paso 1: Desvincular el viaje asociado a la factura 5 antes de anular
UPDATE viajes
SET id_factura = NULL,
    estado = 'entregado'
WHERE id_factura = 5;

-- Paso 2: Marcar la factura 5 como anulada
UPDATE facturas
SET estado_pago = 'anulada'
WHERE id_factura = 5;

COMMIT;

-- Verificacion Operacion 3:
SELECT id_factura, numero_factura, total_general, estado_pago
FROM facturas
WHERE id_factura = 5;

SELECT id_viaje, id_factura, estado, total_viaje
FROM viajes
WHERE id_viaje = 5;


-- ----------------------------------------------------------------------------
-- VISTAS ORIENTADAS A ROLES DEL NEGOCIO
-- ----------------------------------------------------------------------------

-- Vista 1 (Rol Despacho / Operaciones en SCZ): muestra solo lo necesario para
-- programar y seguir viajes sin exponer montos financieros ni facturas.
CREATE OR REPLACE VIEW vw_despacho_operaciones_scz AS
SELECT
    v.id_viaje,
    v.estado AS estado_viaje,
    v.tipo_tarifa_ruta,
    c.razon_social AS cliente,
    d_ori.alias_sitio AS origen,
    d_des.alias_sitio AS destino,
    d_des.restricciones_acceso,
    veh.placa AS placa_vehiculo,
    veh.estado AS estado_vehiculo,
    veh.limpieza_verificada,
    cond.nombre_completo AS conductor,
    cond.estado AS estado_conductor,
    v.fecha_hora_inicio_ruta,
    v.fecha_hora_fin_ruta
FROM viajes v
JOIN clientes c ON c.id_cliente = v.id_cliente
JOIN direcciones d_ori ON d_ori.id_direccion = v.id_direccion_origen
JOIN direcciones d_des ON d_des.id_direccion = v.id_direccion_destino
JOIN vehiculos veh ON veh.id_vehiculo = v.id_vehiculo
JOIN conductores cond ON cond.id_conductor = v.id_conductor;

-- Vista 2 (Rol Administracion / Cobranzas): resume facturacion por cliente
-- y estado de pago sin exponer detalles de ruta ni checklists de tolva.
CREATE OR REPLACE VIEW vw_resumen_facturacion_cliente AS
SELECT
    c.id_cliente,
    c.razon_social AS cliente,
    c.identificacion_fiscal AS nit_ci,
    f.id_factura,
    f.numero_factura,
    f.fecha_emision,
    f.estado_pago,
    f.subtotal_fletes,
    f.total_recargos_5h,
    f.total_penalizaciones,
    f.total_general
FROM clientes c
LEFT JOIN facturas f ON f.id_cliente = c.id_cliente;

-- Verificacion de vistas:
SELECT id_viaje, estado_viaje, cliente, origen, destino, placa_vehiculo, conductor
FROM vw_despacho_operaciones_scz
ORDER BY id_viaje;

SELECT cliente, numero_factura, estado_pago, total_general
FROM vw_resumen_facturacion_cliente
ORDER BY id_cliente, id_factura;
