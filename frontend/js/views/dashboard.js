import { api } from "../api.js";
import { escapeHtml, fmtMoney, renderBadge, showToast } from "../ui.js";

const PIPELINE_COLORS = {
  cotizado: "#94a3b8",
  programado: "#4f46e5",
  en_transito: "#0284c7",
  entregado: "#059669",
  falso_flete: "#d97706",
  facturado: "#ea580c",
  cancelado: "#dc2626",
};

const TABLE_DESTINATIONS = {
  clientes: "clientes",
  direcciones: "clientes",
  categorias_vehiculo: "flota",
  vehiculos: "flota",
  conductores: "conductores",
  tipos_material: "materiales",
  facturas: "facturas",
  viajes: "viajes",
  detalle_carga_viaje: "registros",
  incidentes_viaje: "registros",
  evidencias_entrega_pod: "registros",
  checklist_retorno_vehiculo: "registros",
};

export async function renderDashboardView(container, ctx) {
  container.innerHTML = `<div class="loading-box">Cargando indicadores de TuCarga+...</div>`;
  const data = await api.getDashboard();

  if (!data.schema_ready) {
    container.innerHTML = `
      <div class="alert alert-warning">
        <div>
          <strong>PostgreSQL conectado, pero sin tablas inicializadas.</strong><br/>
          La base <code>${escapeHtml(data.database?.config_summary?.database || "tucarga_plus")}</code> aún no contiene las 12 tablas de <code>DDL.sql</code>.
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-secondary btn-sm" id="dash-init-ddl">Crear Tablas (DDL.sql)</button>
          <button class="btn btn-primary btn-sm" id="dash-init-seed">Crear Tablas + Datos de Prueba</button>
        </div>
      </div>
    `;
    container.querySelector("#dash-init-ddl").addEventListener("click", async () => {
      try {
        const res = await api.initPostgres(false);
        showToast(res.message, "success");
        await ctx.refreshStatus();
        renderDashboardView(container, ctx);
      } catch (err) {
        showToast(err.message, "error");
      }
    });
    container.querySelector("#dash-init-seed").addEventListener("click", async () => {
      try {
        const res = await api.initPostgres(true);
        showToast(res.message, "success");
        await ctx.refreshStatus();
        renderDashboardView(container, ctx);
      } catch (err) {
        showToast(err.message, "error");
      }
    });
    return;
  }

  const { kpis, viajes_por_estado, alertas, viajes_recientes, table_counts, database } = data;
  const totalViajes = Math.max(1, kpis.viajes_totales || 0);
  const estadosOrder = ["cotizado", "programado", "en_transito", "entregado", "falso_flete", "facturado", "cancelado"];

  const bannerDemo = database.engine === "demo"
    ? `<div class="alert alert-info">
         <div>
           <strong>Modo Demo Local (SQLite) activo.</strong>
           Estás viendo y editando una réplica exacta de <code>DDL.sql</code> con datos de prueba. Cuando configures tu PostgreSQL local, cambiará automáticamente al motor real.
         </div>
         <button class="btn btn-secondary btn-sm" id="dash-go-pg">Configurar PostgreSQL</button>
       </div>`
    : "";

  const segmentsHtml = estadosOrder
    .filter((est) => (viajes_por_estado[est] || 0) > 0)
    .map((est) => {
      const pct = ((viajes_por_estado[est] || 0) / totalViajes) * 100;
      return `<div class="pipeline-seg" style="width:${pct}%;background:${PIPELINE_COLORS[est]}" title="${est}: ${viajes_por_estado[est]}"></div>`;
    })
    .join("");

  const legendHtml = estadosOrder
    .map((est) => {
      const count = viajes_por_estado[est] || 0;
      return `<button class="btn btn-secondary btn-sm" data-filter-estado="${est}">
                <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${PIPELINE_COLORS[est]}"></span>
                ${est}: <strong>${count}</strong>
              </button>`;
    })
    .join("");

  const alertsHtml = alertas.length
    ? alertas
        .map(
          (a) => `<div class="alert alert-${a.nivel}" style="margin-bottom:10px;">
                    <div><strong>${escapeHtml(a.categoria)}</strong><br/><span>${escapeHtml(a.mensaje)}</span></div>
                  </div>`
        )
        .join("")
    : `<div class="alert alert-success"><div><strong>Sin alertas críticas.</strong> Flota, licencias y viajes al día.</div></div>`;

  const recentRowsHtml = viajes_recientes.length
    ? viajes_recientes
        .map(
          (v) => `<tr style="cursor:pointer" data-open-viaje="${v.id_viaje}">
                    <td class="mono">#${v.id_viaje}</td>
                    <td><strong>${escapeHtml(v.cliente_nombre)}</strong><br/><span class="form-hint">${escapeHtml(v.origen_alias)} → ${escapeHtml(v.destino_alias)}</span></td>
                    <td><span class="mono">${escapeHtml(v.vehiculo_placa)}</span><br/><span class="form-hint">${escapeHtml(v.conductor_nombre)}</span></td>
                    <td>${renderBadge(v.estado)}</td>
                    <td class="num"><strong>${fmtMoney(v.total_viaje)}</strong></td>
                  </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="empty-state">No hay viajes registrados aún.</td></tr>`;

  const tableCardsHtml = Object.entries(table_counts)
    .map(
      ([tname, count]) => `
        <div class="schema-mini-card" data-jump-view="${TABLE_DESTINATIONS[tname] || "conexion"}">
          <div>
            <div class="schema-mini-name">${escapeHtml(tname)}</div>
            <div class="schema-mini-table">Ir a módulo →</div>
          </div>
          <div class="schema-mini-count num">${count}</div>
        </div>
      `
    )
    .join("");

  container.innerHTML = `
    ${bannerDemo}
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Viajes Activos</div>
        <div class="kpi-value num">${kpis.viajes_activos}</div>
        <div class="kpi-meta">${kpis.viajes_en_transito} en tránsito · ${kpis.viajes_totales} totales</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Flota Disponible</div>
        <div class="kpi-value num">${kpis.vehiculos_disponibles} / ${kpis.vehiculos_totales}</div>
        <div class="kpi-meta">${kpis.conductores_activos} / ${kpis.conductores_totales} conductores activos</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Facturación Acumulada</div>
        <div class="kpi-value num">${fmtMoney(kpis.total_facturado)}</div>
        <div class="kpi-meta">Cobrado: ${fmtMoney(kpis.cobrado)} · Pendiente: ${fmtMoney(kpis.por_cobrar)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Incidentes Abiertos</div>
        <div class="kpi-value num" style="color:${kpis.incidentes_abiertos > 0 ? "var(--rose)" : "var(--emerald)"}">
          ${kpis.incidentes_abiertos}
        </div>
        <div class="kpi-meta">Averías, desvíos o bloqueos sin resolver</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Pipeline Operativo de Viajes</h3>
          <p class="card-subtitle">Haz clic en un estado para ir directo a los viajes filtrados</p>
        </div>
        <button class="btn btn-primary btn-sm" id="dash-new-trip-btn">+ Registrar Viaje</button>
      </div>
      <div class="card-body">
        <div class="pipeline-bar">${segmentsHtml || '<div class="pipeline-seg" style="width:100%;background:var(--slate-soft)"></div>'}</div>
        <div class="pipeline-legend">${legendHtml}</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card" style="margin-bottom:0">
        <div class="card-header">
          <div>
            <h3 class="card-title">Últimos Viajes</h3>
            <p class="card-subtitle">Haz clic en cualquier fila para abrir su expediente completo</p>
          </div>
          <button class="btn btn-secondary btn-sm" id="dash-all-trips">Ver todos</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>ID</th><th>Cliente &amp; Ruta</th><th>Unidad / Conductor</th><th>Estado</th><th>Total</th></tr>
            </thead>
            <tbody>${recentRowsHtml}</tbody>
          </table>
        </div>
      </div>

      <div class="card" style="margin-bottom:0">
        <div class="card-header">
          <div>
            <h3 class="card-title">Alertas Operativas</h3>
            <p class="card-subtitle">Licencias, limpieza de tolva, anticipos e incidentes</p>
          </div>
        </div>
        <div class="card-body">${alertsHtml}</div>
      </div>
    </div>

    <div class="card" style="margin-top:18px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">Inventario de las 12 Tablas del Esquema</h3>
          <p class="card-subtitle">Conteo en tiempo real sobre ${database.engine === "postgres" ? "PostgreSQL" : "SQLite Demo"}</p>
        </div>
      </div>
      <div class="card-body">
        <div class="schema-grid">${tableCardsHtml}</div>
      </div>
    </div>
  `;

  container.querySelector("#dash-go-pg")?.addEventListener("click", () => ctx.navigate("conexion"));
  container.querySelector("#dash-all-trips")?.addEventListener("click", () => ctx.navigate("viajes"));
  container.querySelector("#dash-new-trip-btn")?.addEventListener("click", () => ctx.openNewTripModal());
  container.querySelectorAll("[data-filter-estado]").forEach((btn) => {
    btn.addEventListener("click", () => ctx.navigate("viajes", { estado: btn.dataset.filterEstado }));
  });
  container.querySelectorAll("[data-jump-view]").forEach((card) => {
    card.addEventListener("click", () => ctx.navigate(card.dataset.jumpView));
  });
  container.querySelectorAll("[data-open-viaje]").forEach((row) => {
    row.addEventListener("click", () => {
      ctx.navigate("viajes", { openViajeId: Number(row.dataset.openViaje) });
    });
  });
}
