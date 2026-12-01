import { api } from "../api.js";
import { escapeHtml, formDataToObject, showToast } from "../ui.js";

export async function renderConexionView(container, ctx) {
  container.innerHTML = `<div class="loading-box">Inspeccionando conexión y esquema PostgreSQL...</div>`;

  const [status, meta, dash] = await Promise.all([
    api.getDbStatus(),
    api.getSchemaMeta(),
    api.getDashboard(),
  ]);

  const cfg = status.config_summary || {};
  const counts = dash.table_counts || {};
  const isPg = status.engine === "postgres" && status.connected;

  container.innerHTML = `
    <div class="grid-equal">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Estado Actual del Motor</h3>
            <p class="card-subtitle">Diagnóstico en vivo de PostgreSQL local y modo de operación</p>
          </div>
          <span class="badge ${isPg ? "badge-emerald" : "badge-amber"}">
            ${isPg ? "PostgreSQL Activo" : "Modo Demo (SQLite)"}
          </span>
        </div>
        <div class="card-body">
          <div class="alert ${isPg && status.schema_ready ? "alert-success" : "alert-info"}">
            <div>${escapeHtml(status.message)}</div>
          </div>
          ${
            status.postgres_error
              ? `<div class="alert alert-warning">
                   <div><strong>Detalle técnico de PostgreSQL:</strong><br/><code>${escapeHtml(status.postgres_error)}</code></div>
                 </div>`
              : ""
          }
          <div class="kv-grid">
            <div class="kv-box"><div class="kv-k">Modo .env</div><div class="kv-v mono">${escapeHtml(status.mode_configured)}</div></div>
            <div class="kv-box"><div class="kv-k">Host / Puerto</div><div class="kv-v mono">${escapeHtml(cfg.host || "localhost")}:${escapeHtml(cfg.port || 5432)}</div></div>
            <div class="kv-box"><div class="kv-k">Base de Datos</div><div class="kv-v mono">${escapeHtml(cfg.database || "tucarga_plus")}</div></div>
            <div class="kv-box"><div class="kv-k">Usuario</div><div class="kv-v mono">${escapeHtml(cfg.user || "postgres")}</div></div>
            <div class="kv-box"><div class="kv-k">Latencia</div><div class="kv-v num">${status.latency_ms ?? "—"} ms</div></div>
            <div class="kv-box"><div class="kv-k">Tablas DDL.sql</div><div class="kv-v">${status.schema_ready ? "12 / 12 Listas" : "Pendientes"}</div></div>
          </div>

          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px;">
            <button class="btn btn-secondary" id="btn-init-ddl">Ejecutar DDL.sql en PostgreSQL</button>
            <button class="btn btn-primary" id="btn-init-seed">Ejecutar DDL.sql + Datos de Prueba</button>
            <button class="btn btn-secondary" id="btn-reset-demo">Reiniciar Base Demo SQLite</button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Configurar Conexión PostgreSQL Local (.env)</h3>
            <p class="card-subtitle">Prueba tus credenciales y guárdalas en <code>.env</code> al instante</p>
          </div>
        </div>
        <div class="card-body">
          <form id="pg-config-form" class="form-grid">
            <div class="form-field">
              <label>Modo de Operación (DB_MODE)</label>
              <select name="db_mode" class="form-control">
                <option value="auto" ${status.mode_configured === "auto" ? "selected" : ""}>auto (Postgres si conecta, si no Demo)</option>
                <option value="postgres" ${status.mode_configured === "postgres" ? "selected" : ""}>postgres (Solo PostgreSQL)</option>
                <option value="demo" ${status.mode_configured === "demo" ? "selected" : ""}>demo (Solo SQLite local)</option>
              </select>
            </div>
            <div class="form-field">
              <label>Host</label>
              <input type="text" name="host" class="form-control mono" value="${escapeHtml(cfg.host || "localhost")}" required />
            </div>
            <div class="form-field">
              <label>Puerto</label>
              <input type="number" name="port" class="form-control mono" value="${escapeHtml(cfg.port || 5432)}" required />
            </div>
            <div class="form-field">
              <label>Base de Datos</label>
              <input type="text" name="database" class="form-control mono" value="${escapeHtml(cfg.database || "tucarga_plus")}" required />
            </div>
            <div class="form-field">
              <label>Usuario</label>
              <input type="text" name="user" class="form-control mono" value="${escapeHtml(cfg.user || "postgres")}" required />
            </div>
            <div class="form-field">
              <label>Contraseña de PostgreSQL</label>
              <input type="password" name="password" class="form-control" placeholder="${cfg.has_password ? "•••••• (guardada en .env; déjalo vacío para mantener)" : "Tu contraseña local de postgres"}" />
            </div>
            <div class="form-field col-span-2">
              <label>O Cadena DATABASE_URL completa (opcional)</label>
              <input type="text" name="database_url" class="form-control mono" placeholder="postgresql://postgres:clave@localhost:5432/tucarga_plus" />
            </div>
            <div class="col-span-2" id="pg-test-result"></div>
            <div class="col-span-2" style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary" id="btn-test-pg">Probar Conexión</button>
              <button type="submit" class="btn btn-primary">Guardar en .env y Conectar</button>
            </div>
          </form>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Explorador del Esquema Relacional (12 Tablas de DDL.sql)</h3>
          <p class="card-subtitle">Columnas, llaves primarias, tipos y conteo actual de filas</p>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Tabla</th><th>Descripción</th><th>PK</th><th>Filas</th><th>Columnas Definidas</th></tr></thead>
          <tbody>
            ${meta.order
              .map((tname) => {
                const t = meta.tables[tname];
                const cols = t.columns
                  .map((c) => `<code>${escapeHtml(c.name)}</code>`)
                  .join(", ");
                return `
                  <tr>
                    <td class="mono"><strong>${escapeHtml(t.name)}</strong></td>
                    <td>${escapeHtml(t.label)}</td>
                    <td class="mono">${escapeHtml(t.pk)}</td>
                    <td class="num"><strong>${counts[t.name] ?? 0}</strong></td>
                    <td style="font-size:12px;">${cols}</td>
                  </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const form = container.querySelector("#pg-config-form");
  const testResultBox = container.querySelector("#pg-test-result");

  container.querySelector("#btn-test-pg").addEventListener("click", async () => {
    const payload = formDataToObject(form);
    testResultBox.innerHTML = `<div class="alert alert-info"><div>Probando conexión con PostgreSQL...</div></div>`;
    try {
      const res = await api.testPostgres(payload);
      if (res.connected) {
        testResultBox.innerHTML = `<div class="alert alert-success"><div><strong>¡Conexión exitosa!</strong> (${res.latency_ms} ms) · ${res.schema_ready ? "Las 12 tablas ya existen." : "Base vacía (ejecuta DDL.sql luego de guardar)."}</div></div>`;
      } else if (res.db_missing) {
        testResultBox.innerHTML = `<div class="alert alert-info"><div><strong>¡Credenciales válidas!</strong> (${res.latency_ms} ms) · La base <code>${escapeHtml(res.summary?.database || "tucarga_plus")}</code> aún no existe, pero se creará automáticamente cuando guardes y pulses <em>Ejecutar DDL.sql</em>.</div></div>`;
      } else {
        testResultBox.innerHTML = `<div class="alert alert-danger"><div><strong>No conectó:</strong> ${escapeHtml(res.error)}</div></div>`;
      }
    } catch (err) {
      testResultBox.innerHTML = `<div class="alert alert-danger"><div>${escapeHtml(err.message)}</div></div>`;
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = formDataToObject(form);
    try {
      const res = await api.configureDb(payload);
      showToast("Configuración guardada en .env.", "success");
      await ctx.refreshStatus();
      renderConexionView(container, ctx);
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  container.querySelector("#btn-init-ddl").addEventListener("click", async () => {
    try {
      const res = await api.initPostgres(false);
      showToast(res.message, "success");
      await ctx.refreshStatus();
      renderConexionView(container, ctx);
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  container.querySelector("#btn-init-seed").addEventListener("click", async () => {
    try {
      const res = await api.initPostgres(true);
      showToast(res.message, "success");
      await ctx.refreshStatus();
      renderConexionView(container, ctx);
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  container.querySelector("#btn-reset-demo").addEventListener("click", async () => {
    try {
      const res = await api.resetDemo();
      showToast(res.message, "success");
      await ctx.refreshStatus();
      renderConexionView(container, ctx);
    } catch (err) {
      showToast(err.message, "error");
    }
  });
}
