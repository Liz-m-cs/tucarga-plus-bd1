import { api } from "./api.js";
import { initModalShell, showToast } from "./ui.js";
import { renderDashboardView } from "./views/dashboard.js";
import { openViajeFormModal, renderViajesView } from "./views/viajes.js";
import { renderFacturasView } from "./views/facturas.js";
import {
  renderClientesView,
  renderConductoresView,
  renderFlotaView,
  renderMaterialesView,
  renderRegistrosView,
} from "./views/catalogos.js";
import { renderConexionView } from "./views/conexion.js";

const VIEW_META = {
  dashboard: { title: "Centro de Control", subtitle: "Resumen operativo del sistema logístico TuCarga+" },
  viajes: { title: "Viajes y Despacho", subtitle: "Ciclo completo, cálculo de tarifas, carga, incidentes y POD" },
  facturas: { title: "Facturación y Cobranza", subtitle: "Emisión agrupada desde viajes entregados y control de pagos" },
  registros: { title: "POD, Incidentes & Carga", subtitle: "Vista global de evidencias, checklists, incidentes y detalles de carga" },
  clientes: { title: "Clientes y Sitios de Obra", subtitle: "Gestión de clientes, límites de crédito y direcciones urbanas/rurales" },
  flota: { title: "Flota y Categorías", subtitle: "Unidades vehiculares, odómetros, limpieza y reglas tarifarias" },
  conductores: { title: "Conductores", subtitle: "Licencias, vencimientos y horas acumuladas de conducción" },
  materiales: { title: "Catálogo de Materiales", subtitle: "Tipos de materiales y unidades de medida" },
  conexion: { title: "PostgreSQL & Esquema", subtitle: "Conexión local a PostgreSQL, inicialización de DDL.sql e inspector de tablas" },
};

let currentView = "dashboard";

async function refreshDbPill() {
  const pill = document.getElementById("db-status-pill");
  const textEl = document.getElementById("db-pill-text");
  try {
    const status = await api.getDbStatus();
    pill.classList.remove("pg", "demo", "err");
    if (status.engine === "postgres" && status.connected && status.schema_ready) {
      pill.classList.add("pg");
      textEl.textContent = `PostgreSQL · ${status.config_summary?.database || "tucarga_plus"}`;
    } else if (status.engine === "postgres" && status.connected) {
      pill.classList.add("err");
      textEl.textContent = "PostgreSQL · Falta DDL.sql";
    } else if (status.engine === "demo") {
      pill.classList.add("demo");
      textEl.textContent = "Modo Demo (SQLite)";
    } else {
      pill.classList.add("err");
      textEl.textContent = "PostgreSQL · Sin conexión";
    }
  } catch {
    pill.classList.remove("pg", "demo");
    pill.classList.add("err");
    textEl.textContent = "API sin respuesta";
  }
}

async function navigate(view, params = {}) {
  currentView = VIEW_META[view] ? view : "dashboard";
  const meta = VIEW_META[currentView];
  document.getElementById("page-title").textContent = meta.title;
  document.getElementById("page-subtitle").textContent = meta.subtitle;

  document.querySelectorAll("#sidebar-nav .nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === currentView);
  });
  document.getElementById("sidebar").classList.remove("open");

  const container = document.getElementById("main-content");
  const ctx = {
    navigate,
    refreshStatus: refreshDbPill,
    openNewTripModal: () => openViajeFormModal(null, () => navigate(currentView)),
  };

  try {
    if (currentView === "dashboard") await renderDashboardView(container, ctx);
    else if (currentView === "viajes") await renderViajesView(container, ctx, params);
    else if (currentView === "facturas") await renderFacturasView(container, ctx);
    else if (currentView === "registros") await renderRegistrosView(container, ctx);
    else if (currentView === "clientes") await renderClientesView(container, ctx);
    else if (currentView === "flota") await renderFlotaView(container, ctx);
    else if (currentView === "conductores") await renderConductoresView(container, ctx);
    else if (currentView === "materiales") await renderMaterialesView(container, ctx);
    else if (currentView === "conexion") await renderConexionView(container, ctx);
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger"><div><strong>Error cargando la vista:</strong> ${err.message}</div></div>`;
    showToast(err.message, "error");
  }
}

function bootstrap() {
  initModalShell();

  document.querySelectorAll("#sidebar-nav .nav-item").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.dataset.view));
  });

  document.getElementById("mobile-menu-btn").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
  });

  document.getElementById("db-status-pill").addEventListener("click", () => navigate("conexion"));
  document.getElementById("topbar-new-trip-btn").addEventListener("click", () => {
    openViajeFormModal(null, () => navigate(currentView));
  });

  refreshDbPill();
  navigate("dashboard");
}

document.addEventListener("DOMContentLoaded", bootstrap);
