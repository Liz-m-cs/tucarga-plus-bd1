-- ============================================================================
-- PROYECTO: TuCarga+ (Base de Datos I - Santa Cruz de la Sierra, Bolivia)
-- ARCHIVO: 02_datos_prueba.sql
-- MOTOR: PostgreSQL
-- NOTA: Incluye 3 vehiculos, 15+ filas en tablas
--       principales y casos limite.
-- ============================================================================

BEGIN;

-- 1. Clientes (NITs y empresas/obras en Santa Cruz de la Sierra + casos limite)
INSERT INTO clientes (
    id_cliente, identificacion_fiscal, razon_social, telefono, correo,
    limite_credito, requiere_anticipo, activo
) VALUES
    (1, '1024859029', 'Constructora Equipetrol S.R.L.', '+591 3 3421890', 'compras@equipetrolscz.bo', 85000.00, FALSE, TRUE),
    (2, '2049183014', 'Desarrollos Norte Urubo S.A.', '+591 3 3567410', 'logistica@norteurubo.bo', 20000.00, TRUE, TRUE),
    (3, '3087412018', 'Obras Civiles Warnes y Montero Ltda.', '+591 7 2198430', 'operaciones@civileswarnes.bo', 45000.00, TRUE, TRUE),
    (4, '4192837011', 'Hormigones y Aridos Cotoca S.R.L.', '+591 3 3882140', 'despachos@aridoscotoca.bo', 35000.00, TRUE, TRUE),
    (5, '5291048019', 'Inmobiliaria Sirari Norte S.A.', '+591 7 6041122', 'obras@sirarinorte.bo', 15000.00, TRUE, TRUE),
    (6, '6394812015', 'Constructora Nuevo Sur SCZ S.R.L.', '+591 3 3519088', 'finanzas@nuevosurscz.bo', 0.00, TRUE, FALSE);

-- 2. Direcciones en Santa Cruz de la Sierra y alrededores (16 filas)
INSERT INTO direcciones (
    id_direccion, id_cliente, alias_sitio, tipo_zona, calle_referencia,
    restricciones_acceso, latitud, longitud
) VALUES
    (1, 1, 'Deposito Parque Industrial SCZ', 'urbana', 'Av. Parque Industrial, Manzano 14, Santa Cruz de la Sierra', 'Ingreso de carga pesada de 07:00 a 19:00', -17.7345120, -63.1428910),
    (2, 1, 'Obra Condominio Las Palmas', 'urbana', 'Calle 4 Oeste, Barrio Las Palmas, entre 2do y 3er Anillo, SCZ', 'Calle angosta; prohibido ingreso de volquetas de gran porte tras las 18:00', -17.7921450, -63.1945120),
    (3, 2, 'Acopio Puente Mario Foianini (Urubo)', 'urbana', 'Av. Metropoli, acceso Puente Foianini lado Santa Cruz', 'Control de peso y guia de remision en porteria', -17.7568900, -63.2087400),
    (4, 2, 'Urbanizacion Colinas del Urubo', 'rural_retorno_vacio', 'Carretera a Porongo Km 6.5, zona Urubo, Santa Cruz', 'Tramo con pendiente y ripio; retorno sin carga garantizada', -17.8123400, -63.2654100),
    (5, 3, 'Planta de Aridos Carretera al Norte', 'rural_retorno_vacio', 'Carretera al Norte Km 28, Warnes, Santa Cruz', 'Uso obligatorio de casco y botines en zona de carga', -17.5234100, -63.1689200),
    (6, 3, 'Proyecto Vial Montero Norte', 'rural_retorno_vacio', 'Carretera al Norte Km 52, acceso a Montero, Santa Cruz', 'Horario restringido por trafico pesado y lluvias', -17.3456120, -63.2512300),
    (7, 1, 'Torre Empresarial Equipetrol', 'urbana', 'Av. San Martin, 4to Anillo, Equipetrol Norte, SCZ', 'Descarga en horario matinal de 07:30 a 11:30', -17.7684210, -63.1978450),
    (8, 1, 'Planta Acopio 4to Anillo Sur', 'urbana', 'Av. Santos Dumont y 4to Anillo, Zona Sur, SCZ', 'Porteria habilitada con balanza de ingreso', -17.8156200, -63.1765400),
    (9, 2, 'Condominio Las Lomas del Urubo', 'rural_retorno_vacio', 'Av. Principal Urubo Km 4, sector Porongo, Santa Cruz', 'Acceso restringido a vehiculos con permiso de obra', -17.7894100, -63.2412900),
    (10, 2, 'Mirador del Rio Pirai Urubo', 'rural_retorno_vacio', 'Camino a Porongo Km 9, Santa Cruz', 'Tramo sujeto a lluvias y barro en epoca humeda', -17.8345100, -63.2891200),
    (11, 3, 'Parque Industrial Warnes (PIW)', 'rural_retorno_vacio', 'Carretera al Norte Km 29, Parque Industrial Warnes, SCZ', 'Ingreso por garita principal de parque industrial', -17.5112300, -63.1623400),
    (12, 3, 'Ampliacion Puente Guabira Montero', 'rural_retorno_vacio', 'Carretera al Norte Km 56, Guabira / Montero, SCZ', 'Espacio de maniobra amplio; control de ingreso', -17.2987600, -63.2610900),
    (13, 4, 'Cantera Cotoca Carretera Este', 'rural_retorno_vacio', 'Carretera Bioceanica Km 18, Cotoca, Santa Cruz', 'Salida de ripio y arena; control de humedad', -17.7612300, -63.0123400),
    (14, 4, 'Obra Av. Virgen de Cotoca', 'urbana', 'Av. Virgen de Cotoca, entre 5to y 6to Anillo, SCZ', 'Descarga solo con senalizacion vial visible', -17.7789200, -63.1356700),
    (15, 5, 'Obra Condominio Sirari', 'urbana', 'Calle Los Gomeros, Barrio Sirari, SCZ', 'Restriccion de horario nocturno por zona residencial', -17.7623100, -63.1889100),
    (16, 6, 'Deposito Nuevo Sur SCZ', 'urbana', 'Av. Doble Via a La Guardia Km 7, Santa Cruz', 'Direccion sin viajes activos ni facturados', -17.8391200, -63.2245100);

-- 3. Categorias de vehiculo (tarifas en Bs. / bolivianos)
INSERT INTO categorias_vehiculo (
    id_categoria, nombre, capacidad_max_ton, capacidad_max_m3,
    categoria_licencia_requerida, tarifa_km_urbana, tarifa_km_rural_ida_vuelta,
    km_minimo_facturable, recargo_mas_4h_monto, tarifa_hora_estadia,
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
    (3, '7412890-SC', 'Diego Armando Hurtado Parada', 'LIC-SC-7412890', 'C', '2027-05-20', 0.00, 'activo'),
    (4, '8391024-SC', 'Ronald Velasco Cuellar', 'LIC-SC-8391024', 'C', '2026-06-30', 0.00, 'inactivo');

-- 6. Tipos de material de construccion (incluye material sin stock/sin uso)
INSERT INTO tipos_material (
    id_material, nombre, unidad_medida
) VALUES
    (1, 'Cemento Portland IP-40 (bolsa 50 kg)', 'bolsa'),
    (2, 'Fierro de construccion corrugado 12 mm', 'barra'),
    (3, 'Arena fina lavada de rio', 'm3'),
    (4, 'Ripio triturado para hormigon', 'm3'),
    (5, 'Ladrillo ceramico de 6 huecos', 'millar'),
    (6, 'Cal hidratada para construccion (sin stock)', 'bolsa');

-- 7. Facturas (montos en Bs., incluyendo factura anulada)
INSERT INTO facturas (
    id_factura, id_cliente, numero_factura, fecha_emision,
    subtotal_fletes, total_recargos_4h, total_penalizaciones,
    total_general, estado_pago
) VALUES
    (1, 1, 'FAC-SCZ-000101', '2026-11-28', 435.00, 0.00, 0.00, 435.00, 'pagada'),
    (2, 3, 'FAC-SCZ-000102', '2026-12-01', 2646.00, 180.00, 75.00, 2901.00, 'pendiente'),
    (3, 2, 'FAC-SCZ-000103', '2026-12-02', 1029.00, 0.00, 0.00, 1029.00, 'pendiente'),
    (4, 4, 'FAC-SCZ-000104', '2026-12-03', 882.00, 0.00, 0.00, 882.00, 'pagada'),
    (5, 5, 'FAC-SCZ-000105', '2026-12-03', 319.00, 0.00, 0.00, 319.00, 'anulada');

-- 8. Viajes (15 filas manteniendo los 5 viajes iniciales y agregando operativos)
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
    aplica_recargo_4h, monto_recargo_4h, total_viaje
) VALUES
    (1, 1, 1, 1, 1, 2, 1, NULL, 'facturado', 'solo_ida', NULL, FALSE, 14.50, 30.00, 48220.40, 48250.40, '2026-11-27 08:00:00', '2026-11-27 10:15:00', 0, '2026-11-27 09:05:00', '2026-11-27 09:40:00', 0, 0.00, 0.00, 435.00, FALSE, 0.00, 435.00),
    (2, 3, 2, 2, 5, 6, 2, NULL, 'facturado', 'ida_y_vuelta', 50.00, TRUE, 24.50, 108.00, 75960.80, 76072.80, '2026-11-30 06:30:00', '2026-11-30 12:15:00', 25, '2026-11-30 08:45:00', '2026-11-30 10:20:00', 50, 75.00, 0.00, 2646.00, TRUE, 180.00, 2901.00),
    (3, 2, 2, 2, 3, 4, 3, NULL, 'en_transito', 'ida_y_vuelta', 60.00, TRUE, 24.50, 42.00, 76072.80, NULL, '2026-12-04 08:30:00', NULL, 0, NULL, NULL, 0, 0.00, 0.00, 1029.00, FALSE, 0.00, 1029.00),
    (4, 2, 1, 1, 4, 1, NULL, 3, 'programado', 'solo_ida', 50.00, TRUE, 14.50, 38.00, NULL, NULL, NULL, NULL, 0, NULL, NULL, 0, 0.00, 0.00, 551.00, FALSE, 0.00, 551.00),
    (5, 3, 3, 3, 5, 6, NULL, NULL, 'falso_flete', 'ida_y_vuelta', 50.00, TRUE, 24.50, 108.00, 61450.00, 61490.00, '2026-12-02 07:00:00', '2026-12-02 09:10:00', 0, '2026-12-02 08:15:00', '2026-12-02 08:30:00', 0, 0.00, 450.00, 0.00, FALSE, 0.00, 450.00),
    (6, 4, 2, 2, 13, 14, 4, NULL, 'facturado', 'ida_y_vuelta', 60.00, TRUE, 24.50, 36.00, 76114.80, 76150.80, '2026-12-01 07:30:00', '2026-12-01 09:50:00', 0, '2026-12-01 08:25:00', '2026-12-01 09:00:00', 0, 0.00, 0.00, 882.00, FALSE, 0.00, 882.00),
    (7, 5, 1, 1, 1, 15, 5, NULL, 'entregado', 'solo_ida', 50.00, TRUE, 14.50, 22.00, 48250.40, 48272.40, '2026-12-01 09:00:00', '2026-12-01 10:45:00', 0, '2026-12-01 09:45:00', '2026-12-01 10:15:00', 0, 0.00, 0.00, 319.00, FALSE, 0.00, 319.00),
    (8, 3, 2, 2, 5, 11, NULL, NULL, 'entregado', 'ida_y_vuelta', 50.00, TRUE, 24.50, 18.00, 76150.80, 76168.80, '2026-12-02 07:00:00', '2026-12-02 08:30:00', 0, '2026-12-02 07:35:00', '2026-12-02 08:00:00', 0, 0.00, 0.00, 441.00, FALSE, 0.00, 441.00),
    (9, 1, 1, 1, 7, 8, NULL, NULL, 'entregado', 'solo_ida', NULL, FALSE, 14.50, 16.00, 48272.40, 48288.40, '2026-12-02 10:00:00', '2026-12-02 11:20:00', 0, '2026-12-02 10:35:00', '2026-12-02 11:00:00', 0, 0.00, 0.00, 232.00, FALSE, 0.00, 232.00),
    (10, 4, 1, 3, 8, 14, NULL, NULL, 'entregado', 'solo_ida', 50.00, TRUE, 14.50, 18.00, 48288.40, 48306.40, '2026-12-02 12:00:00', '2026-12-02 13:30:00', 0, '2026-12-02 12:40:00', '2026-12-02 13:05:00', 0, 0.00, 0.00, 261.00, FALSE, 0.00, 261.00),
    (11, 3, 3, 3, 11, 12, NULL, NULL, 'entregado', 'ida_y_vuelta', 70.00, TRUE, 24.50, 64.00, 61490.00, 61554.00, '2026-12-03 06:45:00', '2026-12-03 10:15:00', 0, '2026-12-03 08:20:00', '2026-12-03 08:50:00', 0, 0.00, 0.00, 1568.00, FALSE, 0.00, 1568.00),
    (12, 2, 1, 1, 9, 10, NULL, NULL, 'programado', 'ida_y_vuelta', 50.00, TRUE, 18.00, 28.00, NULL, NULL, NULL, NULL, 0, NULL, NULL, 0, 0.00, 0.00, 504.00, FALSE, 0.00, 504.00),
    (13, 1, 1, 1, 1, 7, NULL, NULL, 'cotizado', 'solo_ida', NULL, FALSE, 14.50, 15.00, NULL, NULL, NULL, NULL, 0, NULL, NULL, 0, 0.00, 0.00, 217.50, FALSE, 0.00, 217.50),
    (14, 5, 1, 1, 8, 15, NULL, NULL, 'cancelado', 'solo_ida', 50.00, FALSE, 14.50, 19.00, NULL, NULL, NULL, NULL, 0, NULL, NULL, 0, 0.00, 0.00, 0.00, FALSE, 0.00, 0.00),
    (15, 4, 2, 2, 13, 10, NULL, NULL, 'cotizado', 'ida_y_vuelta', 50.00, FALSE, 24.50, 54.00, NULL, NULL, NULL, NULL, 0, NULL, NULL, 0, 0.00, 0.00, 1323.00, FALSE, 0.00, 1323.00);

-- 9. Detalle de carga por viaje (15 filas)
INSERT INTO detalle_carga_viaje (
    id_detalle, id_viaje, id_material, cantidad,
    peso_toneladas, volumen_m3, observaciones
) VALUES
    (1, 1, 1, 120.00, 6.00, 7.20, '120 bolsas de cemento en pallets'),
    (2, 1, 2, 80.00, 1.50, 2.10, 'Barras de 12 mm amarradas'),
    (3, 2, 4, 10.00, 14.50, 10.00, 'Ripio triturado para base vial'),
    (4, 3, 3, 9.50, 13.80, 9.50, 'Arena fina lavada hacia zona Urubo'),
    (5, 5, 4, 8.00, 11.50, 8.00, 'Ripio cotizado en falso flete'),
    (6, 6, 4, 8.50, 12.20, 8.50, 'Ripio de cantera Cotoca'),
    (7, 7, 2, 150.00, 2.80, 3.50, 'Fierro corrugado 12 mm para Sirari'),
    (8, 8, 3, 7.50, 10.80, 7.50, 'Arena fina para obra en Warnes'),
    (9, 9, 1, 70.00, 3.50, 4.20, 'Cemento IP-40 despacho 4to Anillo Sur'),
    (10, 10, 5, 3.00, 5.40, 6.20, '3 millares de ladrillo ceramico 6 huecos'),
    (11, 11, 4, 10.50, 15.00, 10.50, 'Ripio triturado para puente Guabira'),
    (12, 12, 3, 6.00, 8.70, 6.00, 'Arena fina programada hacia Urubo'),
    (13, 13, 1, 50.00, 2.50, 3.00, '50 bolsas de cemento cotizadas'),
    (14, 14, 2, 40.00, 0.80, 1.00, 'Fierro en viaje cancelado'),
    (15, 15, 3, 8.00, 11.60, 8.00, 'Arena fina cotizada hacia zona Urubo');

-- 10. Incidentes en ruta
INSERT INTO incidentes_viaje (
    id_incidente, id_viaje, tipo_incidente, fecha_hora_inicio,
    fecha_hora_resolucion, descripcion
) VALUES
    (1, 2, 'averia_mecanica', '2026-11-30 07:40:00', '2026-11-30 08:05:00', 'Ajuste de manguera de aire en freno de remolque en Carretera al Norte'),
    (2, 5, 'acceso_bloqueado', '2026-12-02 08:15:00', '2026-12-02 08:30:00', 'Obra sin recepcion habilitada ni material listo para cargar; se registra falso flete'),
    (3, 1, 'desvio_ruta', '2026-11-27 08:25:00', '2026-11-27 08:45:00', 'Desvio por obra vial urbana en Santa Cruz');

-- 11. Evidencias de entrega POD
INSERT INTO evidencias_entrega_pod (
    id_evidencia, id_viaje, url_foto_guia_sellada, url_foto_descarga_obra,
    nombre_receptor_obra, documento_receptor, fecha_hora_registro,
    latitud_gps, longitud_gps
) VALUES
    (1, 1, 'https://evidencias.tucarga.bo/pod/viaje_001_guia.jpg', 'https://evidencias.tucarga.bo/pod/viaje_001_obra.jpg', 'Carlos Mendoza Terceros', '4891203-SC', '2026-11-27 09:38:00', -17.7921500, -63.1945000),
    (2, 2, 'https://evidencias.tucarga.bo/pod/viaje_002_guia.jpg', 'https://evidencias.tucarga.bo/pod/viaje_002_obra.jpg', 'Rosario Vargas Ayala', '3918472-SC', '2026-11-30 10:18:00', -17.3456200, -63.2512100),
    (3, 6, 'https://evidencias.tucarga.bo/pod/viaje_006_guia.jpg', 'https://evidencias.tucarga.bo/pod/viaje_006_obra.jpg', 'Marcelo Torrico Paz', '4401298-SC', '2026-12-01 08:58:00', -17.7789100, -63.1356600),
    (4, 7, 'https://evidencias.tucarga.bo/pod/viaje_007_guia.jpg', NULL, 'Paola Gutierrez Roca', '5982341-SC', '2026-12-01 10:12:00', -17.7623000, -63.1889000),
    (5, 8, 'https://evidencias.tucarga.bo/pod/viaje_008_guia.jpg', 'https://evidencias.tucarga.bo/pod/viaje_008_obra.jpg', 'Fernando Salvatierra', '4712093-SC', '2026-12-02 07:58:00', -17.5112200, -63.1623300);

-- 12. Checklist de retorno de vehiculos
INSERT INTO checklist_retorno_vehiculo (
    id_checklist, id_viaje, id_vehiculo, tolva_limpia,
    sin_danos_maquinaria_cliente, observaciones_retorno, fecha_hora_inspeccion
) VALUES
    (1, 1, 1, TRUE, TRUE, 'Unidad retorno limpia y sin novedades en obra Las Palmas', '2026-11-27 10:20:00'),
    (2, 2, 2, TRUE, TRUE, 'Descarga completa en Montero; unidad lista para siguiente asignacion', '2026-11-30 12:25:00'),
    (3, 5, 3, FALSE, TRUE, 'Falso flete en Carretera al Norte; ingreso a mantenimiento', '2026-12-02 09:20:00'),
    (4, 6, 2, TRUE, TRUE, 'Tolva limpia tras descarga en Av. Virgen de Cotoca', '2026-12-01 09:58:00'),
    (5, 7, 1, TRUE, TRUE, 'Entrega en Sirari verificada sin incidentes', '2026-12-01 10:52:00');

COMMIT;
