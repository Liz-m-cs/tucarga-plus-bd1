/** Utilidades de interfaz: toasts, modales, badges y formateadores */

export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function fmtMoney(val) {
  const num = Number(val || 0);
  return `S/ ${num.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function fmtNum(val, decimals = 2) {
  if (val === null || val === undefined || val === "") return "—";
  return Number(val).toLocaleString("es-PE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function toDatetimeLocalValue(val) {
  if (!val) return "";
  return String(val).replace(" ", "T").slice(0, 16);
}

export function showToast(message, type = "info") {
  const stack = document.getElementById("toast-stack");
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  stack.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 4200);
}

const ESTADO_MAP = {
  cotizado: { label: "Cotizado", cls: "badge-slate" },
  programado: { label: "Programado", cls: "badge-indigo" },
  en_transito: { label: "En Tránsito", cls: "badge-sky" },
  entregado: { label: "Entregado", cls: "badge-emerald" },
  falso_flete: { label: "Falso Flete", cls: "badge-amber" },
  facturado: { label: "Facturado", cls: "badge-accent" },
  cancelado: { label: "Cancelado", cls: "badge-rose" },
  disponible: { label: "Disponible", cls: "badge-emerald" },
  mantenimiento: { label: "Mantenimiento", cls: "badge-amber" },
  fuera_servicio: { label: "Fuera de Servicio", cls: "badge-rose" },
  activo: { label: "Activo", cls: "badge-emerald" },
  suspendido: { label: "Suspendido", cls: "badge-amber" },
  inactivo: { label: "Inactivo", cls: "badge-rose" },
  pendiente: { label: "Pendiente", cls: "badge-amber" },
  pagada: { label: "Pagada", cls: "badge-emerald" },
  anulada: { label: "Anulada", cls: "badge-rose" },
  urbana: { label: "Urbana", cls: "badge-sky" },
  rural_retorno_vacio: { label: "Rural (Retorno Vacío)", cls: "badge-amber" },
  solo_ida: { label: "Solo Ida", cls: "badge-slate" },
  ida_y_vuelta: { label: "Ida y Vuelta", cls: "badge-indigo" },
  averia_mecanica: { label: "Avería Mecánica", cls: "badge-rose" },
  desvio_ruta: { label: "Desvío de Ruta", cls: "badge-amber" },
  acceso_bloqueado: { label: "Acceso Bloqueado", cls: "badge-indigo" },
};

export function renderBadge(value) {
  const item = ESTADO_MAP[value] || { label: value || "—", cls: "badge-slate" };
  return `<span class="badge ${item.cls}">${escapeHtml(item.label)}</span>`;
}

export function openModal({ title, subtitle = "", bodyHtml = "", footerHtml = "", wide = false, onMount = null }) {
  const backdrop = document.getElementById("modal-backdrop");
  const dialog = document.getElementById("modal-dialog");
  const titleEl = document.getElementById("modal-title");
  const subtitleEl = document.getElementById("modal-subtitle");
  const bodyEl = document.getElementById("modal-body");
  const footerEl = document.getElementById("modal-footer");

  dialog.classList.toggle("wide", Boolean(wide));
  titleEl.textContent = title;
  subtitleEl.textContent = subtitle;
  bodyEl.innerHTML = bodyHtml;

  if (footerHtml) {
    footerEl.innerHTML = footerHtml;
    footerEl.classList.remove("hidden");
  } else {
    footerEl.innerHTML = "";
    footerEl.classList.add("hidden");
  }

  backdrop.classList.remove("hidden");
  if (typeof onMount === "function") {
    onMount({ bodyEl, footerEl, close: closeModal });
  }
}

export function closeModal() {
  const backdrop = document.getElementById("modal-backdrop");
  backdrop.classList.add("hidden");
}

export function initModalShell() {
  document.getElementById("modal-close-btn").addEventListener("click", closeModal);
  document.getElementById("modal-backdrop").addEventListener("click", (e) => {
    if (e.target.id === "modal-backdrop") closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });
}

export function formDataToObject(form, boolFields = [], nullableFields = []) {
  const raw = new FormData(form);
  const obj = {};
  for (const [k, v] of raw.entries()) {
    obj[k] = typeof v === "string" ? v.trim() : v;
  }
  for (const bf of boolFields) {
    const input = form.querySelector(`[name="${bf}"]`);
    if (input) obj[bf] = Boolean(input.checked);
  }
  for (const nf of nullableFields) {
    if (obj[nf] === "") obj[nf] = null;
  }
  return obj;
}

export async function confirmDelete(label, fn) {
  openModal({
    title: "Confirmar eliminación",
    subtitle: "Esta acción aplicará DELETE directamente en la base de datos.",
    bodyHtml: `<p>¿Seguro que deseas eliminar <strong>${escapeHtml(label)}</strong>?</p>
               <p class="form-hint">Si existen registros dependientes (llaves foráneas), el motor protegerá la integridad referencial.</p>`,
    footerHtml: `
      <button class="btn btn-secondary" id="cancel-del-btn">Cancelar</button>
      <button class="btn btn-danger" id="confirm-del-btn">Eliminar</button>
    `,
    onMount: ({ footerEl, close }) => {
      footerEl.querySelector("#cancel-del-btn").addEventListener("click", close);
      footerEl.querySelector("#confirm-del-btn").addEventListener("click", async () => {
        try {
          await fn();
          close();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    },
  });
}
