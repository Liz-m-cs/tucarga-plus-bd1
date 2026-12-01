# tucarga-plus-bd1
Proyecto Base de Datos I - Sistema logístico TuCarga+

## Frontend y API Local

Aplicación web SPA + API REST en FastAPI para operar las 12 tablas definidas en [`DDL.sql`](DDL.sql):

- **Centro de Control**: KPIs operativos, pipeline de viajes por estado, alertas (licencias por vencer/vencidas, limpieza pendiente, incidentes abiertos, anticipos) e inventario de las 12 tablas.
- **Viajes y Despacho (`viajes`)**: creación/edición, calculadora automática de tarifas (urbana vs rural, km mínimo, recargo >5h descontando minutos de avería, penalización por estadía después de minutos de gracia) y **Expediente Integral** con 4 pestañas:
  - Resumen y tiempos
  - Detalle de carga (`detalle_carga_viaje`) con barra de capacidad (Ton / m³)
  - Incidentes (`incidentes_viaje`)
  - Evidencia POD (`evidencias_entrega_pod`) y Checklist de Retorno (`checklist_retorno_vehiculo`)
- **Facturación (`facturas`)**: emisión agrupada desde viajes entregados o en falso flete y cambio de estado de pago.
- **Catálogos Maestros**: `clientes`, `direcciones`, `vehiculos`, `categorias_vehiculo`, `conductores`, `tipos_material`.
- **PostgreSQL & Esquema**: diagnóstico de conexión en vivo, editor de `.env`, prueba de conexión y creación de tablas desde `DDL.sql`.

### Cómo ejecutar la aplicación

```powershell
# Opcion 1: usando el entorno virtual ya creado
.\.venv\Scripts\python.exe run.py

# Opcion 2: doble clic o terminal en iniciar.bat
.\iniciar.bat
```

Luego abre en tu navegador: `http://127.0.0.1:8000` (y documentación API en `http://127.0.0.1:8000/docs`).

> Si aún no configuras PostgreSQL local, la app inicia en **Modo Demo (SQLite)** replicando el esquema exacto de `DDL.sql` con datos de ejemplo.

---

## Step by Step: Conexión con PostgreSQL en Local (Windows)

### Paso 1: Verificar que el servicio de PostgreSQL está activo
En PowerShell:
```powershell
Get-Service *postgres*
```
Si aparece `Stopped`, inícialo:
```powershell
Start-Service postgresql-x64-18
```

### Paso 2: Crear la base de datos `tucarga_plus`
En tu equipo `psql.exe` está en `C:\Program Files\PostgreSQL\18\bin\psql.exe`. Ejecuta (te pedirá la contraseña del usuario `postgres`):
```powershell
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h localhost -p 5432 -c "CREATE DATABASE tucarga_plus;"
```
*(Si prefieres pgAdmin 4: clic derecho en **Databases → Create → Database...** y nómbrala `tucarga_plus`.)*

### Paso 3: Cargar el esquema (`DDL.sql`) y datos de prueba opcionales
```powershell
# 1) Crear las 12 tablas
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h localhost -p 5432 -d tucarga_plus -f .\DDL.sql

# 2) (Opcional) Cargar datos de prueba realistas
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h localhost -p 5432 -d tucarga_plus -f .\sql\seed_demo.sql
```

### Paso 4: Configurar `.env` en la raíz del proyecto
Copia `.env.example` a `.env`:
```powershell
Copy-Item .env.example .env
```
Edita `.env` con tu contraseña real de `postgres`:
```env
DB_MODE=postgres
PGHOST=localhost
PGPORT=5432
PGDATABASE=tucarga_plus
PGUSER=postgres
PGPASSWORD=TU_CONTRASEÑA_DE_POSTGRES
APP_HOST=127.0.0.1
APP_PORT=8000
```
*(También puedes hacer esto directamente desde la pestaña **PostgreSQL & Esquema** del frontend, probando la conexión y guardando `.env` con un clic.)*

### Paso 5: Iniciar el servidor y verificar la conexión
```powershell
.\.venv\Scripts\python.exe run.py
```
Al entrar a `http://127.0.0.1:8000`, la píldora superior derecha cambiará a verde indicando **`PostgreSQL · tucarga_plus`**.

### Paso 6: Ejecutar pruebas automatizadas
```powershell
.\.venv\Scripts\python.exe -m pytest -v
```
