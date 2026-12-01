/** Cliente HTTP limpio para la API REST de TuCarga+ */

async function request(path, options = {}) {
  const config = {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  };
  if (config.body && typeof config.body !== "string") {
    config.body = JSON.stringify(config.body);
  }

  const res = await fetch(path, config);
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    const msg = (data && (data.error || data.detail)) || `Error HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    err.detail = data?.detail;
    throw err;
  }
  return data;
}

export const api = {
  getDashboard: () => request("/api/dashboard"),
  getDbStatus: () => request("/api/db/status"),
  getSchemaMeta: () => request("/api/meta/schema"),
  testPostgres: (payload) => request("/api/db/test", { method: "POST", body: payload }),
  configureDb: (payload) => request("/api/db/configure", { method: "POST", body: payload }),
  initPostgres: (withSeed = false) =>
    request("/api/db/init-postgres", { method: "POST", body: { with_seed: withSeed } }),
  resetDemo: () => request("/api/db/reset-demo", { method: "POST" }),

  listViajesEnriched: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.estado) qs.set("estado", params.estado);
    if (params.id_cliente) qs.set("id_cliente", params.id_cliente);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/api/viajes-enriquecidos${suffix}`);
  },
  getViajeExpediente: (id) => request(`/api/viajes/${id}/expediente`),
  calcularTarifas: (payload) =>
    request("/api/viajes/calcular-tarifas", { method: "POST", body: payload }),

  listFacturasEnriched: () => request("/api/facturas-enriquecidas"),
  generarFactura: (payload) =>
    request("/api/facturas/generar", { method: "POST", body: payload }),

  listTable: (table, params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, v);
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/api/tables/${table}${suffix}`);
  },
  getRow: (table, id) => request(`/api/tables/${table}/${id}`),
  createRow: (table, payload) =>
    request(`/api/tables/${table}`, { method: "POST", body: payload }),
  updateRow: (table, id, payload) =>
    request(`/api/tables/${table}/${id}`, { method: "PUT", body: payload }),
  deleteRow: (table, id) =>
    request(`/api/tables/${table}/${id}`, { method: "DELETE" }),
};
