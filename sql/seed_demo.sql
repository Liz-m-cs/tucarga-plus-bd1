-- ============================================================================
-- PROYECTO: TuCarga+ (Base de Datos I)
-- ARCHIVO: sql/seed_demo.sql
-- DESCRIPCION: Datos de prueba realistas compatibles con DDL.sql (PostgreSQL)
-- ============================================================================

INSERT INTO clientes (id_cliente, identificacion_fiscal, razon_social, telefono, correo, limite_credito, requiere_anticipo, activo) VALUES
(1, '20601234561', 'Constructora Horizonte Andino S.A.C.', '+51 984 112 200', 'logistica@horizonteandino.pe', 85000.00, TRUE, TRUE),
(2, '20548899112', 'Inmobiliaria Pacífico Sur S.A.', '+51 987 440 310', 'compras@pacificosur.pe', 120000.00, FALSE, TRUE),
(3, '20609988773', 'Vialidad y Obras del Norte E.I.R.L.', '+51 945 771 905', 'despachos@vialidadnorte.pe', 42000.00, TRUE, TRUE),
(4, '20491122334', 'Prefabricados & Agregados del Centro S.A.C.', '+51 961 330 882', 'operaciones@prefacentro.pe', 15000.00, TRUE, FALSE);

INSERT INTO direcciones (id_direccion, id_cliente, alias_sitio, tipo_zona, calle_referencia, restricciones_acceso, latitud, longitud) VALUES
(1, 1, 'Cantera Km 18 Panamericana', 'urbana', 'Av. Industrial Parcela 18, Lurín', 'Ingreso solo camiones con tolva limpia, horario 06:00-18:00', -12.2734500, -76.8691200),
(2, 1, 'Obra Residencial Miraflores', 'urbana', 'Calle Los Álamos 450, Miraflores', 'Altura máxima 3.8m en portón sur; descarga con vigía', -12.1191200, -77.0315400),
(3, 2, 'Planta Concreto Chilca', 'urbana', 'Carretera Panamericana Sur Km 62, Chilca', 'Control de pesaje obligatorio en garita 2', -12.5198700, -76.7372100),
(4, 2, 'Proyecto Puente Río Cañete', 'rural_retorno_vacio', 'Trocha Carrozable Sector San Luis Km 14', 'Vía afirmada, pendiente 9%, requiere doble tracción en lluvias', -13.0674500, -76.3521800),
(5, 3, 'Almacén Central Trujillo', 'urbana', 'Av. Nicolás de Piérola 1120, Trujillo', 'Sin restricciones nocturnas', -8.0987600, -79.0286100),
(6, 3, 'Campamento Minero Quiruvilca', 'rural_retorno_vacio', 'Carretera Sierra Norte Km 98, Quiruvilca', 'Altitud 4000 msnm, cadenas obligatorias en temporada húmeda', -7.9681100, -78.3164500);

INSERT INTO categorias_vehiculo (id_categoria, nombre, capacidad_max_ton, capacidad_max_m3, categoria_licencia_requerida, tarifa_km_urbana, tarifa_km_rural_ida_vuelta, km_minimo_facturable, recargo_mas_5h_monto, tarifa_hora_estadia, minutos_gracia_estadia) VALUES
(1, 'Volquete 15 m³', 22.00, 15.00, 'A-IIIb', 8.50, 12.20, 20.00, 180.00, 95.00, 45),
(2, 'Camión Plataforma 30T', 30.00, 42.00, 'A-IIIc', 10.80, 15.60, 25.00, 240.00, 120.00, 45),
(3, 'Furgón Ligero 8T', 8.00, 24.00, 'A-IIb', 5.90, 8.40, 15.00, 110.00, 65.00, 45);

INSERT INTO vehiculos (id_vehiculo, id_categoria, placa, odometro_actual_km, limpieza_verificada, estado) VALUES
(1, 1, 'B4K-812', 142580.50, TRUE, 'disponible'),
(2, 1, 'C9M-404', 198310.00, TRUE, 'en_transito'),
(3, 2, 'T2P-901', 87420.25, TRUE, 'disponible'),
(4, 2, 'F7L-119', 265100.00, FALSE, 'mantenimiento'),
(5, 3, 'A5R-330', 64120.00, TRUE, 'disponible');

INSERT INTO conductores (id_conductor, documento_identidad, nombre_completo, numero_licencia, categoria_licencia, vencimiento_licencia, horas_conduccion_acumuladas, estado) VALUES
(1, '44128901', 'Carlos Mendoza Quispe', 'Q44128901', 'A-IIIc', '2027-08-15', 38.50, 'activo'),
(2, '45901234', 'Luis Alberto Ramos Vargas', 'Q45901234', 'A-IIIb', '2027-03-20', 41.00, 'activo'),
(3, '47221980', 'Jorge Luis Huamán Paredes', 'Q47221980', 'A-IIb', '2026-12-28', 22.00, 'activo'),
(4, '41880512', 'Marco Antonio Silva Torres', 'Q41880512', 'A-IIIc', '2026-10-10', 12.00, 'suspendido');

INSERT INTO tipos_material (id_material, nombre, unidad_medida) VALUES
(1, 'Arena Fina Lavada', 'm3'),
(2, 'Piedra Chancada 1/2"', 'm3'),
(3, 'Cemento Portland Tipo I (42.5 kg)', 'bolsas'),
(4, 'Acero Corrugado 1/2"', 'varillas'),
(5, 'Afirmado Compactado', 'toneladas');

INSERT INTO facturas (id_factura, id_cliente, numero_factura, fecha_emision, subtotal_fletes, total_recargos_5h, total_penalizaciones, total_general, estado_pago) VALUES
(1, 1, 'F001-000142', '2026-11-18', 1120.00, 180.00, 95.00, 1395.00, 'pagada'),
(2, 2, 'F001-000143', '2026-11-25', 2280.00, 240.00, 0.00, 2520.00, 'pendiente');

INSERT INTO viajes (
    id_viaje, id_cliente, id_vehiculo, id_conductor, id_direccion_origen, id_direccion_destino,
    id_factura, id_viaje_anterior_backhaul, estado, tipo_tarifa_ruta, porcentaje_anticipo, anticipo_pagado,
    tarifa_km_aplicada, distancia_pactada_km, odometro_inicio, odometro_fin,
    fecha_hora_inicio_ruta, fecha_hora_fin_ruta, minutos_detencion_averia,
    fecha_hora_llegada_destino, fecha_hora_liberacion_vehiculo, minutos_estadia_excedente,
    monto_penalizacion_estadia, monto_falso_flete, subtotal_km, aplica_recargo_5h, monto_recargo_5h, total_viaje
) VALUES
(1, 1, 1, 2, 1, 2, 1, NULL, 'facturado', 'solo_ida', 60.00, TRUE,
 8.50, 32.00, 142516.00, 142548.50,
 '2026-11-16 07:30:00', '2026-11-16 13:15:00', 0,
 '2026-11-16 09:10:00', '2026-11-16 10:55:00', 60,
 95.00, 0.00, 1120.00, TRUE, 180.00, 1395.00),

(2, 2, 3, 1, 3, 4, 2, NULL, 'facturado', 'ida_y_vuelta', NULL, FALSE,
 15.60, 146.15, 87274.00, 87420.25,
 '2026-11-23 06:00:00', '2026-11-23 12:20:00', 35,
 '2026-11-23 09:05:00', '2026-11-23 09:40:00', 0,
 0.00, 0.00, 2280.00, TRUE, 240.00, 2520.00),

(3, 1, 1, 2, 1, 2, NULL, 1, 'entregado', 'solo_ida', 50.00, TRUE,
 8.50, 32.00, 142548.50, 142580.50,
 '2026-11-29 08:00:00', '2026-11-29 11:30:00', 0,
 '2026-11-29 09:20:00', '2026-11-29 10:25:00', 20,
 31.67, 0.00, 272.00, FALSE, 0.00, 303.67),

(4, 3, 2, 1, 5, 6, NULL, NULL, 'en_transito', 'ida_y_vuelta', 70.00, TRUE,
 12.20, 135.00, 198310.00, NULL,
 '2026-12-01 06:15:00', NULL, 25,
 NULL, NULL, 0,
 0.00, 0.00, 1647.00, FALSE, 0.00, 1647.00),

(5, 2, 5, 3, 3, 2, NULL, NULL, 'programado', 'solo_ida', NULL, FALSE,
 5.90, 48.00, NULL, NULL,
 NULL, NULL, 0,
 NULL, NULL, 0,
 0.00, 0.00, 283.20, FALSE, 0.00, 283.20),

(6, 3, 5, 3, 5, 1, NULL, NULL, 'cotizado', 'solo_ida', 50.00, FALSE,
 5.90, 22.00, NULL, NULL,
 NULL, NULL, 0,
 NULL, NULL, 0,
 0.00, 0.00, 129.80, FALSE, 0.00, 129.80);

INSERT INTO detalle_carga_viaje (id_detalle, id_viaje, id_material, cantidad, peso_toneladas, volumen_m3, observaciones) VALUES
(1, 1, 1, 12.00, 18.00, 12.00, 'Arena seca cubierta con lona'),
(2, 2, 4, 420.00, 21.50, 14.00, 'Paquetes amarrados en 6 atados'),
(3, 2, 3, 180.00, 7.65, 8.50, 'Pallets plastificados impermeables'),
(4, 3, 2, 14.00, 20.30, 14.00, 'Piedra chancada lavada'),
(5, 4, 5, 19.50, 19.50, 13.00, 'Afirmado para tramo sierra'),
(6, 5, 3, 150.00, 6.38, 7.20, 'Entrega programada turno mañana');

INSERT INTO incidentes_viaje (id_incidente, id_viaje, tipo_incidente, fecha_hora_inicio, fecha_hora_resolucion, descripcion) VALUES
(1, 2, 'averia_mecanica', '2026-11-23 07:45:00', '2026-11-23 08:20:00', 'Reajuste de manguera neumática de frenos en Km 45; 35 min descontados de ruta.'),
(2, 4, 'acceso_bloqueado', '2026-12-01 09:10:00', NULL, 'Deslizamiento menor en acceso Km 84; esperando limpieza de maquinaria vial.');

INSERT INTO evidencias_entrega_pod (id_evidencia, id_viaje, url_foto_guia_sellada, url_foto_descarga_obra, nombre_receptor_obra, documento_receptor, fecha_hora_registro, latitud_gps, longitud_gps) VALUES
(1, 1, 'https://storage.tucargaplus.local/pod/viaje1_guia.jpg', 'https://storage.tucargaplus.local/pod/viaje1_descarga.jpg', 'Ing. Valeria Soto Campos', '42991023', '2026-11-16 10:52:00', -12.1191200, -77.0315400),
(2, 2, 'https://storage.tucargaplus.local/pod/viaje2_guia.jpg', 'https://storage.tucargaplus.local/pod/viaje2_descarga.jpg', 'Sup. Roberto Chávez', '40112233', '2026-11-23 09:38:00', -13.0674500, -76.3521800),
(3, 3, 'https://storage.tucargaplus.local/pod/viaje3_guia.jpg', NULL, 'Arq. Sofía Paredes', '46118899', '2026-11-29 10:22:00', -12.1191300, -77.0315000);

INSERT INTO checklist_retorno_vehiculo (id_checklist, id_viaje, id_vehiculo, tolva_limpia, sin_danos_maquinaria_cliente, observaciones_retorno, fecha_hora_inspeccion) VALUES
(1, 1, 1, TRUE, TRUE, 'Retorno sin novedades, tolva lavada en base.', '2026-11-16 13:20:00'),
(2, 2, 3, TRUE, TRUE, 'Plataforma inspeccionada, estrobos completos.', '2026-11-23 12:30:00'),
(3, 3, 1, TRUE, TRUE, 'Listo para siguiente despacho.', '2026-11-29 11:40:00');
