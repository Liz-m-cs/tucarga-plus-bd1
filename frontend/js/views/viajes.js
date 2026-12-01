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

const VIAJE_ESTADOS = ["cotizado", "programado", "en_transito", "entregado", "falso_flete", "facturado", "cancelado"];

async function loadViajeRefs() {
  const [clientes, direcciones, vehiculos, categorias, conductores, facturas, viajes] = await Promise.all([
    api.listTable("clientes"),
    api.listTable("direcciones"),
    api.listTable("vehiculos"),
    api.listTable("categorias_vehiculo"),
    api.listTable("conductores"),
    api.listTable("facturas"),
    api.listTable("viajes"),
  ]);
  const catMap = Object.fromEntries(categorias.map((c) => [c.id_categoria, c]));
  return { clientes, direcciones, vehiculos, categorias, catMap, conductores, facturas, viajes };
}

export async function openViajeFormModal(viajeExistente = null, onSaved = null) {
  const refs = await loadViajeRefs();
  const isEdit = Boolean(viajeExistente);
  const v = viajeExistente || {
    estado: "cotizado",
    tipo_tarifa_ruta: "solo_ida",
    anticipo_pagado: false,
    minutos_detencion_averia: 0,
    minutos_estadia_excedente: 0,
    monto_penalizacion_estadia: 0,
    monto_falso_flete: 0,
    subtotal_km: 0,
    aplica_recargo_5h: false,
    monto_recargo_5h: 0,
    total_viaje: 0,
  };

  const clientOpts = refs.clientes
    .map((c) => `<option value="${c.id_cliente}" ${c.id_cliente == v.id_cliente ? "selected" : ""}>${escapeHtml(c.razon_social)} (${c.requiere_anticipo ? "Req. anticipo" : "Crédito"})</option>`)
    .join("");

  const dirOpts = (selectedId) =>
    refs.direcciones
      .map((d) => {
        const cli = refs.clientes.find((c) => c.id_cliente === d.id_cliente);
        return `<option value="${d.id_direccion}" data-cliente="${d.id_cliente}" ${d.id_direccion == selectedId ? "selected" : ""}>
                  ${escapeHtml(d.alias_sitio)} [${d.tipo_zona}] — ${escapeHtml(cli?.razon_social || "")}
                </option>`;
      })
      .join("");

  const vehOpts = refs.vehiculos
    .map((vh) => {
      const cat = refs.catMap[vh.id_categoria];
      return `<option value="${vh.id_vehiculo}" ${vh.id_vehiculo == v.id_vehiculo ? "selected" : ""}>
                ${escapeHtml(vh.placa)} · ${escapeHtml(cat?.nombre || "")} (${vh.estado}, lic. ${escapeHtml(cat?.categoria_licencia_requerida || "")})
              </option>`;
    })
    .join("");

  const condOpts = refs.conductores
    .map((cd) => `<option value="${cd.id_conductor}" ${cd.id_conductor == v.id_conductor ? "selected" : ""}>
                    ${escapeHtml(cd.nombre_completo)} · Lic ${escapeHtml(cd.categoria_licencia)} (${cd.estado})
                  </option>`)
    .join("");

  const backhaulOpts = [
    `<option value="">— Sin backhaul —</option>`,
    ...refs.viajes
      .filter((other) => other.id_viaje !== v.id_viaje)
      .map((other) => `<option value="${other.id_viaje}" ${other.id_viaje == v.id_viaje_anterior_backhaul ? "selected" : ""}>Viaje #${other.id_viaje} (${other.estado})</option>`),
  ].join("");

  const factOpts = [
    `<option value="">— Sin factura asignada —</option>`,
    ...refs.facturas.map((f) => `<option value="${f.id_factura}" ${f.id_factura == v.id_factura ? "selected" : ""}>${escapeHtml(f.numero_factura)} (${f.estado_pago})</option>`),
  ].join("");

  openModal({
    title: isEdit ? `Editar Viaje #${v.id_viaje}` : "Registrar Nuevo Viaje",
    subtitle: "Operación TuCarga+: asigna unidad, conductor, ruta y calcula tarifas.",
    wide: true,
    bodyHtml: `
      <form id="viaje-form">
        <div id="viaje-smart-warning"></div>
        <div class="form-grid">
          <div class="form-field">
            <label>Cliente <span class="req">*</span></label>
            <select name="id_cliente" class="form-control" required>${clientOpts}</select>
          </div>
          <div class="form-field">
            <label>Estado del Viaje <span class="req">*</span></label>
            <select name="estado" class="form-control" required>
              ${VIAJE_ESTADOS.map((e) => `<option value="${e}" ${v.estado === e ? "selected" : ""}>${e}</option>`).join("")}
            </select>
          </div>
          <div class="form-field">
            <label>Vehículo <span class="req">*</span></label>
            <select name="id_vehiculo" class="form-control" required>${vehOpts}</select>
          </div>
          <div class="form-field">
            <label>Conductor <span class="req">*</span></label>
            <select name="id_conductor" class="form-control" required>${condOpts}</select>
          </div>
          <div class="form-field">
            <label>Dirección Origen <span class="req">*</span></label>
            <select name="id_direccion_origen" class="form-control" required>${dirOpts(v.id_direccion_origen)}</select>
          </div>
          <div class="form-field">
            <label>Dirección Destino <span class="req">*</span></label>
            <select name="id_direccion_destino" class="form-control" required>${dirOpts(v.id_direccion_destino)}</select>
          </div>
          <div class="form-field">
            <label>Tipo Tarifa Ruta <span class="req">*</span></label>
            <select name="tipo_tarifa_ruta" class="form-control" required>
              <option value="solo_ida" ${v.tipo_tarifa_ruta === "solo_ida" ? "selected" : ""}>solo_ida (Urbana)</option>
              <option value="ida_y_vuelta" ${v.tipo_tarifa_ruta === "ida_y_vuelta" ? "selected" : ""}>ida_y_vuelta (Rural / Retorno vacío)</option>
            </select>
          </div>
          <div class="form-field">
            <label>Distancia Pactada (km) <span class="req">*</span></label>
            <input type="number" step="0.01" min="0.1" name="distancia_pactada_km" class="form-control" value="${v.distancia_pactada_km ?? 25}" required />
          </div>
          <div class="form-field">
            <label>Tarifa Km Aplicada (S/) <span class="req">*</span></label>
            <input type="number" step="0.01" min="0.01" name="tarifa_km_aplicada" class="form-control" value="${v.tarifa_km_aplicada ?? 8.5}" required />
          </div>
          <div class="form-field">
            <label>% Anticipo (50–100 o vacío)</label>
            <input type="number" step="0.01" min="50" max="100" name="porcentaje_anticipo" class="form-control" value="${v.porcentaje_anticipo ?? ""}" placeholder="Ej. 60" />
          </div>
          <div class="form-field">
            <label>Viaje Anterior (Backhaul)</label>
            <select name="id_viaje_anterior_backhaul" class="form-control">${backhaulOpts}</select>
          </div>
          <div class="form-field">
            <label>Factura Asociada</label>
            <select name="id_factura" class="form-control">${factOpts}</select>
          </div>
        </div>

        <hr style="border:0;border-top:1px solid var(--border);margin:16px 0;" />
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:10px;flex-wrap:wrap;">
          <strong>Odómetros, Tiempos, Estadía y Liquidación</strong>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-calc-tarifas">⚡ Calcular Tarifas Automáticamente</button>
        </div>

        <div class="form-grid-3">
          <div class="form-field">
            <label>Odómetro Inicio (km)</label>
            <input type="number" step="0.01" min="0" name="odometro_inicio" class="form-control" value="${v.odometro_inicio ?? ""}" />
          </div>
          <div class="form-field">
            <label>Odómetro Fin (km)</label>
            <input type="number" step="0.01" min="0" name="odometro_fin" class="form-control" value="${v.odometro_fin ?? ""}" />
          </div>
          <div class="form-field">
            <label>Min. Detención Avería</label>
            <input type="number" min="0" name="minutos_detencion_averia" class="form-control" value="${v.minutos_detencion_averia ?? 0}" />
          </div>

          <div class="form-field">
            <label>Inicio de Ruta</label>
            <input type="datetime-local" name="fecha_hora_inicio_ruta" class="form-control" value="${toDatetimeLocalValue(v.fecha_hora_inicio_ruta)}" />
          </div>
          <div class="form-field">
            <label>Fin de Ruta</label>
            <input type="datetime-local" name="fecha_hora_fin_ruta" class="form-control" value="${toDatetimeLocalValue(v.fecha_hora_fin_ruta)}" />
          </div>
          <div class="form-field">
            <label>Llegada a Destino</label>
            <input type="datetime-local" name="fecha_hora_llegada_destino" class="form-control" value="${toDatetimeLocalValue(v.fecha_hora_llegada_destino)}" />
          </div>

          <div class="form-field">
            <label>Liberación Vehículo</label>
            <input type="datetime-local" name="fecha_hora_liberacion_vehiculo" class="form-control" value="${toDatetimeLocalValue(v.fecha_hora_liberacion_vehiculo)}" />
          </div>
          <div class="form-field">
            <label>Min. Estadía Excedente</label>
            <input type="number" min="0" name="minutos_estadia_excedente" class="form-control" value="${v.minutos_estadia_excedente ?? 0}" />
          </div>
          <div class="form-field">
            <label>Penalización Estadía (S/)</label>
            <input type="number" step="0.01" min="0" name="monto_penalizacion_estadia" class="form-control" value="${v.monto_penalizacion_estadia ?? 0}" />
          </div>

          <div class="form-field">
            <label>Subtotal Km (S/)</label>
            <input type="number" step="0.01" min="0" name="subtotal_km" class="form-control" value="${v.subtotal_km ?? 0}" />
          </div>
          <div class="form-field">
            <label>Monto Recargo &gt;5h (S/)</label>
            <input type="number" step="0.01" min="0" name="monto_recargo_5h" class="form-control" value="${v.monto_recargo_5h ?? 0}" />
          </div>
          <div class="form-field">
            <label>Monto Falso Flete (S/)</label>
            <input type="number" step="0.01" min="0" name="monto_falso_flete" class="form-control" value="${v.monto_falso_flete ?? 0}" />
          </div>

          <div class="form-field">
            <label>Total Viaje (S/)</label>
            <input type="number" step="0.01" min="0" name="total_viaje" class="form-control" value="${v.total_viaje ?? 0}" style="font-weight:700;" />
          </div>
          <div class="form-field" style="justify-content:end;">
            <label class="check-field"><input type="checkbox" name="anticipo_pagado" ${v.anticipo_pagado ? "checked" : ""} /> Anticipo Pagado</label>
          </div>
          <div class="form-field" style="justify-content:end;">
            <label class="check-field"><input type="checkbox" name="aplica_recargo_5h" ${v.aplica_recargo_5h ? "checked" : ""} /> Aplica Recargo &gt;5h</label>
          </div>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="viaje-cancel-btn">Cancelar</button>
      <button type="submit" form="viaje-form" class="btn btn-primary">${isEdit ? "Guardar Cambios" : "Crear Viaje"}</button>
    `,
    onMount: ({ bodyEl, footerEl, close }) => {
      const form = bodyEl.querySelector("#viaje-form");
      const warnBox = bodyEl.querySelector("#viaje-smart-warning");

      const updateCompatibilityAlerts = () => {
        const veh = refs.vehiculos.find((x) => x.id_vehiculo == form.id_vehiculo.value);
        const cat = veh ? refs.catMap[veh.id_categoria] : null;
        const cond = refs.conductores.find((x) => x.id_conductor == form.id_conductor.value);
        const cli = refs.clientes.find((x) => x.id_cliente == form.id_cliente.value);
        const msgs = [];
        if (cat && cond && cond.categoria_licencia !== cat.categoria_licencia_requerida) {
          msgs.push(`El vehículo (${cat.nombre}) requiere licencia <strong>${escapeHtml(cat.categoria_licencia_requerida)}</strong>, y el conductor tiene <strong>${escapeHtml(cond.categoria_licencia)}</strong>.`);
        }
        if (cond && cond.estado !== "activo") {
          msgs.push(`El conductor está en estado <strong>${escapeHtml(cond.estado)}</strong>.`);
        }
        if (veh && !veh.limpieza_verificada) {
          msgs.push(`La unidad ${escapeHtml(veh.placa)} no tiene limpieza verificada.`);
        }
        if (cli && cli.requiere_anticipo && !form.anticipo_pagado.checked) {
          msgs.push(`${escapeHtml(cli.razon_social)} requiere anticipo (50%–100%).`);
        }
        warnBox.innerHTML = msgs.length
          ? `<div class="alert alert-warning"><div><strong>Validaciones operativas:</strong><br/>${msgs.join("<br/>")}</div></div>`
          : "";
      };

      ["id_cliente", "id_vehiculo", "id_conductor", "anticipo_pagado"].forEach((name) => {
        form[name].addEventListener("change", updateCompatibilityAlerts);
      });
      updateCompatibilityAlerts();

      bodyEl.querySelector("#btn-calc-tarifas").addEventListener("click", async () => {
        try {
          const payload = formDataToObject(
            form,
            ["anticipo_pagado", "aplica_recargo_5h"],
            [
              "porcentaje_anticipo", "id_factura", "id_viaje_anterior_backhaul",
              "odometro_inicio", "odometro_fin", "fecha_hora_inicio_ruta",
              "fecha_hora_fin_ruta", "fecha_hora_llegada_destino", "fecha_hora_liberacion_vehiculo",
            ]
          );
          const calc = await api.calcularTarifas(payload);
          form.tarifa_km_aplicada.value = calc.tarifa_km_aplicada;
          form.subtotal_km.value = calc.subtotal_km;
          form.aplica_recargo_5h.checked = Boolean(calc.aplica_recargo_5h);
          form.monto_recargo_5h.value = calc.monto_recargo_5h;
          form.minutos_estadia_excedente.value = calc.minutos_estadia_excedente;
          form.monto_penalizacion_estadia.value = calc.monto_penalizacion_estadia;
          form.total_viaje.value = calc.total_viaje;
          showToast(`Tarifas calculadas (Total: ${fmtMoney(calc.total_viaje)})`, "success");
        } catch (err) {
          showToast(err.message, "error");
        }
      });

      footerEl.querySelector("#viaje-cancel-btn").addEventListener("click", close);
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = formDataToObject(
          form,
          ["anticipo_pagado", "aplica_recargo_5h"],
          [
            "porcentaje_anticipo", "id_factura", "id_viaje_anterior_backhaul",
            "odometro_inicio", "odometro_fin", "fecha_hora_inicio_ruta",
            "fecha_hora_fin_ruta", "fecha_hora_llegada_destino", "fecha_hora_liberacion_vehiculo",
          ]
        );
        try {
          if (isEdit) {
            await api.updateRow("viajes", v.id_viaje, payload);
            showToast(`Viaje #${v.id_viaje} actualizado.`, "success");
          } else {
            const created = await api.createRow("viajes", payload);
            showToast(`Viaje #${created.id_viaje} registrado.`, "success");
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

export async function openViajeExpedienteModal(idViaje, onRefreshList = null) {
  const exp = await api.getViajeExpediente(idViaje);
  const materiales = await api.listTable("tipos_material");
  const { viaje: v, cargas, incidentes, evidencia_pod: pod, checklist_retorno: chk, capacidad } = exp;

  const tonPct = Math.min(100, Math.round((capacidad.actual_ton / Math.max(0.01, capacidad.max_ton)) * 100));
  const m3Pct = Math.min(100, Math.round((capacidad.actual_m3 / Math.max(0.01, capacidad.max_m3)) * 100));

  openModal({
    title: `Expediente del Viaje #${v.id_viaje} · ${v.cliente_nombre}`,
    subtitle: `${v.origen_alias} → ${v.destino_alias} (${v.vehiculo_placa} · ${v.conductor_nombre})`,
    wide: true,
    bodyHtml: `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap;">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          ${renderBadge(v.estado)}
          ${renderBadge(v.tipo_tarifa_ruta)}
          ${v.numero_factura ? `<span class="badge badge-accent mono">Factura ${escapeHtml(v.numero_factura)}</span>` : ""}
          ${v.id_viaje_anterior_backhaul ? `<span class="badge badge-indigo">Backhaul de #${v.id_viaje_anterior_backhaul}</span>` : ""}
        </div>
        <button class="btn btn-secondary btn-sm" id="exp-edit-viaje">Editar Viaje</button>
      </div>

      <div class="tabs" id="exp-tabs">
        <button class="tab-btn active" data-tab="resumen">Resumen y Finanzas</button>
        <button class="tab-btn" data-tab="carga">Carga (${cargas.length})</button>
        <button class="tab-btn" data-tab="incidentes">Incidentes (${incidentes.length})</button>
        <button class="tab-btn" data-tab="pod">POD &amp; Checklist Retorno</button>
      </div>

      <!-- TAB 1: Resumen -->
      <div class="exp-panel" data-panel="resumen">
        <div class="kv-grid" style="margin-bottom:16px;">
          <div class="kv-box"><div class="kv-k">Distancia / Tarifa</div><div class="kv-v num">${fmtNum(v.distancia_pactada_km)} km · ${fmtMoney(v.tarifa_km_aplicada)}/km</div></div>
          <div class="kv-box"><div class="kv-k">Subtotal Km</div><div class="kv-v num">${fmtMoney(v.subtotal_km)}</div></div>
          <div class="kv-box"><div class="kv-k">Recargo &gt;5h</div><div class="kv-v num">${v.aplica_recargo_5h ? fmtMoney(v.monto_recargo_5h) : "No aplica"}</div></div>
          <div class="kv-box"><div class="kv-k">Penalización Estadía</div><div class="kv-v num">${fmtMoney(v.monto_penalizacion_estadia)} (${v.minutos_estadia_excedente} min)</div></div>
          <div class="kv-box"><div class="kv-k">Falso Flete</div><div class="kv-v num">${fmtMoney(v.monto_falso_flete)}</div></div>
          <div class="kv-box" style="background:var(--accent-soft);border-color:#fed7aa;"><div class="kv-k">Total Viaje</div><div class="kv-v num" style="color:var(--accent-hover);">${fmtMoney(v.total_viaje)}</div></div>
        </div>
        <div class="kv-grid">
          <div class="kv-box"><div class="kv-k">Odómetro Inicio → Fin</div><div class="kv-v mono">${v.odometro_inicio ?? "—"} → ${v.odometro_fin ?? "—"}</div></div>
          <div class="kv-box"><div class="kv-k">Inicio → Fin Ruta</div><div class="kv-v" style="font-size:12.5px;">${escapeHtml(v.fecha_hora_inicio_ruta || "—")}<br/>→ ${escapeHtml(v.fecha_hora_fin_ruta || "—")}</div></div>
          <div class="kv-box"><div class="kv-k">Llegada → Liberación</div><div class="kv-v" style="font-size:12.5px;">${escapeHtml(v.fecha_hora_llegada_destino || "—")}<br/>→ ${escapeHtml(v.fecha_hora_liberacion_vehiculo || "—")}</div></div>
          <div class="kv-box"><div class="kv-k">Detención Avería / Anticipo</div><div class="kv-v">${v.minutos_detencion_averia} min · ${v.anticipo_pagado ? "Anticipo pagado" : v.porcentaje_anticipo ? `Pendiente (${v.porcentaje_anticipo}%)` : "Sin anticipo"}</div></div>
        </div>
      </div>

      <!-- TAB 2: Carga -->
      <div class="exp-panel hidden" data-panel="carga">
        <div class="grid-equal" style="margin-bottom:14px;">
          <div class="kv-box">
            <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px;">
              <strong>Peso Total: ${fmtNum(capacidad.actual_ton)} / ${fmtNum(capacidad.max_ton)} Ton</strong>
              <span>${capacidad.excede_ton ? "⚠️ Excede capacidad" : `${tonPct}%`}</span>
            </div>
            <div class="progress-track"><div class="progress-fill ${capacidad.excede_ton ? "over" : tonPct > 85 ? "warn" : ""}" style="width:${tonPct}%"></div></div>
          </div>
          <div class="kv-box">
            <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px;">
              <strong>Volumen Total: ${fmtNum(capacidad.actual_m3)} / ${fmtNum(capacidad.max_m3)} m³</strong>
              <span>${capacidad.excede_m3 ? "⚠️ Excede capacidad" : `${m3Pct}%`}</span>
            </div>
            <div class="progress-track"><div class="progress-fill ${capacidad.excede_m3 ? "over" : m3Pct > 85 ? "warn" : ""}" style="width:${m3Pct}%"></div></div>
          </div>
        </div>

        <div class="table-wrap" style="margin-bottom:16px;">
          <table>
            <thead><tr><th>ID</th><th>Material</th><th>Cantidad</th><th>Peso (Ton)</th><th>Volumen (m³)</th><th>Observaciones</th><th></th></tr></thead>
            <tbody>
              ${
                cargas.length
                  ? cargas.map((c) => `
                    <tr>
                      <td class="mono">#${c.id_detalle}</td>
                      <td><strong>${escapeHtml(c.material_nombre)}</strong></td>
                      <td class="num">${fmtNum(c.cantidad)} ${escapeHtml(c.unidad_medida)}</td>
                      <td class="num">${fmtNum(c.peso_toneladas)}</td>
                      <td class="num">${fmtNum(c.volumen_m3)}</td>
                      <td>${escapeHtml(c.observaciones || "—")}</td>
                      <td><button class="btn btn-danger btn-sm" data-del-carga="${c.id_detalle}">Quitar</button></td>
                    </tr>`).join("")
                  : `<tr><td colspan="7" class="empty-state">Sin ítems de carga registrados.</td></tr>`
              }
            </tbody>
          </table>
        </div>

        <form id="add-carga-form" class="kv-box">
          <strong style="display:block;margin-bottom:10px;">+ Agregar Material al Viaje</strong>
          <div class="form-grid-3">
            <div class="form-field">
              <label>Material</label>
              <select name="id_material" class="form-control" required>
                ${materiales.map((m) => `<option value="${m.id_material}">${escapeHtml(m.nombre)} (${escapeHtml(m.unidad_medida)})</option>`).join("")}
              </select>
            </div>
            <div class="form-field"><label>Cantidad</label><input type="number" step="0.01" min="0.01" name="cantidad" class="form-control" required /></div>
            <div class="form-field"><label>Peso (Ton)</label><input type="number" step="0.01" min="0.01" name="peso_toneladas" class="form-control" required /></div>
            <div class="form-field"><label>Volumen (m³)</label><input type="number" step="0.01" min="0.01" name="volumen_m3" class="form-control" required /></div>
            <div class="form-field col-span-2"><label>Observaciones</label><input type="text" name="observaciones" class="form-control" placeholder="Ej. Lona impermeable colocada" /></div>
          </div>
          <div style="margin-top:10px;text-align:right;"><button class="btn btn-primary btn-sm" type="submit">Agregar Carga</button></div>
        </form>
      </div>

      <!-- TAB 3: Incidentes -->
      <div class="exp-panel hidden" data-panel="incidentes">
        <div class="table-wrap" style="margin-bottom:16px;">
          <table>
            <thead><tr><th>ID</th><th>Tipo</th><th>Inicio</th><th>Resolución</th><th>Descripción</th><th>Acciones</th></tr></thead>
            <tbody>
              ${
                incidentes.length
                  ? incidentes.map((inc) => `
                    <tr>
                      <td class="mono">#${inc.id_incidente}</td>
                      <td>${renderBadge(inc.tipo_incidente)}</td>
                      <td style="font-size:12px;">${escapeHtml(inc.fecha_hora_inicio)}</td>
                      <td style="font-size:12px;">${inc.fecha_hora_resolucion ? escapeHtml(inc.fecha_hora_resolucion) : '<span class="badge badge-rose">Abierto</span>'}</td>
                      <td>${escapeHtml(inc.descripcion)}</td>
                      <td class="td-actions">
                        ${!inc.fecha_hora_resolucion ? `<button class="btn btn-success btn-sm" data-resolve-inc="${inc.id_incidente}">Resolver ahora</button>` : ""}
                        <button class="btn btn-danger btn-sm" data-del-inc="${inc.id_incidente}">Eliminar</button>
                      </td>
                    </tr>`).join("")
                  : `<tr><td colspan="6" class="empty-state">No hay incidentes registrados en este viaje.</td></tr>`
              }
            </tbody>
          </table>
        </div>

        <form id="add-incidente-form" class="kv-box">
          <strong style="display:block;margin-bottom:10px;">+ Reportar Incidente</strong>
          <div class="form-grid-3">
            <div class="form-field">
              <label>Tipo de Incidente</label>
              <select name="tipo_incidente" class="form-control" required>
                <option value="averia_mecanica">averia_mecanica</option>
                <option value="desvio_ruta">desvio_ruta</option>
                <option value="acceso_bloqueado">acceso_bloqueado</option>
              </select>
            </div>
            <div class="form-field"><label>Fecha/Hora Inicio</label><input type="datetime-local" name="fecha_hora_inicio" class="form-control" value="${toDatetimeLocalValue(new Date().toISOString())}" required /></div>
            <div class="form-field"><label>Fecha/Hora Resolución (opcional)</label><input type="datetime-local" name="fecha_hora_resolucion" class="form-control" /></div>
            <div class="form-field col-span-3"><label>Descripción</label><textarea name="descripcion" class="form-control" required placeholder="Detalle del incidente..."></textarea></div>
          </div>
          <div style="margin-top:10px;text-align:right;"><button class="btn btn-primary btn-sm" type="submit">Registrar Incidente</button></div>
        </form>
      </div>

      <!-- TAB 4: POD & Checklist -->
      <div class="exp-panel hidden" data-panel="pod">
        <div class="grid-equal">
          <form id="pod-form" class="kv-box">
            <strong style="display:block;margin-bottom:10px;">Evidencia de Entrega (POD · 1:1)</strong>
            <div class="form-grid" style="grid-template-columns:1fr;">
              <div class="form-field"><label>URL Foto Guía Sellada <span class="req">*</span></label><input type="text" name="url_foto_guia_sellada" class="form-control" value="${escapeHtml(pod?.url_foto_guia_sellada || `https://storage.tucargaplus.local/pod/viaje${v.id_viaje}_guia.jpg`)}" required /></div>
              <div class="form-field"><label>URL Foto Descarga en Obra</label><input type="text" name="url_foto_descarga_obra" class="form-control" value="${escapeHtml(pod?.url_foto_descarga_obra || "")}" /></div>
              <div class="form-field"><label>Nombre Receptor en Obra <span class="req">*</span></label><input type="text" name="nombre_receptor_obra" class="form-control" value="${escapeHtml(pod?.nombre_receptor_obra || "")}" required /></div>
              <div class="form-field"><label>Documento Receptor</label><input type="text" name="documento_receptor" class="form-control" value="${escapeHtml(pod?.documento_receptor || "")}" /></div>
              <div class="form-field"><label>Fecha/Hora Registro <span class="req">*</span></label><input type="datetime-local" name="fecha_hora_registro" class="form-control" value="${toDatetimeLocalValue(pod?.fecha_hora_registro || new Date().toISOString())}" required /></div>
              <div class="form-grid">
                <div class="form-field"><label>Latitud GPS</label><input type="number" step="0.0000001" name="latitud_gps" class="form-control" value="${pod?.latitud_gps ?? ""}" /></div>
                <div class="form-field"><label>Longitud GPS</label><input type="number" step="0.0000001" name="longitud_gps" class="form-control" value="${pod?.longitud_gps ?? ""}" /></div>
              </div>
            </div>
            <div style="margin-top:12px;display:flex;justify-content:space-between;">
              ${pod ? `<button type="button" class="btn btn-danger btn-sm" id="del-pod-btn">Eliminar POD</button>` : `<span></span>`}
              <button type="submit" class="btn btn-primary btn-sm">${pod ? "Actualizar POD" : "Guardar POD"}</button>
            </div>
          </form>

          <form id="checklist-form" class="kv-box">
            <strong style="display:block;margin-bottom:10px;">Checklist de Retorno Vehículo (1:1)</strong>
            <div class="form-grid" style="grid-template-columns:1fr;">
              <input type="hidden" name="id_vehiculo" value="${v.id_vehiculo}" />
              <div class="form-field"><label>Vehículo Inspeccionado</label><input type="text" class="form-control" value="${escapeHtml(v.vehiculo_placa)} (ID ${v.id_vehiculo})" disabled /></div>
              <label class="check-field"><input type="checkbox" name="tolva_limpia" ${chk ? (chk.tolva_limpia ? "checked" : "") : "checked"} /> Tolva Limpia</label>
              <label class="check-field"><input type="checkbox" name="sin_danos_maquinaria_cliente" ${chk ? (chk.sin_danos_maquinaria_cliente ? "checked" : "") : "checked"} /> Sin Daños a Maquinaria del Cliente</label>
              <div class="form-field"><label>Fecha/Hora Inspección <span class="req">*</span></label><input type="datetime-local" name="fecha_hora_inspeccion" class="form-control" value="${toDatetimeLocalValue(chk?.fecha_hora_inspeccion || new Date().toISOString())}" required /></div>
              <div class="form-field"><label>Observaciones de Retorno</label><textarea name="observaciones_retorno" class="form-control">${escapeHtml(chk?.observaciones_retorno || "")}</textarea></div>
            </div>
            <div style="margin-top:12px;display:flex;justify-content:space-between;">
              ${chk ? `<button type="button" class="btn btn-danger btn-sm" id="del-chk-btn">Eliminar Checklist</button>` : `<span></span>`}
              <button type="submit" class="btn btn-primary btn-sm">${chk ? "Actualizar Checklist" : "Guardar Checklist"}</button>
            </div>
          </form>
        </div>
      </div>
    `,
    onMount: ({ bodyEl }) => {
      const switchTab = (tabName) => {
        bodyEl.querySelectorAll("#exp-tabs .tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
        bodyEl.querySelectorAll(".exp-panel").forEach((p) => p.classList.toggle("hidden", p.dataset.panel !== tabName));
      };
      bodyEl.querySelectorAll("#exp-tabs .tab-btn").forEach((btn) => {
        btn.addEventListener("click", () => switchTab(btn.dataset.tab));
      });

      const refreshAll = async (stayTab) => {
        await openViajeExpedienteModal(idViaje, onRefreshList);
        const tabs = document.querySelectorAll("#exp-tabs .tab-btn");
        tabs.forEach((b) => {
          if (b.dataset.tab === stayTab) b.click();
        });
        if (onRefreshList) onRefreshList();
      };

      bodyEl.querySelector("#exp-edit-viaje").addEventListener("click", () => {
        openViajeFormModal(v, async () => {
          if (onRefreshList) onRefreshList();
          await openViajeExpedienteModal(idViaje, onRefreshList);
        });
      });

      bodyEl.querySelector("#add-carga-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = formDataToObject(e.target, [], ["observaciones"]);
        payload.id_viaje = idViaje;
        try {
          await api.createRow("detalle_carga_viaje", payload);
          showToast("Material agregado al viaje.", "success");
          await refreshAll("carga");
        } catch (err) {
          showToast(err.message, "error");
        }
      });

      bodyEl.querySelectorAll("[data-del-carga]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            await api.deleteRow("detalle_carga_viaje", Number(btn.dataset.delCarga));
            showToast("Ítem de carga eliminado.", "success");
            await refreshAll("carga");
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      });

      bodyEl.querySelector("#add-incidente-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = formDataToObject(e.target, [], ["fecha_hora_resolucion"]);
        payload.id_viaje = idViaje;
        try {
          await api.createRow("incidentes_viaje", payload);
          showToast("Incidente registrado.", "success");
          await refreshAll("incidentes");
        } catch (err) {
          showToast(err.message, "error");
        }
      });

      bodyEl.querySelectorAll("[data-resolve-inc]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            const nowIso = new Date().toISOString().slice(0, 19).replace("T", " ");
            await api.updateRow("incidentes_viaje", Number(btn.dataset.resolveInc), { fecha_hora_resolucion: nowIso });
            showToast("Incidente marcado como resuelto.", "success");
            await refreshAll("incidentes");
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      });

      bodyEl.querySelectorAll("[data-del-inc]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            await api.deleteRow("incidentes_viaje", Number(btn.dataset.delInc));
            showToast("Incidente eliminado.", "success");
            await refreshAll("incidentes");
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      });

      bodyEl.querySelector("#pod-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = formDataToObject(
          e.target,
          [],
          ["url_foto_descarga_obra", "documento_receptor", "latitud_gps", "longitud_gps"]
        );
        payload.id_viaje = idViaje;
        try {
          if (pod) {
            await api.updateRow("evidencias_entrega_pod", pod.id_evidencia, payload);
            showToast("Evidencia POD actualizada.", "success");
          } else {
            await api.createRow("evidencias_entrega_pod", payload);
            showToast("Evidencia POD registrada.", "success");
          }
          await refreshAll("pod");
        } catch (err) {
          showToast(err.message, "error");
        }
      });

      bodyEl.querySelector("#del-pod-btn")?.addEventListener("click", async () => {
        try {
          await api.deleteRow("evidencias_entrega_pod", pod.id_evidencia);
          showToast("Evidencia POD eliminada.", "success");
          await refreshAll("pod");
        } catch (err) {
          showToast(err.message, "error");
        }
      });

      bodyEl.querySelector("#checklist-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = formDataToObject(
          e.target,
          ["tolva_limpia", "sin_danos_maquinaria_cliente"],
          ["observaciones_retorno"]
        );
        payload.id_viaje = idViaje;
        payload.id_vehiculo = v.id_vehiculo;
        try {
          if (chk) {
            await api.updateRow("checklist_retorno_vehiculo", chk.id_checklist, payload);
            showToast("Checklist actualizado.", "success");
          } else {
            await api.createRow("checklist_retorno_vehiculo", payload);
            showToast("Checklist de retorno guardado.", "success");
          }
          await refreshAll("pod");
        } catch (err) {
          showToast(err.message, "error");
        }
      });

      bodyEl.querySelector("#del-chk-btn")?.addEventListener("click", async () => {
        try {
          await api.deleteRow("checklist_retorno_vehiculo", chk.id_checklist);
          showToast("Checklist eliminado.", "success");
          await refreshAll("pod");
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    },
  });
}

export async function renderViajesView(container, ctx, params = {}) {
  let estadoFilter = params.estado || "";
  let searchText = "";

  const draw = async () => {
    container.innerHTML = `<div class="loading-box">Cargando viajes...</div>`;
    const viajes = await api.listViajesEnriched({ estado: estadoFilter || undefined });

    const filtered = viajes.filter((v) => {
      if (!searchText) return true;
      const q = searchText.toLowerCase();
      return (
        String(v.id_viaje).includes(q) ||
        (v.cliente_nombre || "").toLowerCase().includes(q) ||
        (v.vehiculo_placa || "").toLowerCase().includes(q) ||
        (v.conductor_nombre || "").toLowerCase().includes(q) ||
        (v.origen_alias || "").toLowerCase().includes(q) ||
        (v.destino_alias || "").toLowerCase().includes(q)
      );
    });

    const rowsHtml = filtered.length
      ? filtered
          .map(
            (v) => `
            <tr>
              <td class="mono"><strong>#${v.id_viaje}</strong>${v.id_viaje_anterior_backhaul ? `<br/><span class="form-hint">BH #${v.id_viaje_anterior_backhaul}</span>` : ""}</td>
              <td>
                <strong>${escapeHtml(v.cliente_nombre)}</strong>
                <div class="form-hint">${escapeHtml(v.origen_alias)} → ${escapeHtml(v.destino_alias)} (${escapeHtml(v.destino_tipo_zona)})</div>
              </td>
              <td>
                <span class="mono"><strong>${escapeHtml(v.vehiculo_placa)}</strong></span> · ${escapeHtml(v.categoria_nombre)}
                <div class="form-hint">${escapeHtml(v.conductor_nombre)} (${escapeHtml(v.conductor_licencia)})</div>
              </td>
              <td class="num">
                <strong>${fmtNum(v.distancia_pactada_km)} km</strong>
                <div class="form-hint">${v.items_carga} ítems · ${fmtNum(v.carga_total_ton)}t / ${fmtNum(v.carga_total_m3)}m³</div>
              </td>
              <td>
                ${renderBadge(v.estado)}
                <div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap;">
                  ${v.tiene_pod ? `<span class="badge badge-emerald">POD</span>` : ""}
                  ${v.tiene_checklist ? `<span class="badge badge-indigo">CHK</span>` : ""}
                  ${v.incidentes_abiertos > 0 ? `<span class="badge badge-rose">${v.incidentes_abiertos} inc.</span>` : ""}
                </div>
              </td>
              <td class="num">
                <strong>${fmtMoney(v.total_viaje)}</strong>
                <div class="form-hint">${v.numero_factura ? escapeHtml(v.numero_factura) : "Sin facturar"}</div>
              </td>
              <td class="td-actions">
                <button class="btn btn-primary btn-sm" data-exp="${v.id_viaje}">Expediente</button>
                <button class="btn btn-secondary btn-sm" data-edit="${v.id_viaje}">Editar</button>
                <button class="btn btn-danger btn-sm" data-del="${v.id_viaje}">Eliminar</button>
              </td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="7" class="empty-state">No hay viajes que coincidan con el filtro.</td></tr>`;

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-left">
          <input type="search" class="input-search" id="viajes-search" placeholder="Buscar por ID, cliente, placa, conductor o sitio..." value="${escapeHtml(searchText)}" />
          <select class="select-filter" id="viajes-estado-filter">
            <option value="">Todos los estados</option>
            ${VIAJE_ESTADOS.map((e) => `<option value="${e}" ${estadoFilter === e ? "selected" : ""}>${e}</option>`).join("")}
          </select>
        </div>
        <button class="btn btn-primary" id="viajes-new-btn">+ Nuevo Viaje</button>
      </div>

      <div class="card">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th><th>Cliente &amp; Ruta</th><th>Vehículo &amp; Conductor</th>
                <th>Distancia / Carga</th><th>Estado &amp; Control</th><th>Total</th><th>Acciones</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelector("#viajes-search").addEventListener("input", (e) => {
      searchText = e.target.value;
      draw();
    });
    container.querySelector("#viajes-estado-filter").addEventListener("change", (e) => {
      estadoFilter = e.target.value;
      draw();
    });
    container.querySelector("#viajes-new-btn").addEventListener("click", () => {
      openViajeFormModal(null, draw);
    });
    container.querySelectorAll("[data-exp]").forEach((btn) => {
      btn.addEventListener("click", () => openViajeExpedienteModal(Number(btn.dataset.exp), draw));
    });
    container.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const found = viajes.find((x) => x.id_viaje === Number(btn.dataset.edit));
        openViajeFormModal(found, draw);
      });
    });
    container.querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.dataset.del);
        confirmDelete(`Viaje #${id}`, async () => {
          await api.deleteRow("viajes", id);
          showToast(`Viaje #${id} eliminado.`, "success");
          draw();
        });
      });
    });
  };

  await draw();
  if (params.openViajeId) {
    await openViajeExpedienteModal(params.openViajeId, draw);
  }
}
