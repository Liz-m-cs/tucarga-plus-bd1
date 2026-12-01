import { api } from "../api.js";
import {
  confirmDelete,
  escapeHtml,
  fmtMoney,
  formDataToObject,
  openModal,
  renderBadge,
  showToast,
} from "../ui.js";

async function openGenerarFacturaModal(onSuccess) {
  const [clientes, viajes, facturas] = await Promise.all([
    api.listTable("clientes"),
    api.listViajesEnriched(),
    api.listTable("facturas"),
  ]);

  const elegiblesPorCliente = (idCliente) =>
    viajes.filter(
      (v) =>
        v.id_cliente == idCliente &&
        v.id_factura === null &&
        (v.estado === "entregado" || v.estado === "falso_flete")
    );

  const nextNum = `F001-${String((facturas[0]?.id_factura || 140) + 142).padStart(6, "0")}`;
  const today = new Date().toISOString().slice(0, 10);

  openModal({
    title: "Generar Factura desde Viajes",
    subtitle: "Agrupa viajes entregados o en falso flete sin facturar y actualiza su estado automáticamente.",
    wide: true,
    bodyHtml: `
      <form id="gen-factura-form">
        <div class="form-grid-3" style="margin-bottom:16px;">
          <div class="form-field">
            <label>Cliente <span class="req">*</span></label>
            <select name="id_cliente" class="form-control" required>
              ${clientes.map((c) => `<option value="${c.id_cliente}">${escapeHtml(c.razon_social)}</option>`).join("")}
            </select>
          </div>
          <div class="form-field">
            <label>Número Factura <span class="req">*</span></label>
            <input type="text" name="numero_factura" class="form-control mono" value="${nextNum}" required />
          </div>
          <div class="form-field">
            <label>Fecha Emisión <span class="req">*</span></label>
            <input type="date" name="fecha_emision" class="form-control" value="${today}" required />
          </div>
        </div>

        <div id="viajes-elegibles-box"></div>
        <div id="factura-preview-totals" class="kv-grid" style="margin-top:14px;"></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="gf-cancel">Cancelar</button>
      <button type="submit" form="gen-factura-form" class="btn btn-primary" id="gf-submit">Emitir Factura</button>
    `,
    onMount: ({ bodyEl, footerEl, close }) => {
      const form = bodyEl.querySelector("#gen-factura-form");
      const box = bodyEl.querySelector("#viajes-elegibles-box");
      const totalsBox = bodyEl.querySelector("#factura-preview-totals");

      const updateTotals = () => {
        const list = elegiblesPorCliente(form.id_cliente.value);
        const checkedIds = new Set(
          Array.from(box.querySelectorAll('input[name="viaje_ids"]:checked')).map((el) => Number(el.value))
        );
        const sel = list.filter((v) => checkedIds.has(v.id_viaje));
        const subFletes = sel.reduce((a, v) => a + Number(v.subtotal_km || 0) + Number(v.monto_falso_flete || 0), 0);
        const rec5h = sel.reduce((a, v) => a + Number(v.monto_recargo_5h || 0), 0);
        const pen = sel.reduce((a, v) => a + Number(v.monto_penalizacion_estadia || 0), 0);
        const total = subFletes + rec5h + pen;
        totalsBox.innerHTML = `
          <div class="kv-box"><div class="kv-k">Viajes Seleccionados</div><div class="kv-v num">${sel.length}</div></div>
          <div class="kv-box"><div class="kv-k">Subtotal Fletes</div><div class="kv-v num">${fmtMoney(subFletes)}</div></div>
          <div class="kv-box"><div class="kv-k">Recargos &gt;5h + Estadía</div><div class="kv-v num">${fmtMoney(rec5h + pen)}</div></div>
          <div class="kv-box" style="background:var(--accent-soft);border-color:#fed7aa;"><div class="kv-k">Total General</div><div class="kv-v num" style="color:var(--accent-hover);">${fmtMoney(total)}</div></div>
        `;
      };

      const renderElegibles = () => {
        const list = elegiblesPorCliente(form.id_cliente.value);
        if (!list.length) {
          box.innerHTML = `<div class="alert alert-warning"><div>Este cliente no tiene viajes en estado <code>entregado</code> o <code>falso_flete</code> pendientes de facturar.</div></div>`;
          updateTotals();
          return;
        }
        box.innerHTML = `
          <div class="table-wrap">
            <table>
              <thead><tr><th></th><th>Viaje</th><th>Ruta</th><th>Estado</th><th>Flete</th><th>Recargo 5h</th><th>Estadía</th><th>Total</th></tr></thead>
              <tbody>
                ${list
                  .map(
                    (v) => `
                  <tr>
                    <td><input type="checkbox" name="viaje_ids" value="${v.id_viaje}" checked /></td>
                    <td class="mono">#${v.id_viaje}</td>
                    <td>${escapeHtml(v.origen_alias)} → ${escapeHtml(v.destino_alias)}</td>
                    <td>${renderBadge(v.estado)}</td>
                    <td class="num">${fmtMoney(Number(v.subtotal_km) + Number(v.monto_falso_flete))}</td>
                    <td class="num">${fmtMoney(v.monto_recargo_5h)}</td>
                    <td class="num">${fmtMoney(v.monto_penalizacion_estadia)}</td>
                    <td class="num"><strong>${fmtMoney(v.total_viaje)}</strong></td>
                  </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        `;
        box.querySelectorAll('input[name="viaje_ids"]').forEach((chk) => {
          chk.addEventListener("change", updateTotals);
        });
        updateTotals();
      };

      form.id_cliente.addEventListener("change", renderElegibles);
      renderElegibles();

      footerEl.querySelector("#gf-cancel").addEventListener("click", close);
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const viajeIds = Array.from(box.querySelectorAll('input[name="viaje_ids"]:checked')).map((el) =>
          Number(el.value)
        );
        try {
          const res = await api.generarFactura({
            id_cliente: Number(form.id_cliente.value),
            numero_factura: form.numero_factura.value.trim(),
            fecha_emision: form.fecha_emision.value,
            viaje_ids: viajeIds,
            estado_pago: "pendiente",
          });
          showToast(`Factura ${res.factura.numero_factura} emitida con ${res.viajes_vinculados.length} viaje(s).`, "success");
          close();
          if (onSuccess) onSuccess();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    },
  });
}

async function openFacturaCrudModal(factura = null, onSaved = null) {
  const clientes = await api.listTable("clientes");
  const isEdit = Boolean(factura);
  const f = factura || {
    fecha_emision: new Date().toISOString().slice(0, 10),
    subtotal_fletes: 0,
    total_recargos_5h: 0,
    total_penalizaciones: 0,
    total_general: 0,
    estado_pago: "pendiente",
  };

  openModal({
    title: isEdit ? `Editar Factura ${f.numero_factura}` : "Nueva Factura Manual",
    subtitle: "Registro directo sobre la tabla facturas.",
    bodyHtml: `
      <form id="factura-crud-form" class="form-grid">
        <div class="form-field">
          <label>Cliente <span class="req">*</span></label>
          <select name="id_cliente" class="form-control" required>
            ${clientes.map((c) => `<option value="${c.id_cliente}" ${c.id_cliente == f.id_cliente ? "selected" : ""}>${escapeHtml(c.razon_social)}</option>`).join("")}
          </select>
        </div>
        <div class="form-field">
          <label>Número Factura <span class="req">*</span></label>
          <input type="text" name="numero_factura" class="form-control mono" value="${escapeHtml(f.numero_factura || "")}" required />
        </div>
        <div class="form-field">
          <label>Fecha Emisión <span class="req">*</span></label>
          <input type="date" name="fecha_emision" class="form-control" value="${escapeHtml(String(f.fecha_emision || "").slice(0, 10))}" required />
        </div>
        <div class="form-field">
          <label>Estado de Pago <span class="req">*</span></label>
          <select name="estado_pago" class="form-control" required>
            ${["pendiente", "pagada", "anulada"].map((s) => `<option value="${s}" ${f.estado_pago === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>
        <div class="form-field"><label>Subtotal Fletes</label><input type="number" step="0.01" min="0" name="subtotal_fletes" class="form-control" value="${f.subtotal_fletes}" /></div>
        <div class="form-field"><label>Total Recargos 5h</label><input type="number" step="0.01" min="0" name="total_recargos_5h" class="form-control" value="${f.total_recargos_5h}" /></div>
        <div class="form-field"><label>Total Penalizaciones</label><input type="number" step="0.01" min="0" name="total_penalizaciones" class="form-control" value="${f.total_penalizaciones}" /></div>
        <div class="form-field"><label>Total General <span class="req">*</span></label><input type="number" step="0.01" min="0" name="total_general" class="form-control" value="${f.total_general}" required /></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="fc-cancel">Cancelar</button>
      <button type="submit" form="factura-crud-form" class="btn btn-primary">${isEdit ? "Guardar" : "Crear"}</button>
    `,
    onMount: ({ bodyEl, footerEl, close }) => {
      const form = bodyEl.querySelector("#factura-crud-form");
      footerEl.querySelector("#fc-cancel").addEventListener("click", close);
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = formDataToObject(form);
        try {
          if (isEdit) {
            await api.updateRow("facturas", f.id_factura, payload);
            showToast("Factura actualizada.", "success");
          } else {
            await api.createRow("facturas", payload);
            showToast("Factura creada.", "success");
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

export async function renderFacturasView(container) {
  let estadoFilter = "";
  let search = "";

  const draw = async () => {
    container.innerHTML = `<div class="loading-box">Cargando facturas...</div>`;
    const facturas = await api.listFacturasEnriched();
    const filtered = facturas.filter((f) => {
      if (estadoFilter && f.estado_pago !== estadoFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          (f.numero_factura || "").toLowerCase().includes(q) ||
          (f.cliente_nombre || "").toLowerCase().includes(q)
        );
      }
      return true;
    });

    const totalCobrado = facturas.filter((f) => f.estado_pago === "pagada").reduce((a, f) => a + Number(f.total_general), 0);
    const totalPendiente = facturas.filter((f) => f.estado_pago === "pendiente").reduce((a, f) => a + Number(f.total_general), 0);

    const rowsHtml = filtered.length
      ? filtered
          .map(
            (f) => `
            <tr>
              <td class="mono"><strong>${escapeHtml(f.numero_factura)}</strong></td>
              <td><strong>${escapeHtml(f.cliente_nombre)}</strong><div class="form-hint mono">${escapeHtml(f.cliente_ruc)}</div></td>
              <td>${escapeHtml(f.fecha_emision)}</td>
              <td class="num">${f.cantidad_viajes} viaje(s)</td>
              <td class="num">${fmtMoney(f.subtotal_fletes)}</td>
              <td class="num">${fmtMoney(Number(f.total_recargos_5h) + Number(f.total_penalizaciones))}</td>
              <td class="num"><strong>${fmtMoney(f.total_general)}</strong></td>
              <td>${renderBadge(f.estado_pago)}</td>
              <td class="td-actions">
                ${f.estado_pago === "pendiente" ? `<button class="btn btn-success btn-sm" data-pagar="${f.id_factura}">Marcar Pagada</button>` : ""}
                <button class="btn btn-secondary btn-sm" data-edit="${f.id_factura}">Editar</button>
                <button class="btn btn-danger btn-sm" data-del="${f.id_factura}">Eliminar</button>
              </td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="9" class="empty-state">No hay facturas registradas.</td></tr>`;

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Facturas Emitidas</div><div class="kpi-value num">${facturas.length}</div></div>
        <div class="kpi-card"><div class="kpi-label">Monto Cobrado</div><div class="kpi-value num" style="color:var(--emerald)">${fmtMoney(totalCobrado)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Por Cobrar</div><div class="kpi-value num" style="color:var(--amber)">${fmtMoney(totalPendiente)}</div></div>
      </div>

      <div class="toolbar">
        <div class="toolbar-left">
          <input type="search" class="input-search" id="fact-search" placeholder="Buscar factura o cliente..." value="${escapeHtml(search)}" />
          <select class="select-filter" id="fact-filter">
            <option value="">Todos los estados</option>
            <option value="pendiente" ${estadoFilter === "pendiente" ? "selected" : ""}>pendiente</option>
            <option value="pagada" ${estadoFilter === "pagada" ? "selected" : ""}>pagada</option>
            <option value="anulada" ${estadoFilter === "anulada" ? "selected" : ""}>anulada</option>
          </select>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-secondary" id="fact-manual-btn">+ Factura Manual</button>
          <button class="btn btn-primary" id="fact-gen-btn">⚡ Generar desde Viajes</button>
        </div>
      </div>

      <div class="card">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>N° Factura</th><th>Cliente</th><th>Emisión</th><th>Viajes</th>
                <th>Subtotal Fletes</th><th>Recargos / Penaliz.</th><th>Total General</th><th>Estado</th><th>Acciones</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelector("#fact-search").addEventListener("input", (e) => {
      search = e.target.value;
      draw();
    });
    container.querySelector("#fact-filter").addEventListener("change", (e) => {
      estadoFilter = e.target.value;
      draw();
    });
    container.querySelector("#fact-gen-btn").addEventListener("click", () => openGenerarFacturaModal(draw));
    container.querySelector("#fact-manual-btn").addEventListener("click", () => openFacturaCrudModal(null, draw));

    container.querySelectorAll("[data-pagar]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await api.updateRow("facturas", Number(btn.dataset.pagar), { estado_pago: "pagada" });
          showToast("Factura marcada como pagada.", "success");
          draw();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    });

    container.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const f = facturas.find((x) => x.id_factura === Number(btn.dataset.edit));
        openFacturaCrudModal(f, draw);
      });
    });

    container.querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.dataset.del);
        confirmDelete(`Factura #${id}`, async () => {
          await api.deleteRow("facturas", id);
          showToast("Factura eliminada.", "success");
          draw();
        });
      });
    });
  };

  await draw();
}
