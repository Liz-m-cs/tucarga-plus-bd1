-- ============================================================================
-- PROYECTO: TuCarga+ (Base de Datos I - Santa Cruz de la Sierra, Bolivia)
-- ARCHIVO: 04_dml.sql
-- MOTOR: PostgreSQL
-- NOTA: Demostracion de INSERT, UPDATE y DELETE (siempre con WHERE) y
--       verificacion con SELECT antes y despues de cada operacion.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. INSERT: Registrar un nuevo cliente en Santa Cruz (sin compras iniciales)
-- ----------------------------------------------------------------------------
SELECT id_cliente, razon_social, identificacion_fiscal, activo
FROM clientes
WHERE id_cliente = 7;

INSERT INTO clientes (
    id_cliente, identificacion_fiscal, razon_social, telefono, correo,
    limite_credito, requiere_anticipo, activo
) VALUES (
    7, '7481920016', 'Constructora Los Tajibos SCZ S.R.L.', '+591 3 3458910',
    'compras@lostajibosscz.bo', 30000.00, TRUE, TRUE
);

SELECT id_cliente, razon_social, identificacion_fiscal, limite_credito, requiere_anticipo, activo
FROM clientes
WHERE id_cliente = 7;


-- ----------------------------------------------------------------------------
-- 2. UPDATE (con WHERE): Actualizar estado de pago de factura pendiente
-- ----------------------------------------------------------------------------
SELECT id_factura, numero_factura, id_cliente, total_general, estado_pago
FROM facturas
WHERE id_factura = 2;

UPDATE facturas
SET estado_pago = 'pagada'
WHERE id_factura = 2;

SELECT id_factura, numero_factura, id_cliente, total_general, estado_pago
FROM facturas
WHERE id_factura = 2;


-- ----------------------------------------------------------------------------
-- 3. DELETE (con WHERE): Eliminar un viaje cancelado sin dependencias
-- ----------------------------------------------------------------------------
SELECT id_viaje, id_cliente, estado, total_viaje
FROM viajes
WHERE id_viaje = 14;

DELETE FROM viajes
WHERE id_viaje = 14
  AND estado = 'cancelado';

SELECT id_viaje, id_cliente, estado, total_viaje
FROM viajes
WHERE id_viaje = 14;
