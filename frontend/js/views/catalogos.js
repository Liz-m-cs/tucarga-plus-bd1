import { api } from "../api.js";
import {
  confirmDelete,
  escapeHtml,
  fmtMoney,
  fmtNum,
  formDataToObject,
  openModal,
  renderBadge,
  showToast,
  toDatetimeLocalValue,
} from "../ui.js";

/** Helper generico para abrir modales de crear/editar sobre cualquier tabla de catalogo */
function openCatalogModal(spec, record, lookups = {}, onSaved = null) {
  const isEdit = Boolean(record);
  const data = record || spec.defaults || {};
  const boolFields = spec.fields.filter((f) => f.type === "bool").map((f) => f.name);
  const nullableFields = spec.fields.filter((f) => !f.required && f.type !== "bool").map((f) => f.name);

  const fieldsHtml = spec.fields
    .map((f) => {
      const val = data[f.name];
      const spanClass = f.span2 ? "col-span-2" : "";
      if (f.type === "bool") {
        return `<div class="form-field ${spanClass}" style="justify-content:end;">
                  <label class="check-field"><input type="checkbox" name="${f.name}" ${val ? "checked" : ""} /> ${escapeHtml(f.label)}</label>
                </div>`;
      }
      if (f.type === "select") {
        const opts = typeof f.options === "function" ? f.options(lookups) : f.options;
        return `<div class="form-field ${spanClass}">
                  <label>${escapeHtml(f.label)} ${f.required ? '<span class="req">*</span>' : ""}</label>
                  <select name="${f.name}" class="form-control" ${f.required ? "required" : ""}>
                    ${opts.map((o) => `<option value="${escapeHtml(o.value)}" ${String(val ?? "") === String(o.value) ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
                  </select>
                </div>`;
      }
      if (f.type === "textarea") {
        return `<div class="form-field ${spanClass}">
                  <label>${escapeHtml(f.label)} ${f.required ? '<span class="req">*</span>' : ""}</label>
                  <textarea name="${f.name}" class="form-control" ${f.required ? "required" : ""}>${escapeHtml(val ?? "")}</textarea>
                </div>`;
      }
      const inputVal = f.type === "datetime-local" ? toDatetimeLocalValue(val) : (val ?? "");
      const stepAttr = f.step ? `step="${f.step}"` : "";
      const minAttr = f.min !== undefined ? `min="${f.min}"` : "";
      return `<div class="form-field ${spanClass}">
                <label>${escapeHtml(f.label)} ${f.required ? '<span class="req">*</span>' : ""}</label>
                <input type="${f.type || "text"}" name="${f.name}" class="form-control" value="${escapeHtml(inputVal)}" ${stepAttr} ${minAttr} ${f.required ? "required" : ""} />
              </div>`;
    })
    .join("");

  openModal({
    title: isEdit ? `Editar ${spec.singular} #${record[spec.pk]}` : `Nuevo ${spec.singular}`,
    subtitle: `Tabla: ${spec.table}`,
    bodyHtml: `<form id="cat-modal-form" class="form-grid">${fieldsHtml}</form>`,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="cat-cancel">Cancelar</button>
      <button type="submit" form="cat-modal-form" class="btn btn-primary">${isEdit ? "Guardar Cambios" : "Crear"}</button>
    `,
    onMount: ({ bodyEl, footerEl, close }) => {
      const form = bodyEl.querySelector("#cat-modal-form");
      footerEl.querySelector("#cat-cancel").addEventListener("click", close);
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = formDataToObject(form, boolFields, nullableFields);
        try {
          if (isEdit) {
            await api.updateRow(spec.table, record[spec.pk], payload);
            showToast(`${spec.singular} actualizado.`, "success");
          } else {
            await api.createRow(spec.table, payload);
            showToast(`${spec.singular} creado.`, "success");
          }
          close();
          if (onSaved) onSaved();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    },
  });
}

const SPECS = {
  clientes: {
    table: "clientes",
    pk: "id_cliente",
    singular: "Cliente",
    defaults: { limite_credito: 0, requiere_anticipo: true, activo: true },
    fields: [
      { name: "identificacion_fiscal", label: "RUC / Identificación Fiscal", required: true },
      { name: "razon_social", label: "Razón Social", required: true },
      { name: "telefono", label: "Teléfono", required: true },
      { name: "correo", label: "Correo Electrónico", type: "email" },
      { name: "limite_credito", label: "Límite de Crédito (S/)", type: "number", step: "0.01", min: 0, required: true },
      { name: "requiere_anticipo", label: "Requiere Anticipo", type: "bool" },
      { name: "activo", label: "Cliente Activo", type: "bool" },
    ],
  },
  direcciones: {
    table: "direcciones",
    pk: "id_direccion",
    singular: "Dirección / Sitio",
    defaults: { tipo_zona: "urbana" },
    fields: [
      {
        name: "id_cliente",
        label: "Cliente",
        type: "select",
        required: true,
        options: (l) => l.clientes.map((c) => ({ value: c.id_cliente, label: c.razon_social })),
      },
      { name: "alias_sitio", label: "Alias del Sitio / Obra", required: true },
      {
        name: "tipo_zona",
        label: "Tipo de Zona",
        type: "select",
        required: true,
        options: [
          { value: "urbana", label: "urbana" },
          { value: "rural_retorno_vacio", label: "rural_retorno_vacio" },
        ],
      },
      { name: "calle_referencia", label: "Calle o Referencia", required: true },
      { name: "latitud", label: "Latitud (-90 a 90)", type: "number", step: "0.0000001" },
      { name: "longitud", label: "Longitud (-180 a 180)", type: "number", step: "0.0000001" },
      { name: "restricciones_acceso", label: "Restricciones de Acceso", type: "textarea", span2: true },
    ],
  },
  categorias_vehiculo: {
    table: "categorias_vehiculo",
    pk: "id_categoria",
    singular: "Categoría de Vehículo",
    defaults: { recargo_mas_5h_monto: 0, tarifa_hora_estadia: 0, minutos_gracia_estadia: 45 },
    fields: [
      { name: "nombre", label: "Nombre Categoría", required: true },
      { name: "categoria_licencia_requerida", label: "Licencia Requerida", required: true },
      { name: "capacidad_max_ton", label: "Capacidad Máx. (Ton)", type: "number", step: "0.01", min: 0.01, required: true },
      { name: "capacidad_max_m3", label: "Capacidad Máx. (m³)", type: "number", step: "0.01", min: 0.01, required: true },
      { name: "tarifa_km_urbana", label: "Tarifa Km Urbana (S/)", type: "number", step: "0.01", min: 0.01, required: true },
      { name: "tarifa_km_rural_ida_vuelta", label: "Tarifa Km Rural Ida/Vuelta (S/)", type: "number", step: "0.01", min: 0.01, required: true },
      { name: "km_minimo_facturable", label: "Km Mínimo Facturable", type: "number", step: "0.01", min: 0, required: true },
      { name: "recargo_mas_5h_monto", label: "Recargo >5h (S/)", type: "number", step: "0.01", min: 0, required: true },
      { name: "tarifa_hora_estadia", label: "Tarifa Hora Estadía (S/)", type: "number", step: "0.01", min: 0, required: true },
      { name: "minutos_gracia_estadia", label: "Minutos Gracia Estadía", type: "number", step: "1", min: 0, required: true },
    ],
  },
  vehiculos: {
    table: "vehiculos",
    pk: "id_vehiculo",
    singular: "Vehículo",
    defaults: { odometro_actual_km: 0, limpieza_verificada: true, estado: "disponible" },
    fields: [
      {
        name: "id_categoria",
        label: "Categoría",
        type: "select",
        required: true,
        options: (l) => l.categorias.map((c) => ({ value: c.id_categoria, label: c.nombre })),
      },
      { name: "placa", label: "Placa", required: true },
      { name: "odometro_actual_km", label: "Odómetro Actual (km)", type: "number", step: "0.01", min: 0, required: true },
      {
        name: "estado",
        label: "Estado Operativo",
        type: "select",
        required: true,
        options: ["disponible", "en_transito", "mantenimiento", "fuera_servicio"].map((s) => ({ value: s, label: s })),
      },
      { name: "limpieza_verificada", label: "Limpieza Verificada", type: "bool", span2: true },
    ],
  },
  conductores: {
    table: "conductores",
    pk: "id_conductor",
    singular: "Conductor",
    defaults: { horas_conduccion_acumuladas: 0, estado: "activo" },
    fields: [
      { name: "documento_identidad", label: "Documento Identidad", required: true },
      { name: "nombre_completo", label: "Nombre Completo", required: true },
      { name: "numero_licencia", label: "Número Licencia", required: true },
      { name: "categoria_licencia", label: "Categoría Licencia", required: true },
      { name: "vencimiento_licencia", label: "Vencimiento Licencia", type: "date", required: true },
      { name: "horas_conduccion_acumuladas", label: "Horas Conducción Acum.", type: "number", step: "0.01", min: 0, required: true },
      {
        name: "estado",
        label: "Estado",
        type: "select",
        required: true,
        options: ["activo", "suspendido", "inactivo"].map((s) => ({ value: s, label: s })),
      },
    ],
  },
  tipos_material: {
    table: "tipos_material",
    pk: "id_material",
    singular: "Material",
    defaults: {},
    fields: [
      { name: "nombre", label: "Nombre del Material", required: true },
      { name: "unidad_medida", label: "Unidad de Medida (m3, toneladas, bolsas...)", required: true },
    ],
  },
  incidentes_viaje: {
    table: "incidentes_viaje",
    pk: "id_incidente",
    singular: "Incidente de Viaje",
    defaults: { tipo_incidente: "averia_mecanica" },
    fields: [
      {
        name: "id_viaje",
        label: "Viaje",
        type: "select",
        required: true,
        options: (l) => l.viajes.map((v) => ({ value: v.id_viaje, label: `Viaje #${v.id_viaje} (${v.estado})` })),
      },
      {
        name: "tipo_incidente",
        label: "Tipo Incidente",
        type: "select",
        required: true,
        options: ["averia_mecanica", "desvio_ruta", "acceso_bloqueado"].map((s) => ({ value: s, label: s })),
      },
      { name: "fecha_hora_inicio", label: "Inicio", type: "datetime-local", required: true },
      { name: "fecha_hora_resolucion", label: "Resolución (opcional)", type: "datetime-local" },
      { name: "descripcion", label: "Descripción", type: "textarea", required: true, span2: true },
    ],
  },
  evidencias_entrega_pod: {
    table: "evidencias_entrega_pod",
    pk: "id_evidencia",
    singular: "Evidencia POD",
    defaults: {},
    fields: [
      {
        name: "id_viaje",
        label: "Viaje (único 1:1)",
        type: "select",
        required: true,
        options: (l) => l.viajes.map((v) => ({ value: v.id_viaje, label: `Viaje #${v.id_viaje} (${v.estado})` })),
      },
      { name: "nombre_receptor_obra", label: "Receptor en Obra", required: true },
      { name: "documento_receptor", label: "Documento Receptor" },
      { name: "fecha_hora_registro", label: "Fecha/Hora Registro", type: "datetime-local", required: true },
      { name: "url_foto_guia_sellada", label: "URL Foto Guía Sellada", required: true, span2: true },
      { name: "url_foto_descarga_obra", label: "URL Foto Descarga Obra", span2: true },
      { name: "latitud_gps", label: "Latitud GPS", type: "number", step: "0.0000001" },
      { name: "longitud_gps", label: "Longitud GPS", type: "number", step: "0.0000001" },
    ],
  },
  checklist_retorno_vehiculo: {
    table: "checklist_retorno_vehiculo",
    pk: "id_checklist",
    singular: "Checklist de Retorno",
    defaults: { tolva_limpia: true, sin_danos_maquinaria_cliente: true },
    fields: [
      {
        name: "id_viaje",
        label: "Viaje (único 1:1)",
        type: "select",
        required: true,
        options: (l) => l.viajes.map((v) => ({ value: v.id_viaje, label: `Viaje #${v.id_viaje} (${v.estado})` })),
      },
      {
        name: "id_vehiculo",
        label: "Vehículo",
        type: "select",
        required: true,
        options: (l) => l.vehiculos.map((v) => ({ value: v.id_vehiculo, label: v.placa })),
      },
      { name: "fecha_hora_inspeccion", label: "Fecha/Hora Inspección", type: "datetime-local", required: true },
      { name: "tolva_limpia", label: "Tolva Limpia", type: "bool" },
      { name: "sin_danos_maquinaria_cliente", label: "Sin Daños a Maquinaria Cliente", type: "bool" },
      { name: "observaciones_retorno", label: "Observaciones Retorno", type: "textarea", span2: true },
    ],
  },
  detalle_carga_viaje: {
    table: "detalle_carga_viaje",
    pk: "id_detalle",
    singular: "Detalle de Carga",
    defaults: {},
    fields: [
      {
        name: "id_viaje",
        label: "Viaje",
        type: "select",
        required: true,
        options: (l) => l.viajes.map((v) => ({ value: v.id_viaje, label: `Viaje #${v.id_viaje} (${v.estado})` })),
      },
      {
        name: "id_material",
        label: "Material",
        type: "select",
        required: true,
        options: (l) => l.materiales.map((m) => ({ value: m.id_material, label: `${m.nombre} (${m.unidad_medida})` })),
      },
      { name: "cantidad", label: "Cantidad", type: "number", step: "0.01", min: 0.01, required: true },
      { name: "peso_toneladas", label: "Peso (Ton)", type: "number", step: "0.01", min: 0.01, required: true },
      { name: "volumen_m3", label: "Volumen (m³)", type: "number", step: "0.01", min: 0.01, required: true },
      { name: "observaciones", label: "Observaciones", type: "textarea", span2: true },
    ],
  },
};

/* --- 1. Clientes & Direcciones --- */
export async function renderClientesView(container) {
  let selectedClientId = null;
  let search = "";

  const draw = async () => {
    const [clientes, direcciones] = await Promise.all([
      api.listTable("clientes"),
      api.listTable("direcciones"),
    ]);
    const cliMap = Object.fromEntries(clientes.map((c) => [c.id_cliente, c]));
    const filteredClients = clientes.filter((c) => {
      if (!search) return true;
      const q = search.toLowerCase();
      return c.razon_social.toLowerCase().includes(q) || c.identificacion_fiscal.toLowerCase().includes(q);
    });
    const filteredDirs = selectedClientId
      ? direcciones.filter((d) => d.id_cliente === selectedClientId)
      : direcciones;

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-left">
          <input type="search" class="input-search" id="cli-search" placeholder="Buscar cliente por RUC o razón social..." value="${escapeHtml(search)}" />
          ${selectedClientId ? `<button class="btn btn-secondary btn-sm" id="cli-clear-sel">Mostrando sitios de: ${escapeHtml(cliMap[selectedClientId]?.razon_social || "")} ✕</button>` : ""}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-secondary" id="dir-new-btn">+ Nueva Dirección</button>
          <button class="btn btn-primary" id="cli-new-btn">+ Nuevo Cliente</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div><h3 class="card-title">Clientes (${filteredClients.length})</h3><p class="card-subtitle">Haz clic en un cliente para filtrar sus direcciones/obras abajo</p></div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>RUC / ID Fiscal</th><th>Razón Social</th><th>Contacto</th><th>Límite Crédito</th><th>Anticipo</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>
              ${filteredClients.map((c) => `
                <tr class="${selectedClientId === c.id_cliente ? "row-selected" : ""}" style="cursor:pointer" data-sel-cli="${c.id_cliente}">
                  <td class="mono">#${c.id_cliente}</td>
                  <td class="mono">${escapeHtml(c.identificacion_fiscal)}</td>
                  <td><strong>${escapeHtml(c.razon_social)}</strong></td>
                  <td>${escapeHtml(c.telefono)}<div class="form-hint">${escapeHtml(c.correo || "—")}</div></td>
                  <td class="num">${fmtMoney(c.limite_credito)}</td>
                  <td>${c.requiere_anticipo ? '<span class="badge badge-amber">Sí</span>' : '<span class="badge badge-slate">No</span>'}</td>
                  <td>${c.activo ? '<span class="badge badge-emerald">Activo</span>' : '<span class="badge badge-rose">Inactivo</span>'}</td>
                  <td class="td-actions">
                    <button class="btn btn-secondary btn-sm" data-edit-cli="${c.id_cliente}">Editar</button>
                    <button class="btn btn-danger btn-sm" data-del-cli="${c.id_cliente}">Eliminar</button>
                  </td>
                </tr>`).join("") || `<tr><td colspan="8" class="empty-state">Sin clientes.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div><h3 class="card-title">Direcciones y Sitios de Obra (${filteredDirs.length})</h3><p class="card-subtitle">Orígenes, canteras y obras de destino (urbana vs rural_retorno_vacio)</p></div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Cliente</th><th>Alias del Sitio</th><th>Zona</th><th>Referencia &amp; Restricciones</th><th>GPS</th><th>Acciones</th></tr></thead>
            <tbody>
              ${filteredDirs.map((d) => `
                <tr>
                  <td class="mono">#${d.id_direccion}</td>
                  <td>${escapeHtml(cliMap[d.id_cliente]?.razon_social || d.id_cliente)}</td>
                  <td><strong>${escapeHtml(d.alias_sitio)}</strong></td>
                  <td>${renderBadge(d.tipo_zona)}</td>
                  <td>${escapeHtml(d.calle_referencia)}<div class="form-hint">${escapeHtml(d.restricciones_acceso || "Sin restricciones")}</div></td>
                  <td class="mono" style="font-size:11.5px;">${d.latitud ?? "—"}, ${d.longitud ?? "—"}</td>
                  <td class="td-actions">
                    <button class="btn btn-secondary btn-sm" data-edit-dir="${d.id_direccion}">Editar</button>
                    <button class="btn btn-danger btn-sm" data-del-dir="${d.id_direccion}">Eliminar</button>
                  </td>
                </tr>`).join("") || `<tr><td colspan="7" class="empty-state">Sin direcciones registradas.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelector("#cli-search").addEventListener("input", (e) => { search = e.target.value; draw(); });
    container.querySelector("#cli-clear-sel")?.addEventListener("click", () => { selectedClientId = null; draw(); });
    container.querySelector("#cli-new-btn").addEventListener("click", () => openCatalogModal(SPECS.clientes, null, {}, draw));
    container.querySelector("#dir-new-btn").addEventListener("click", () =>
      openCatalogModal(SPECS.direcciones, selectedClientId ? { id_cliente: selectedClientId, tipo_zona: "urbana" } : null, { clientes }, draw)
    );

    container.querySelectorAll("[data-sel-cli]").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        const cid = Number(row.dataset.selCli);
        selectedClientId = selectedClientId === cid ? null : cid;
        draw();
      });
    });
    container.querySelectorAll("[data-edit-cli]").forEach((b) =>
      b.addEventListener("click", () => openCatalogModal(SPECS.clientes, cliMap[Number(b.dataset.editCli)], {}, draw))
    );
    container.querySelectorAll("[data-del-cli]").forEach((b) =>
      b.addEventListener("click", () => {
        const id = Number(b.dataset.delCli);
        confirmDelete(`Cliente #${id}`, async () => { await api.deleteRow("clientes", id); showToast("Cliente eliminado.", "success"); draw(); });
      })
    );
    container.querySelectorAll("[data-edit-dir]").forEach((b) =>
      b.addEventListener("click", () => {
        const d = direcciones.find((x) => x.id_direccion === Number(b.dataset.editDir));
        openCatalogModal(SPECS.direcciones, d, { clientes }, draw);
      })
    );
    container.querySelectorAll("[data-del-dir]").forEach((b) =>
      b.addEventListener("click", () => {
        const id = Number(b.dataset.delDir);
        confirmDelete(`Dirección #${id}`, async () => { await api.deleteRow("direcciones", id); showToast("Dirección eliminada.", "success"); draw(); });
      })
    );
  };

  await draw();
}

/* --- 2. Flota (Vehiculos & Categorias) --- */
export async function renderFlotaView(container) {
  let tab = "vehiculos";

  const draw = async () => {
    const [vehiculos, categorias] = await Promise.all([
      api.listTable("vehiculos"),
      api.listTable("categorias_vehiculo"),
    ]);
    const catMap = Object.fromEntries(categorias.map((c) => [c.id_categoria, c]));

    container.innerHTML = `
      <div class="toolbar">
        <div class="tabs" style="margin:0;border:0;">
          <button class="tab-btn ${tab === "vehiculos" ? "active" : ""}" data-ftab="vehiculos">Vehículos (${vehiculos.length})</button>
          <button class="tab-btn ${tab === "categorias" ? "active" : ""}" data-ftab="categorias">Categorías y Tarifas (${categorias.length})</button>
        </div>
        <button class="btn btn-primary" id="flota-new-btn">${tab === "vehiculos" ? "+ Nuevo Vehículo" : "+ Nueva Categoría"}</button>
      </div>

      ${
        tab === "vehiculos"
          ? `<div class="card"><div class="table-wrap"><table>
              <thead><tr><th>ID</th><th>Placa</th><th>Categoría</th><th>Odómetro (km)</th><th>Limpieza</th><th>Estado</th><th>Acciones</th></tr></thead>
              <tbody>
                ${vehiculos.map((v) => `
                  <tr>
                    <td class="mono">#${v.id_vehiculo}</td>
                    <td class="mono"><strong>${escapeHtml(v.placa)}</strong></td>
                    <td>${escapeHtml(catMap[v.id_categoria]?.nombre || v.id_categoria)}</td>
                    <td class="num">${fmtNum(v.odometro_actual_km)} km</td>
                    <td>${v.limpieza_verificada ? '<span class="badge badge-emerald">Verificada</span>' : '<span class="badge badge-rose">Pendiente</span>'}</td>
                    <td>${renderBadge(v.estado)}</td>
                    <td class="td-actions">
                      <button class="btn btn-secondary btn-sm" data-edit-veh="${v.id_vehiculo}">Editar</button>
                      <button class="btn btn-danger btn-sm" data-del-veh="${v.id_vehiculo}">Eliminar</button>
                    </td>
                  </tr>`).join("")}
              </tbody></table></div></div>`
          : `<div class="card"><div class="table-wrap"><table>
              <thead><tr><th>ID</th><th>Nombre</th><th>Capacidad</th><th>Licencia Req.</th><th>Tarifa Urbana / Rural</th><th>Km Mín.</th><th>Recargo &gt;5h</th><th>Estadía (Gracia)</th><th>Acciones</th></tr></thead>
              <tbody>
                ${categorias.map((c) => `
                  <tr>
                    <td class="mono">#${c.id_categoria}</td>
                    <td><strong>${escapeHtml(c.nombre)}</strong></td>
                    <td class="num">${fmtNum(c.capacidad_max_ton)}t / ${fmtNum(c.capacidad_max_m3)}m³</td>
                    <td><span class="badge badge-indigo">${escapeHtml(c.categoria_licencia_requerida)}</span></td>
                    <td class="num">${fmtMoney(c.tarifa_km_urbana)} / ${fmtMoney(c.tarifa_km_rural_ida_vuelta)}</td>
                    <td class="num">${fmtNum(c.km_minimo_facturable)} km</td>
                    <td class="num">${fmtMoney(c.recargo_mas_5h_monto)}</td>
                    <td class="num">${fmtMoney(c.tarifa_hora_estadia)}/h (${c.minutos_gracia_estadia}m)</td>
                    <td class="td-actions">
                      <button class="btn btn-secondary btn-sm" data-edit-cat="${c.id_categoria}">Editar</button>
                      <button class="btn btn-danger btn-sm" data-del-cat="${c.id_categoria}">Eliminar</button>
                    </td>
                  </tr>`).join("")}
              </tbody></table></div></div>`
      }
    `;

    container.querySelectorAll("[data-ftab]").forEach((b) =>
      b.addEventListener("click", () => { tab = b.dataset.ftab; draw(); })
    );
    container.querySelector("#flota-new-btn").addEventListener("click", () => {
      if (tab === "vehiculos") openCatalogModal(SPECS.vehiculos, null, { categorias }, draw);
      else openCatalogModal(SPECS.categorias_vehiculo, null, {}, draw);
    });
    container.querySelectorAll("[data-edit-veh]").forEach((b) =>
      b.addEventListener("click", () => openCatalogModal(SPECS.vehiculos, vehiculos.find((x) => x.id_vehiculo == b.dataset.editVeh), { categorias }, draw))
    );
    container.querySelectorAll("[data-del-veh]").forEach((b) =>
      b.addEventListener("click", () => confirmDelete(`Vehículo #${b.dataset.delVeh}`, async () => { await api.deleteRow("vehiculos", Number(b.dataset.delVeh)); showToast("Vehículo eliminado.", "success"); draw(); }))
    );
    container.querySelectorAll("[data-edit-cat]").forEach((b) =>
      b.addEventListener("click", () => openCatalogModal(SPECS.categorias_vehiculo, catMap[Number(b.dataset.editCat)], {}, draw))
    );
    container.querySelectorAll("[data-del-cat]").forEach((b) =>
      b.addEventListener("click", () => confirmDelete(`Categoría #${b.dataset.delCat}`, async () => { await api.deleteRow("categorias_vehiculo", Number(b.dataset.delCat)); showToast("Categoría eliminada.", "success"); draw(); }))
    );
  };

  await draw();
}

/* --- 3. Conductores --- */
export async function renderConductoresView(container) {
  const draw = async () => {
    const conductores = await api.listTable("conductores");
    const today = new Date().toISOString().slice(0, 10);

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-left"><span class="form-hint">Control de licencias, horas acumuladas y disponibilidad de conductores.</span></div>
        <button class="btn btn-primary" id="cond-new-btn">+ Nuevo Conductor</button>
      </div>
      <div class="card"><div class="table-wrap"><table>
        <thead><tr><th>ID</th><th>Documento</th><th>Nombre Completo</th><th>N° Licencia</th><th>Categoría</th><th>Vencimiento</th><th>Horas Acum.</th><th>Estado</th><th>Acciones</th></tr></thead>
        <tbody>
          ${conductores.map((c) => {
            const vencida = String(c.vencimiento_licencia) < today;
            return `
            <tr>
              <td class="mono">#${c.id_conductor}</td>
              <td class="mono">${escapeHtml(c.documento_identidad)}</td>
              <td><strong>${escapeHtml(c.nombre_completo)}</strong></td>
              <td class="mono">${escapeHtml(c.numero_licencia)}</td>
              <td><span class="badge badge-indigo">${escapeHtml(c.categoria_licencia)}</span></td>
              <td>${escapeHtml(c.vencimiento_licencia)} ${vencida ? '<span class="badge badge-rose">Vencida</span>' : '<span class="badge badge-emerald">Vigente</span>'}</td>
              <td class="num">${fmtNum(c.horas_conduccion_acumuladas)} h</td>
              <td>${renderBadge(c.estado)}</td>
              <td class="td-actions">
                <button class="btn btn-secondary btn-sm" data-edit-cond="${c.id_conductor}">Editar</button>
                <button class="btn btn-danger btn-sm" data-del-cond="${c.id_conductor}">Eliminar</button>
              </td>
            </tr>`;
          }).join("")}
        </tbody></table></div></div>
    `;

    container.querySelector("#cond-new-btn").addEventListener("click", () => openCatalogModal(SPECS.conductores, null, {}, draw));
    container.querySelectorAll("[data-edit-cond]").forEach((b) =>
      b.addEventListener("click", () => openCatalogModal(SPECS.conductores, conductores.find((x) => x.id_conductor == b.dataset.editCond), {}, draw))
    );
    container.querySelectorAll("[data-del-cond]").forEach((b) =>
      b.addEventListener("click", () => confirmDelete(`Conductor #${b.dataset.delCond}`, async () => { await api.deleteRow("conductores", Number(b.dataset.delCond)); showToast("Conductor eliminado.", "success"); draw(); }))
    );
  };
  await draw();
}

/* --- 4. Materiales --- */
export async function renderMaterialesView(container) {
  const draw = async () => {
    const materiales = await api.listTable("tipos_material");
    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-left"><span class="form-hint">Catálogo de agregados, cementos y materiales transportados.</span></div>
        <button class="btn btn-primary" id="mat-new-btn">+ Nuevo Material</button>
      </div>
      <div class="card"><div class="table-wrap"><table>
        <thead><tr><th>ID</th><th>Nombre</th><th>Unidad de Medida</th><th>Acciones</th></tr></thead>
        <tbody>
          ${materiales.map((m) => `
            <tr>
              <td class="mono">#${m.id_material}</td>
              <td><strong>${escapeHtml(m.nombre)}</strong></td>
              <td><span class="badge badge-slate">${escapeHtml(m.unidad_medida)}</span></td>
              <td class="td-actions">
                <button class="btn btn-secondary btn-sm" data-edit-mat="${m.id_material}">Editar</button>
                <button class="btn btn-danger btn-sm" data-del-mat="${m.id_material}">Eliminar</button>
              </td>
            </tr>`).join("")}
        </tbody></table></div></div>
    `;

    container.querySelector("#mat-new-btn").addEventListener("click", () => openCatalogModal(SPECS.tipos_material, null, {}, draw));
    container.querySelectorAll("[data-edit-mat]").forEach((b) =>
      b.addEventListener("click", () => openCatalogModal(SPECS.tipos_material, materiales.find((x) => x.id_material == b.dataset.editMat), {}, draw))
    );
    container.querySelectorAll("[data-del-mat]").forEach((b) =>
      b.addEventListener("click", () => confirmDelete(`Material #${b.dataset.delMat}`, async () => { await api.deleteRow("tipos_material", Number(b.dataset.delMat)); showToast("Material eliminado.", "success"); draw(); }))
    );
  };
  await draw();
}

/* --- 5. Registros Operativos Globales (Incidentes, POD, Checklists, Detalle de Carga) --- */
export async function renderRegistrosView(container) {
  let tab = "incidentes_viaje";

  const draw = async () => {
    const [incidentes, pods, checklists, cargas, viajes, vehiculos, materiales] = await Promise.all([
      api.listTable("incidentes_viaje"),
      api.listTable("evidencias_entrega_pod"),
      api.listTable("checklist_retorno_vehiculo"),
      api.listTable("detalle_carga_viaje"),
      api.listTable("viajes"),
      api.listTable("vehiculos"),
      api.listTable("tipos_material"),
    ]);
    const lookups = { viajes, vehiculos, materiales };
    const matMap = Object.fromEntries(materiales.map((m) => [m.id_material, m]));
    const vehMap = Object.fromEntries(vehiculos.map((v) => [v.id_vehiculo, v]));

    const tabConfig = {
      incidentes_viaje: {
        label: `Incidentes (${incidentes.length})`,
        rows: incidentes,
        headers: ["ID", "Viaje", "Tipo", "Inicio", "Resolución", "Descripción"],
        cells: (r) => [
          `<span class="mono">#${r.id_incidente}</span>`,
          `<span class="mono">Viaje #${r.id_viaje}</span>`,
          renderBadge(r.tipo_incidente),
          escapeHtml(r.fecha_hora_inicio),
          r.fecha_hora_resolucion ? escapeHtml(r.fecha_hora_resolucion) : `<span class="badge badge-rose">Abierto</span>`,
          escapeHtml(r.descripcion),
        ],
      },
      evidencias_entrega_pod: {
        label: `Evidencias POD (${pods.length})`,
        rows: pods,
        headers: ["ID", "Viaje", "Receptor en Obra", "Doc.", "Fecha Registro", "GPS"],
        cells: (r) => [
          `<span class="mono">#${r.id_evidencia}</span>`,
          `<span class="mono">Viaje #${r.id_viaje}</span>`,
          `<strong>${escapeHtml(r.nombre_receptor_obra)}</strong>`,
          escapeHtml(r.documento_receptor || "—"),
          escapeHtml(r.fecha_hora_registro),
          `<span class="mono" style="font-size:11.5px;">${r.latitud_gps ?? "—"}, ${r.longitud_gps ?? "—"}</span>`,
        ],
      },
      checklist_retorno_vehiculo: {
        label: `Checklists Retorno (${checklists.length})`,
        rows: checklists,
        headers: ["ID", "Viaje", "Vehículo", "Tolva Limpia", "Sin Daños", "Inspección", "Observaciones"],
        cells: (r) => [
          `<span class="mono">#${r.id_checklist}</span>`,
          `<span class="mono">Viaje #${r.id_viaje}</span>`,
          `<span class="mono">${escapeHtml(vehMap[r.id_vehiculo]?.placa || r.id_vehiculo)}</span>`,
          r.tolva_limpia ? '<span class="badge badge-emerald">Sí</span>' : '<span class="badge badge-rose">No</span>',
          r.sin_danos_maquinaria_cliente ? '<span class="badge badge-emerald">Sí</span>' : '<span class="badge badge-rose">No</span>',
          escapeHtml(r.fecha_hora_inspeccion),
          escapeHtml(r.observaciones_retorno || "—"),
        ],
      },
      detalle_carga_viaje: {
        label: `Detalle de Carga (${cargas.length})`,
        rows: cargas,
        headers: ["ID", "Viaje", "Material", "Cantidad", "Peso (Ton)", "Volumen (m³)", "Observaciones"],
        cells: (r) => [
          `<span class="mono">#${r.id_detalle}</span>`,
          `<span class="mono">Viaje #${r.id_viaje}</span>`,
          `<strong>${escapeHtml(matMap[r.id_material]?.nombre || r.id_material)}</strong>`,
          `<span class="num">${fmtNum(r.cantidad)} ${escapeHtml(matMap[r.id_material]?.unidad_medida || "")}</span>`,
          `<span class="num">${fmtNum(r.peso_toneladas)}</span>`,
          `<span class="num">${fmtNum(r.volumen_m3)}</span>`,
          escapeHtml(r.observaciones || "—"),
        ],
      },
    };

    const current = tabConfig[tab];
    const spec = SPECS[tab];

    container.innerHTML = `
      <div class="toolbar">
        <div class="tabs" style="margin:0;border:0;">
          ${Object.entries(tabConfig)
            .map(([k, cfg]) => `<button class="tab-btn ${tab === k ? "active" : ""}" data-rtab="${k}">${cfg.label}</button>`)
            .join("")}
        </div>
        <button class="btn btn-primary" id="reg-new-btn">+ Nuevo ${spec.singular}</button>
      </div>
      <div class="card"><div class="table-wrap"><table>
        <thead><tr>${current.headers.map((h) => `<th>${h}</th>`).join("")}<th>Acciones</th></tr></thead>
        <tbody>
          ${
            current.rows.length
              ? current.rows
                  .map(
                    (r) => `
                  <tr>
                    ${current.cells(r).map((c) => `<td>${c}</td>`).join("")}
                    <td class="td-actions">
                      <button class="btn btn-secondary btn-sm" data-edit-reg="${r[spec.pk]}">Editar</button>
                      <button class="btn btn-danger btn-sm" data-del-reg="${r[spec.pk]}">Eliminar</button>
                    </td>
                  </tr>`
                  )
                  .join("")
              : `<tr><td colspan="${current.headers.length + 1}" class="empty-state">Sin registros.</td></tr>`
          }
        </tbody>
      </table></div></div>
    `;

    container.querySelectorAll("[data-rtab]").forEach((b) =>
      b.addEventListener("click", () => { tab = b.dataset.rtab; draw(); })
    );
    container.querySelector("#reg-new-btn").addEventListener("click", () =>
      openCatalogModal(spec, null, lookups, draw)
    );
    container.querySelectorAll("[data-edit-reg]").forEach((b) =>
      b.addEventListener("click", () => {
        const row = current.rows.find((r) => r[spec.pk] == b.dataset.editReg);
        openCatalogModal(spec, row, lookups, draw);
      })
    );
    container.querySelectorAll("[data-del-reg]").forEach((b) =>
      b.addEventListener("click", () => {
        const id = Number(b.dataset.delReg);
        confirmDelete(`${spec.singular} #${id}`, async () => {
          await api.deleteRow(spec.table, id);
          showToast("Registro eliminado.", "success");
          draw();
        });
      })
    );
  };

  await draw();
}
