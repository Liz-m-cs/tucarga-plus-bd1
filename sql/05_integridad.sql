-- ============================================================================
-- PROYECTO: TuCarga+ (Base de Datos I - Santa Cruz de la Sierra, Bolivia)
-- ARCHIVO: 05_integridad.sql
-- MOTOR: PostgreSQL
-- NOTA: Pruebas intencionales de violacion de integridad (FK inexistente,
--       CHECK violado, UNIQUE duplicado y auto-backhaul / orden de fechas)
--       para verificar que PostgreSQL rechaza datos invalidos.
-- ============================================================================

-- 1. FK inexistente: intentar registrar una direccion para un cliente inexistente (id_cliente = 999)
INSERT INTO direcciones (
    id_direccion, id_cliente, alias_sitio, tipo_zona, calle_referencia,
    restricciones_acceso, latitud, longitud
) VALUES (
    901, 999, 'Obra Inexistente SCZ', 'urbana', 'Av. Roca y Coronado, SCZ',
    'Sin restricciones', -17.7830000, -63.1820000
);

-- 2. CHECK violado: intentar registrar un porcentaje de anticipo fuera del rango 50..100 (ej. 25%)
INSERT INTO viajes (
    id_viaje, id_cliente, id_vehiculo, id_conductor,
    id_direccion_origen, id_direccion_destino, id_factura,
    id_viaje_anterior_backhaul, estado, tipo_tarifa_ruta,
    porcentaje_anticipo, anticipo_pagado, tarifa_km_aplicada,
    distancia_pactada_km, subtotal_km, total_viaje
) VALUES (
    902, 1, 1, 1,
    1, 2, NULL,
    NULL, 'cotizado', 'solo_ida',
    25.00, FALSE, 14.50,
    20.00, 290.00, 290.00
);

-- 3. UNIQUE duplicado: intentar registrar un vehiculo con una placa ya existente ('4182-PGT')
INSERT INTO vehiculos (
    id_vehiculo, id_categoria, placa, odometro_actual_km,
    limpieza_verificada, estado
) VALUES (
    903, 1, '4182-PGT', 12000.00,
    TRUE, 'disponible'
);

-- 4. CHECK violado (extra): intentar encadenar un viaje como su propio backhaul
INSERT INTO viajes (
    id_viaje, id_cliente, id_vehiculo, id_conductor,
    id_direccion_origen, id_direccion_destino, id_factura,
    id_viaje_anterior_backhaul, estado, tipo_tarifa_ruta,
    porcentaje_anticipo, anticipo_pagado, tarifa_km_aplicada,
    distancia_pactada_km, subtotal_km, total_viaje
) VALUES (
    904, 1, 1, 1,
    1, 2, NULL,
    904, 'cotizado', 'solo_ida',
    50.00, TRUE, 14.50,
    20.00, 290.00, 290.00
);
