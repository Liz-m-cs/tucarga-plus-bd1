-- ============================================================================
-- PROYECTO: TuCarga+ (Base de Datos I)
-- ARCHIVO: 01_ddl_postgresql.sql
-- MOTOR: PostgreSQL
-- ============================================================================

DROP TABLE IF EXISTS checklist_retorno_vehiculo CASCADE;
DROP TABLE IF EXISTS evidencias_entrega_pod CASCADE;
DROP TABLE IF EXISTS incidentes_viaje CASCADE;
DROP TABLE IF EXISTS detalle_carga_viaje CASCADE;
DROP TABLE IF EXISTS viajes CASCADE;
DROP TABLE IF EXISTS facturas CASCADE;
DROP TABLE IF EXISTS tipos_material CASCADE;
DROP TABLE IF EXISTS conductores CASCADE;
DROP TABLE IF EXISTS vehiculos CASCADE;
DROP TABLE IF EXISTS categorias_vehiculo CASCADE;
DROP TABLE IF EXISTS direcciones CASCADE;
DROP TABLE IF EXISTS clientes CASCADE;

CREATE TABLE clientes (
    id_cliente INT PRIMARY KEY,
    identificacion_fiscal VARCHAR(20) UNIQUE NOT NULL,
    razon_social VARCHAR(150) NOT NULL,
    telefono VARCHAR(20) NOT NULL,
    correo VARCHAR(100),
    limite_credito DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (limite_credito >= 0),
    requiere_anticipo BOOLEAN NOT NULL DEFAULT TRUE,
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE direcciones (
    id_direccion INT PRIMARY KEY,
    id_cliente INT NOT NULL,
    alias_sitio VARCHAR(100) NOT NULL,
    tipo_zona VARCHAR(20) NOT NULL CHECK (tipo_zona IN ('urbana', 'rural_retorno_vacio')),
    calle_referencia VARCHAR(255) NOT NULL,
    restricciones_acceso TEXT,
    latitud DECIMAL(10,7) CHECK (latitud BETWEEN -90 AND 90),
    longitud DECIMAL(10,7) CHECK (longitud BETWEEN -180 AND 180),
    CONSTRAINT fk_direcciones_cliente
        FOREIGN KEY (id_cliente) REFERENCES clientes(id_cliente) ON DELETE RESTRICT
);

CREATE TABLE categorias_vehiculo (
    id_categoria INT PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL UNIQUE,
    capacidad_max_ton DECIMAL(8,2) NOT NULL CHECK (capacidad_max_ton > 0),
    capacidad_max_m3 DECIMAL(8,2) NOT NULL CHECK (capacidad_max_m3 > 0),
    categoria_licencia_requerida VARCHAR(10) NOT NULL,
    tarifa_km_urbana DECIMAL(10,2) NOT NULL CHECK (tarifa_km_urbana > 0),
    tarifa_km_rural_ida_vuelta DECIMAL(10,2) NOT NULL CHECK (tarifa_km_rural_ida_vuelta > 0),
    km_minimo_facturable DECIMAL(8,2) NOT NULL CHECK (km_minimo_facturable >= 0),
    recargo_mas_5h_monto DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (recargo_mas_5h_monto >= 0),
    tarifa_hora_estadia DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (tarifa_hora_estadia >= 0),
    minutos_gracia_estadia INT NOT NULL DEFAULT 45 CHECK (minutos_gracia_estadia >= 0)
);

CREATE TABLE vehiculos (
    id_vehiculo INT PRIMARY KEY,
    id_categoria INT NOT NULL,
    placa VARCHAR(15) UNIQUE NOT NULL,
    odometro_actual_km DECIMAL(12,2) NOT NULL CHECK (odometro_actual_km >= 0),
    limpieza_verificada BOOLEAN NOT NULL DEFAULT TRUE,
    estado VARCHAR(25) NOT NULL CHECK (estado IN ('disponible', 'en_transito', 'mantenimiento', 'fuera_servicio')),
    CONSTRAINT fk_vehiculos_categoria
        FOREIGN KEY (id_categoria) REFERENCES categorias_vehiculo(id_categoria) ON DELETE RESTRICT
);

CREATE TABLE conductores (
    id_conductor INT PRIMARY KEY,
    documento_identidad VARCHAR(20) UNIQUE NOT NULL,
    nombre_completo VARCHAR(150) NOT NULL,
    numero_licencia VARCHAR(30) UNIQUE NOT NULL,
    categoria_licencia VARCHAR(10) NOT NULL,
    vencimiento_licencia DATE NOT NULL,
    horas_conduccion_acumuladas DECIMAL(5,2) NOT NULL DEFAULT 0 CHECK (horas_conduccion_acumuladas >= 0),
    estado VARCHAR(20) NOT NULL CHECK (estado IN ('activo', 'suspendido', 'inactivo'))
);

CREATE TABLE tipos_material (
    id_material INT PRIMARY KEY,
    nombre VARCHAR(80) NOT NULL UNIQUE,
    unidad_medida VARCHAR(20) NOT NULL
);

CREATE TABLE facturas (
    id_factura INT PRIMARY KEY,
    id_cliente INT NOT NULL,
    numero_factura VARCHAR(30) UNIQUE NOT NULL,
    fecha_emision DATE NOT NULL,
    subtotal_fletes DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (subtotal_fletes >= 0),
    total_recargos_5h DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (total_recargos_5h >= 0),
    total_penalizaciones DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (total_penalizaciones >= 0),
    total_general DECIMAL(12,2) NOT NULL CHECK (total_general >= 0),
    estado_pago VARCHAR(20) NOT NULL CHECK (estado_pago IN ('pendiente', 'pagada', 'anulada')),
    CONSTRAINT fk_facturas_cliente
        FOREIGN KEY (id_cliente) REFERENCES clientes(id_cliente) ON DELETE RESTRICT
);

CREATE TABLE viajes (
    id_viaje INT PRIMARY KEY,
    id_cliente INT NOT NULL,
    id_vehiculo INT NOT NULL,
    id_conductor INT NOT NULL,
    id_direccion_origen INT NOT NULL,
    id_direccion_destino INT NOT NULL,
    id_factura INT NULL,
    id_viaje_anterior_backhaul INT NULL,
    estado VARCHAR(30) NOT NULL CHECK (
        estado IN ('cotizado', 'programado', 'en_transito', 'entregado', 'falso_flete', 'facturado', 'cancelado')
    ),
    tipo_tarifa_ruta VARCHAR(25) NOT NULL CHECK (tipo_tarifa_ruta IN ('solo_ida', 'ida_y_vuelta')),
    porcentaje_anticipo DECIMAL(5,2) CHECK (porcentaje_anticipo IS NULL OR (porcentaje_anticipo BETWEEN 50 AND 100)),
    anticipo_pagado BOOLEAN NOT NULL DEFAULT FALSE,
    tarifa_km_aplicada DECIMAL(10,2) NOT NULL CHECK (tarifa_km_aplicada > 0),
    distancia_pactada_km DECIMAL(8,2) NOT NULL CHECK (distancia_pactada_km > 0),
    odometro_inicio DECIMAL(12,2) CHECK (odometro_inicio IS NULL OR odometro_inicio >= 0),
    odometro_fin DECIMAL(12,2) CHECK (odometro_fin IS NULL OR odometro_fin >= 0),
    fecha_hora_inicio_ruta TIMESTAMP,
    fecha_hora_fin_ruta TIMESTAMP,
    minutos_detencion_averia INT NOT NULL DEFAULT 0 CHECK (minutos_detencion_averia >= 0),
    fecha_hora_llegada_destino TIMESTAMP,
    fecha_hora_liberacion_vehiculo TIMESTAMP,
    minutos_estadia_excedente INT NOT NULL DEFAULT 0 CHECK (minutos_estadia_excedente >= 0),
    monto_penalizacion_estadia DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (monto_penalizacion_estadia >= 0),
    monto_falso_flete DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (monto_falso_flete >= 0),
    subtotal_km DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (subtotal_km >= 0),
    aplica_recargo_5h BOOLEAN NOT NULL DEFAULT FALSE,
    monto_recargo_5h DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (monto_recargo_5h >= 0),
    total_viaje DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (total_viaje >= 0),
    CONSTRAINT fk_viajes_cliente
        FOREIGN KEY (id_cliente) REFERENCES clientes(id_cliente) ON DELETE RESTRICT,
    CONSTRAINT fk_viajes_vehiculo
        FOREIGN KEY (id_vehiculo) REFERENCES vehiculos(id_vehiculo) ON DELETE RESTRICT,
    CONSTRAINT fk_viajes_conductor
        FOREIGN KEY (id_conductor) REFERENCES conductores(id_conductor) ON DELETE RESTRICT,
    CONSTRAINT fk_viajes_dir_origen
        FOREIGN KEY (id_direccion_origen) REFERENCES direcciones(id_direccion) ON DELETE RESTRICT,
    CONSTRAINT fk_viajes_dir_destino
        FOREIGN KEY (id_direccion_destino) REFERENCES direcciones(id_direccion) ON DELETE RESTRICT,
    CONSTRAINT fk_viajes_factura
        FOREIGN KEY (id_factura) REFERENCES facturas(id_factura) ON DELETE SET NULL,
    CONSTRAINT fk_viajes_backhaul
        FOREIGN KEY (id_viaje_anterior_backhaul) REFERENCES viajes(id_viaje) ON DELETE SET NULL,
    CONSTRAINT chk_viajes_odometro_orden
        CHECK (odometro_fin IS NULL OR odometro_inicio IS NULL OR odometro_fin >= odometro_inicio),
    CONSTRAINT chk_viajes_fechas_ruta
        CHECK (fecha_hora_fin_ruta IS NULL OR fecha_hora_inicio_ruta IS NULL OR fecha_hora_fin_ruta >= fecha_hora_inicio_ruta),
    CONSTRAINT chk_viajes_no_auto_backhaul
        CHECK (id_viaje_anterior_backhaul IS NULL OR id_viaje_anterior_backhaul <> id_viaje)
);

CREATE TABLE detalle_carga_viaje (
    id_detalle INT PRIMARY KEY,
    id_viaje INT NOT NULL,
    id_material INT NOT NULL,
    cantidad DECIMAL(10,2) NOT NULL CHECK (cantidad > 0),
    peso_toneladas DECIMAL(8,2) NOT NULL CHECK (peso_toneladas > 0),
    volumen_m3 DECIMAL(8,2) NOT NULL CHECK (volumen_m3 > 0),
    observaciones TEXT,
    CONSTRAINT fk_detalle_viaje
        FOREIGN KEY (id_viaje) REFERENCES viajes(id_viaje) ON DELETE CASCADE,
    CONSTRAINT fk_detalle_material
        FOREIGN KEY (id_material) REFERENCES tipos_material(id_material) ON DELETE RESTRICT
);

CREATE TABLE incidentes_viaje (
    id_incidente INT PRIMARY KEY,
    id_viaje INT NOT NULL,
    tipo_incidente VARCHAR(30) NOT NULL CHECK (tipo_incidente IN ('averia_mecanica', 'desvio_ruta', 'acceso_bloqueado')),
    fecha_hora_inicio TIMESTAMP NOT NULL,
    fecha_hora_resolucion TIMESTAMP,
    descripcion TEXT NOT NULL,
    CONSTRAINT fk_incidente_viaje
        FOREIGN KEY (id_viaje) REFERENCES viajes(id_viaje) ON DELETE CASCADE,
    CONSTRAINT chk_incidente_fechas
        CHECK (fecha_hora_resolucion IS NULL OR fecha_hora_resolucion >= fecha_hora_inicio)
);

CREATE TABLE evidencias_entrega_pod (
    id_evidencia INT PRIMARY KEY,
    id_viaje INT UNIQUE NOT NULL,
    url_foto_guia_sellada VARCHAR(255) NOT NULL,
    url_foto_descarga_obra VARCHAR(255),
    nombre_receptor_obra VARCHAR(120) NOT NULL,
    documento_receptor VARCHAR(30),
    fecha_hora_registro TIMESTAMP NOT NULL,
    latitud_gps DECIMAL(10,7) CHECK (latitud_gps IS NULL OR (latitud_gps BETWEEN -90 AND 90)),
    longitud_gps DECIMAL(10,7) CHECK (longitud_gps IS NULL OR (longitud_gps BETWEEN -180 AND 180)),
    CONSTRAINT fk_evidencia_viaje
        FOREIGN KEY (id_viaje) REFERENCES viajes(id_viaje) ON DELETE CASCADE
);

CREATE TABLE checklist_retorno_vehiculo (
    id_checklist INT PRIMARY KEY,
    id_viaje INT UNIQUE NOT NULL,
    id_vehiculo INT NOT NULL,
    tolva_limpia BOOLEAN NOT NULL,
    sin_danos_maquinaria_cliente BOOLEAN NOT NULL,
    observaciones_retorno TEXT,
    fecha_hora_inspeccion TIMESTAMP NOT NULL,
    CONSTRAINT fk_checklist_viaje
        FOREIGN KEY (id_viaje) REFERENCES viajes(id_viaje) ON DELETE CASCADE,
    CONSTRAINT fk_checklist_vehiculo
        FOREIGN KEY (id_vehiculo) REFERENCES vehiculos(id_vehiculo) ON DELETE RESTRICT
);
