-- ============================================================================
-- PROYECTO: TuCarga+ (Base de Datos I - Santa Cruz de la Sierra, Bolivia)
-- ARCHIVO: 02_datos_prueba.sql
-- MOTOR: PostgreSQL
-- NOTA: Incluye  3 vehiculos y contexto de Santa Cruz,
--       respetando todas las restricciones PK, FK, UNIQUE y CHECK de 01_ddl_postgresql.sql
-- ============================================================================

BEGIN;

-- 1. Clientes (NITs y empresas/obras en Santa Cruz de la Sierra)
INSERT INTO clientes (
    id_cliente, identificacion_fiscal, razon_social, telefono, correo,
    limite_credito, requiere_anticipo, activo
) VALUES
    (1, '1024859029', 'Constructora Equipetrol S.R.L.', '+591 3 3421890', 'compras@equipetrolscz.bo', 85000.00, FALSE, TRUE),
    (2, '2049183014', 'Desarrollos Norte Urubo S.A.', '+591 3 3567410', 'logistica@norteurubo.bo', 20000.00, TRUE, TRUE),
    (3, '3087412018', 'Obras Civiles Warnes y Montero Ltda.', '+591 7 2198430', 'operaciones@civileswarnes.bo', 45000.00, TRUE, TRUE);

-- 2. Direcciones en Santa Cruz de la Sierra y alrededores
INSERT INTO direcciones (
    id_direccion, id_cliente, alias_sitio, tipo_zona, calle_referencia,
    restricciones_acceso, latitud, longitud
) VALUES
    (1, 1, 'Deposito Parque Industrial SCZ', 'urbana', 'Av. Parque Industrial, Manzano 14, Santa Cruz de la Sierra', 'Ingreso de carga pesada de 07:00 a 19:00', -17.7345120, -63.1428910),
    (2, 1, 'Obra Condominio Las Palmas', 'urbana', 'Calle 4 Oeste, Barrio Las Palmas, entre 2do y 3er Anillo, SCZ', 'Calle angosta; prohibido ingreso de volquetas de gran porte tras las 18:00', -17.7921450, -63.1945120),
    (3, 2, 'Acopio Puente Mario Foianini (Urubo)', 'urbana', 'Av. Metropoli, acceso Puente Foianini lado Santa Cruz', 'Control de peso y guia de remision en porteria', -17.7568900, -63.2087400),
    (4, 2, 'Urbanizacion Colinas del Urubo', 'rural_retorno_vacio', 'Carretera a Porongo Km 6.5, zona Urubo, Santa Cruz', 'Tramo con pendiente y ripio; retorno sin carga garantizada', -17.8123400, -63.2654100),
    (5, 3, 'Planta de Aridos Carretera al Norte', 'rural_retorno_vacio', 'Carretera al Norte Km 28, Warnes, Santa Cruz', 'Uso obligatorio de casco y botines en zona de carga', -17.5234100, -63.1689200),
    (6, 3, 'Proyecto Vial Montero Norte', 'rural_retorno_vacio', 'Carretera al Norte Km 52, acceso a Montero, Santa Cruz', 'Horario restringido por trafico pesado y lluvias', -17.3456120, -63.2512300);

-- 3. Categorias de vehiculo (tarifas en Bs. / bolivianos)
INSERT INTO categorias_vehiculo (
    id_categoria, nombre, capacidad_max_ton, capacidad_max_m3,
    categoria_licencia_requerida, tarifa_km_urbana, tarifa_km_rural_ida_vuelta,
    km_minimo_facturable, recargo_mas_5h_monto, tarifa_hora_estadia,
    minutos_gracia_estadia
) VALUES
    (1, 'Camion Chata / Plataforma Mediana', 8.00, 18.00, 'C', 14.50, 18.00, 15.00, 120.00, 50.00, 45),
    (2, 'Volqueta Pesada', 16.00, 14.00, 'C', 19.00, 24.50, 20.00, 180.00, 75.00, 45);

-- 4. Vehiculos (EXACTAMENTE 3 VEHICULOS con placas bolivianas)
INSERT INTO vehiculos (
    id_vehiculo, id_categoria, placa, odometro_actual_km,
    limpieza_verificada, estado
) VALUES
    (1, 1, '4182-PGT', 48250.40, TRUE, 'disponible'),
    (2, 2, '2945-KLT', 76120.80, TRUE, 'en_transito'),
    (3, 2, '5319-RND', 61490.00, FALSE, 'mantenimiento');

-- 5. Conductores
INSERT INTO conductores (
    id_conductor, documento_identidad, nombre_completo, numero_licencia,
    categoria_licencia, vencimiento_licencia, horas_conduccion_acumuladas, estado
) VALUES
    (1, '6284910-SC', 'Marco Antonio Rojas Justiniano', 'LIC-SC-6284910', 'C', '2028-09-15', 3.50, 'activo'),
    (2, '5190342-SC', 'Limberth Quispe Mamani', 'LIC-SC-5190342', 'C', '2027-11-30', 6.00, 'activo'),
    (3, '7412890-SC', 'Diego Armando Hurtado Parada', 'LIC-SC-7412890', 'C', '2027-05-20', 0.00, 'activo');

-- 6. Tipos de material de construccion
INSERT INTO tipos_material (
    id_material, nombre, unidad_medida
) VALUES
    (1, 'Cemento Portland IP-40 (bolsa 50 kg)', 'bolsa'),
    (2, 'Fierro de construccion corrugado 12 mm', 'barra'),
    (3, 'Arena fina lavada de rio', 'm3'),
    (4, 'Ripio triturado para hormigon', 'm3');

-- 7. Facturas (montos en Bs.)
INSERT INTO facturas (
    id_factura, id_cliente, numero_factura, fecha_emision,
    subtotal_fletes, total_recargos_5h, total_penalizaciones,
    total_general, estado_pago
) VALUES
    (1, 1, 'FAC-SCZ-000101', '2026-11-28', 435.00, 0.00, 0.00, 435.00, 'pagada'),
    (2, 3, 'FAC-SCZ-000102', '2026-12-01', 2646.00, 180.00, 75.00, 2901.00, 'pendiente');

-- 8. Viajes (cubriendo estados, tarifas urbana/rural, anticipo, falso flete y backhaul)
INSERT INTO viajes (
    id_viaje, id_cliente, id_vehiculo, id_conductor,
    id_direccion_origen, id_direccion_destino, id_factura,
    id_viaje_anterior_backhaul, estado, tipo_tarifa_ruta,
    porcentaje_anticipo, anticipo_pagado, tarifa_km_aplicada,
    distancia_pactada_km, odometro_inicio, odometro_fin,
    fecha_hora_inicio_ruta, fecha_hora_fin_ruta,
    minutos_detencion_averia, fecha_hora_llegada_destino,
    fecha_hora_liberacion_vehiculo, minutos_estadia_excedente,
    monto_penalizacion_estadia, monto_falso_flete, subtotal_km,
    aplica_recargo_5h, monto_recargo_5h, total_viaje
) VALUES
    (
        1, 1, 1, 1,
        1, 2, 1,
        NULL, 'facturado', 'solo_ida',
        NULL, FALSE, 14.50,
        30.00, 48220.40, 48250.40,
        '2026-11-27 08:00:00', '2026-11-27 10:15:00',
        0, '2026-11-27 09:05:00',
        '2026-11-27 09:40:00', 0,
        0.00, 0.00, 435.00,
        FALSE, 0.00, 435.00
    ),
    (
        2, 3, 2, 2,
        5, 6, 2,
        NULL, 'facturado', 'ida_y_vuelta',
        50.00, TRUE, 24.50,
        108.00, 75960.80, 76072.80,
        '2026-11-30 06:30:00', '2026-11-30 12:15:00',
        25, '2026-11-30 08:45:00',
        '2026-11-30 10:20:00', 50,
        75.00, 0.00, 2646.00,
        TRUE, 180.00, 2901.00
    ),
    (
        3, 2, 2, 2,
        3, 4, NULL,
        NULL, 'en_transito', 'ida_y_vuelta',
        60.00, TRUE, 24.50,
        42.00, 76072.80, NULL,
        '2026-12-04 08:30:00', NULL,
        0, NULL,
        NULL, 0,
        0.00, 0.00, 1029.00,
        FALSE, 0.00, 1029.00
    ),
    (
        4, 2, 1, 1,
        4, 1, NULL,
        3, 'programado', 'solo_ida',
        50.00, TRUE, 14.50,
        38.00, NULL, NULL,
        NULL, NULL,
        0, NULL,
        NULL, 0,
        0.00, 0.00, 551.00,
        FALSE, 0.00, 551.00
    ),
    (
        5, 3, 3, 3,
        5, 6, NULL,
        NULL, 'falso_flete', 'ida_y_vuelta',
        50.00, TRUE, 24.50,
        108.00, 61450.00, 61490.00,
        '2026-12-02 07:00:00', '2026-12-02 09:10:00',
        0, '2026-12-02 08:15:00',
        '2026-12-02 08:30:00', 0,
        0.00, 450.00, 0.00,
        FALSE, 0.00, 450.00
    );

-- 9. Detalle de carga por viaje
INSERT INTO detalle_carga_viaje (
    id_detalle, id_viaje, id_material, cantidad,
    peso_toneladas, volumen_m3, observaciones
) VALUES
    (1, 1, 1, 120.00, 6.00, 7.20, '120 bolsas de cemento en pallets'),
    (2, 1, 2, 80.00, 1.50, 2.10, 'Barras de 12 mm amarradas'),
    (3, 2, 4, 10.00, 14.50, 10.00, 'Ripio triturado para base vial'),
    (4, 3, 3, 9.50, 13.80, 9.50, 'Arena fina lavada hacia zona Urubo');

-- 10. Incidentes en ruta
INSERT INTO incidentes_viaje (
    id_incidente, id_viaje, tipo_incidente, fecha_hora_inicio,
    fecha_hora_resolucion, descripcion
) VALUES
    (1, 2, 'averia_mecanica', '2026-11-30 07:40:00', '2026-11-30 08:05:00', 'Ajuste de manguera de aire en freno de remolque en Carretera al Norte'),
    (2, 5, 'acceso_bloqueado', '2026-12-02 08:15:00', '2026-12-02 08:30:00', 'Obra sin recepcion habilitada ni material listo para cargar; se registra falso flete');

-- 11. Evidencias de entrega POD
INSERT INTO evidencias_entrega_pod (
    id_evidencia, id_viaje, url_foto_guia_sellada, url_foto_descarga_obra,
    nombre_receptor_obra, documento_receptor, fecha_hora_registro,
    latitud_gps, longitud_gps
) VALUES
    (1, 1, 'https://evidencias.tucarga.bo/pod/viaje_001_guia.jpg', 'https://evidencias.tucarga.bo/pod/viaje_001_obra.jpg', 'Carlos Mendoza Terceros', '4891203-SC', '2026-11-27 09:38:00', -17.7921500, -63.1945000),
    (2, 2, 'https://evidencias.tucarga.bo/pod/viaje_002_guia.jpg', 'https://evidencias.tucarga.bo/pod/viaje_002_obra.jpg', 'Rosario Vargas Ayala', '3918472-SC', '2026-11-30 10:18:00', -17.3456200, -63.2512100);

-- 12. Checklist de retorno de vehiculos
INSERT INTO checklist_retorno_vehiculo (
    id_checklist, id_viaje, id_vehiculo, tolva_limpia,
    sin_danos_maquinaria_cliente, observaciones_retorno, fecha_hora_inspeccion
) VALUES
    (1, 1, 1, TRUE, TRUE, 'Unidad retorno limpia y sin novedades en obra Las Palmas', '2026-11-27 10:20:00'),
    (2, 2, 2, TRUE, TRUE, 'Descarga completa en Montero; unidad lista para siguiente asignacion', '2026-11-30 12:25:00');

COMMIT;
