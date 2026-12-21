/**
 * Lucero Express - Sistema Interno de Gestión LCL, Tasas, Costos & Smart Wallet
 * Dual-mode:
 *  - Server Mode: Node/Express + SQLite (/api/*)
 *  - GitHub Pages / Static Mode: 100% client-side con localStorage
 */

const STATUS_STEPS = [
  'En almacén origen',
  'En tránsito marítimo',
  'En aduana puerto destino',
  'Disponible para entrega',
  'Entregado'
];

const STORAGE_KEYS = {
  SHIPMENTS: 'lucero_lcl_shipments_v2',
  LOGS: 'lucero_lcl_notification_logs_v2',
  CLIENTS: 'lucero_lcl_clients_v2',
  RECEIPTS: 'lucero_lcl_receipts_v2',
  API_URL: 'lucero_lcl_api_url'
};

const VIEW_META = {
  resumen: {
    title: 'Resumen Financiero & Operativo',
    subtitle: 'Control de cobros, costos operativos, márgenes y carga LCL'
  },
  clientes: {
    title: 'Gestión por Cliente',
    subtitle: 'Vista consolidada de envíos, tasas cobradas, costos y recibos por cliente'
  },
  envios: {
    title: 'Envíos LCL & Tasas',
    subtitle: 'Registro operativo, edición de tarifas cobradas, costos y sincronización HBL'
  },
  casillero: {
    title: 'Casillero Origen (Stephy Tracking)',
    subtitle: 'Recibos en almacén Miami (gonavicargo / Lucero Express [132])'
  },
  wallet: {
    title: 'Tarjetas Smart Wallet',
    subtitle: 'Generación de pases digitales Apple / Google Wallet y notificaciones Push'
  },
  tracking: {
    title: 'Rastreo Rápido',
    subtitle: 'Consulta interna por código de envío o número de House BL'
  }
};

let appMode = 'local';
let apiBaseUrl = '';
let currentShipments = [];
let currentClients = [];
let currentReceipts = [];
let selectedClientName = '';

// ------------------------------------------------------------------
// Seed Data (con Tasas y Costos realistas)
// ------------------------------------------------------------------
function getDefaultSeedShipments() {
  return [
    {
      id: 1,
      codigo_interno: 'EXP-2026-001',
      cliente_nombre: 'Importadora Caracas Express C.A.',
      cliente_email: 'compras@caracasexpress.com.ve',
      created_at: '2026-08-10T14:20:00.000Z',
      master_bls: [
        {
          id: 101,
          numero_mbl: 'MAEU9823471',
          naviera_consolidador: 'Maersk Line',
          posicion: 1,
          status: 'En tránsito marítimo',
          eta: '2026-09-12',
          tasa_cobrada: 430,
          unidad_tarifa: 'CBM',
          monto_cobrado: 1376,
          costo_real: 920,
          house_bl: {
            id: 201,
            numero_hbl: 'HBL-MAEU9823471',
            status: 'En tránsito marítimo',
            eta: '2026-09-12',
            piezas: 12,
            peso_kg: 480.5,
            volumen_cbm: 3.2
          }
        },
        {
          id: 102,
          numero_mbl: 'MSCU5123908',
          naviera_consolidador: 'MSC Cargo',
          posicion: 2,
          status: 'En almacén origen',
          eta: '2026-09-20',
          tasa_cobrada: 420,
          unidad_tarifa: 'CBM',
          monto_cobrado: 588,
          costo_real: 390,
          house_bl: {
            id: 202,
            numero_hbl: 'HBL-MSCU5123908',
            status: 'En almacén origen',
            eta: '2026-09-20',
            piezas: 4,
            peso_kg: 195.0,
            volumen_cbm: 1.4
          }
        }
      ],
      wallet_passes: [
        { id: 301, plataforma: 'apple', device_id: 'iphone-demo-01', updated_at: '2026-08-10T14:25:00.000Z' }
      ]
    },
    {
      id: 2,
      codigo_interno: 'EXP-2026-002',
      cliente_nombre: 'Comercializadora Valencia Tech',
      cliente_email: 'logistica@valenciatech.ve',
      created_at: '2026-08-14T09:00:00.000Z',
      master_bls: [
        {
          id: 103,
          numero_mbl: 'COSU6341902',
          naviera_consolidador: 'COSCO Shipping',
          posicion: 1,
          status: 'En aduana puerto destino',
          eta: '2026-08-29',
          tasa_cobrada: 450,
          unidad_tarifa: 'CBM',
          monto_cobrado: 967.5,
          costo_real: 645,
          house_bl: {
            id: 203,
            numero_hbl: 'HBL-COSU6341902',
            status: 'En aduana puerto destino',
            eta: '2026-08-29',
            piezas: 8,
            peso_kg: 310.0,
            volumen_cbm: 2.15
          }
        }
      ],
      wallet_passes: [
        { id: 302, plataforma: 'google', device_id: 'android-demo-02', updated_at: '2026-08-14T09:10:00.000Z' }
      ]
    }
  ];
}

function getDefaultSeedClients() {
  return [
    {
      id: 1,
      stephy_id: '2188',
      nombre_completo: 'Importadora Caracas Express C.A.',
      email: 'compras@caracasexpress.com.ve',
      telefono_1: '+58 412 5550101',
      ciudad: 'Caracas',
      pais: 'VENEZUELA',
      destino: 'CARACAS',
      estatus: 'Active'
    },
    {
      id: 2,
      stephy_id: '2194',
      nombre_completo: 'Comercializadora Valencia Tech',
      email: 'logistica@valenciatech.ve',
      telefono_1: '+58 414 5550202',
      ciudad: 'Valencia',
      pais: 'VENEZUELA',
      destino: 'VALENCIA',
      estatus: 'Active'
    }
  ];
}

function getDefaultSeedReceipts() {
  return [
    {
      id: 1,
      stephy_receipt_no: '30946',
      fecha: 'Dec 14, 2026',
      warehouse: 'MIAMI',
      shipper_nombre: 'AMAZON [227]',
      consignee_nombre: 'LUCERO EXPRESS [2188]',
      trackings: 'TBA337465914063',
      piezas: 1,
      peso_lb: 5.0,
      peso_vol_lb: 1.0,
      volumen_cuft: 1.0,
      valor_total: 0,
      status_stephy: 'Warehouse'
    }
  ];
}

// ------------------------------------------------------------------
// Initialization & Connection
// ------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', async () => {
  await detectBackendMode();
  await loadAllData();
  handleDeepLinks();
});

async function detectBackendMode() {
  const savedUrl = (localStorage.getItem(STORAGE_KEYS.API_URL) || '').trim().replace(/\/+$/, '');
  const host = window.location.hostname;
  const isStaticHost = (host.endsWith('github.io') || host.includes('lucero.com.ve')) && !savedUrl;

  if (!isStaticHost) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1600);
      const res = await fetch(`${savedUrl}/api/health`, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const json = await res.json();
        if (json && json.status === 'online') {
          appMode = 'api';
          apiBaseUrl = savedUrl;
          updateConnectionBadge();
          return;
        }
      }
    } catch {
      // fallback to localStorage
    }
  }

  appMode = 'local';
  apiBaseUrl = '';
  ensureLocalSeed();
  updateConnectionBadge();
}

function updateConnectionBadge() {
  const dot = document.getElementById('connection-dot');
  const label = document.getElementById('connection-label');
  if (!dot || !label) return;
  if (appMode === 'api') {
    dot.classList.remove('local');
    label.textContent = apiBaseUrl ? 'API Conectada' : 'Servidor SQLite';
  } else {
    dot.classList.add('local');
    label.textContent = 'Modo GitHub Pages';
  }
}

function ensureLocalSeed() {
  if (!localStorage.getItem(STORAGE_KEYS.SHIPMENTS)) {
    localStorage.setItem(STORAGE_KEYS.SHIPMENTS, JSON.stringify(getDefaultSeedShipments()));
  }
  if (!localStorage.getItem(STORAGE_KEYS.CLIENTS)) {
    localStorage.setItem(STORAGE_KEYS.CLIENTS, JSON.stringify(getDefaultSeedClients()));
  }
  if (!localStorage.getItem(STORAGE_KEYS.RECEIPTS)) {
    localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify(getDefaultSeedReceipts()));
  }
  if (!localStorage.getItem(STORAGE_KEYS.LOGS)) {
    localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify([
      {
        time: new Date().toISOString(),
        code: 'EXP-2026-001',
        detail: 'Onboarding email enviado con Pase Smart Wallet.'
      }
    ]));
  }
}

function getLocalShipments() {
  ensureLocalSeed();
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.SHIPMENTS)) || [];
  } catch {
    return [];
  }
}

function saveLocalShipments(list) {
  localStorage.setItem(STORAGE_KEYS.SHIPMENTS, JSON.stringify(list));
}

function getNotificationLogs() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.LOGS)) || [];
  } catch {
    return [];
  }
}

function appendNotificationLog(entry) {
  const logs = getNotificationLogs();
  logs.unshift({ time: new Date().toISOString(), ...entry });
  localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logs.slice(0, 40)));
}

// ------------------------------------------------------------------
// Load All Data & Render Everything
// ------------------------------------------------------------------
async function loadAllData() {
  if (appMode === 'api') {
    try {
      const [sRes, cRes, rRes] = await Promise.all([
        fetch(`${apiBaseUrl}/api/shipments`),
        fetch(`${apiBaseUrl}/api/clients`),
        fetch(`${apiBaseUrl}/api/receipts`)
      ]);
      const sJson = await sRes.json();
      const cJson = await cRes.json();
      const rJson = await rRes.json();
      if (sJson.success) currentShipments = sJson.data;
      if (cJson.success) currentClients = cJson.data;
      if (rJson.success) currentReceipts = rJson.data;
    } catch (err) {
      console.error('Error loading API data:', err);
    }
  } else {
    ensureLocalSeed();
    currentShipments = getLocalShipments();
    currentClients = JSON.parse(localStorage.getItem(STORAGE_KEYS.CLIENTS) || '[]');
    currentReceipts = JSON.parse(localStorage.getItem(STORAGE_KEYS.RECEIPTS) || '[]');
  }

  populateClientDatalist();
  renderFinancialSummary();
  renderClientsMasterDetail();
  renderShipmentsTable();
  renderReceiptsTable();
  populateWalletSelector();
}

function populateClientDatalist() {
  const dl = document.getElementById('clientes-datalist');
  if (!dl) return;
  const names = new Set([
    ...currentClients.map(c => c.nombre_completo),
    ...currentShipments.map(s => s.cliente_nombre)
  ]);
  dl.innerHTML = Array.from(names).map(n => `<option value="${escapeHtml(n)}">`).join('');
}

// ------------------------------------------------------------------
// Navigation & Deep Links
// ------------------------------------------------------------------
function toggleSidebar() {
  document.getElementById('app-sidebar').classList.toggle('open');
}

function switchTab(tabName) {
  const tabs = ['resumen', 'clientes', 'envios', 'casillero', 'wallet', 'tracking'];
  tabs.forEach(name => {
    const btn = document.getElementById(`tab-${name}`);
    const view = document.getElementById(`view-${name}`);
    if (btn) btn.classList.toggle('active', name === tabName);
    if (view) view.classList.toggle('active', name === tabName);
  });

  const meta = VIEW_META[tabName] || VIEW_META.resumen;
  document.getElementById('topbar-title').textContent = meta.title;
  document.getElementById('topbar-subtitle').textContent = meta.subtitle;
  document.getElementById('app-sidebar').classList.remove('open');

  if (tabName === 'wallet') populateWalletSelector();
}

function handleDeepLinks() {
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash || '';
  const trackParam = params.get('track') || (hash.startsWith('#track=') ? hash.replace('#track=', '') : '');
  const passParam = params.get('pass') || (hash.startsWith('#pass=') ? hash.replace('#pass=', '') : '');

  if (passParam) {
    switchTab('wallet');
    renderWalletStudio(passParam.trim().toUpperCase());
    return;
  }
  if (trackParam) {
    quickSearch(trackParam.trim().toUpperCase());
    return;
  }
  if (hash === '#clientes') switchTab('clientes');
  else if (hash === '#envios') switchTab('envios');
  else if (hash === '#casillero') switchTab('casillero');
}

// ------------------------------------------------------------------
// Financial Helpers & Resumen Financiero View
// ------------------------------------------------------------------
function getMblFinance(mbl) {
  const hbl = mbl.house_bl || {};
  const vol = Number(hbl.volumen_cbm || 0);
  const peso = Number(hbl.peso_kg || 0);
  const tasa = Number(mbl.tasa_cobrada || 0);
  const unidad = mbl.unidad_tarifa || 'CBM';
  const cobrado = mbl.monto_cobrado !== undefined && mbl.monto_cobrado !== null
    ? Number(mbl.monto_cobrado)
    : (unidad === 'KG' ? tasa * peso : unidad === 'FIJO' ? tasa : tasa * vol);
  const costo = Number(mbl.costo_real || 0);
  const ganancia = cobrado - costo;
  const margen = cobrado > 0 ? (ganancia / cobrado) * 100 : 0;
  return { vol, peso, tasa, unidad, cobrado, costo, ganancia, margen };
}

function fmtMoney(num) {
  return '$' + Number(num || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function renderFinancialSummary() {
  let totalCobrado = 0;
  let totalCosto = 0;
  let totalVol = 0;
  let totalMbls = 0;

  const clientMap = new Map();
  const shipmentRows = [];

  currentShipments.forEach(envio => {
    const clientKey = envio.cliente_nombre || 'Sin Cliente';
    if (!clientMap.has(clientKey)) {
      clientMap.set(clientKey, {
        nombre: clientKey,
        envios: 0,
        vol: 0,
        cobrado: 0,
        costo: 0
      });
    }
    const cAgg = clientMap.get(clientKey);
    cAgg.envios += 1;

    (envio.master_bls || []).forEach(mbl => {
      totalMbls += 1;
      const fin = getMblFinance(mbl);
      totalCobrado += fin.cobrado;
      totalCosto += fin.costo;
      totalVol += fin.vol;

      cAgg.vol += fin.vol;
      cAgg.cobrado += fin.cobrado;
      cAgg.costo += fin.costo;

      shipmentRows.push({ envio, mbl, fin });
    });
  });

  const totalGanancia = totalCobrado - totalCosto;
  const margenProm = totalCobrado > 0 ? (totalGanancia / totalCobrado) * 100 : 0;

  document.getElementById('kpi-cobrado').textContent = fmtMoney(totalCobrado);
  document.getElementById('kpi-volumen').textContent = `${totalVol.toFixed(2)} m³ totales`;
  document.getElementById('kpi-costo').textContent = fmtMoney(totalCosto);
  document.getElementById('kpi-mbls').textContent = `${totalMbls} contenedores MBL`;
  document.getElementById('kpi-ganancia').textContent = fmtMoney(totalGanancia);
  document.getElementById('kpi-envios').textContent = `${currentShipments.length} envíos registrados`;
  document.getElementById('kpi-margen').textContent = `${margenProm.toFixed(1)}%`;

  // Per-client summary table
  const cBody = document.getElementById('summary-clients-body');
  const clientsArr = Array.from(clientMap.values());
  if (!clientsArr.length) {
    cBody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:20px; color:var(--text-muted);">Sin datos financieros aún.</td></tr>';
  } else {
    cBody.innerHTML = clientsArr.map(c => {
      const gan = c.cobrado - c.costo;
      const mar = c.cobrado > 0 ? (gan / c.cobrado) * 100 : 0;
      return `
        <tr>
          <td><strong>${escapeHtml(c.nombre)}</strong></td>
          <td>${c.envios}</td>
          <td>${c.vol.toFixed(2)} m³</td>
          <td><strong>${fmtMoney(c.cobrado)}</strong></td>
          <td>${fmtMoney(c.costo)}</td>
          <td><span class="${gan >= 0 ? 'badge-profit' : 'badge-loss'}">${fmtMoney(gan)}</span></td>
          <td><strong>${mar.toFixed(1)}%</strong></td>
          <td>
            <button type="button" class="btn-secondary btn-sm" onclick="openClientDetail('${escapeJs(c.nombre)}')">
              Ver Cliente
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  // Per-shipment summary table
  const sBody = document.getElementById('summary-shipments-body');
  if (!shipmentRows.length) {
    sBody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:20px; color:var(--text-muted);">No hay contenedores registrados.</td></tr>';
  } else {
    sBody.innerHTML = shipmentRows.map(({ envio, mbl, fin }) => `
      <tr>
        <td><strong>${escapeHtml(envio.codigo_interno)}</strong></td>
        <td>${escapeHtml(envio.cliente_nombre)}</td>
        <td>
          <strong>${escapeHtml(mbl.numero_mbl)}</strong>
          <br><small style="color:var(--text-muted);">${escapeHtml(mbl.house_bl?.numero_hbl || '')}</small>
        </td>
        <td>${fin.vol.toFixed(2)} m³ · ${fin.peso.toFixed(1)} kg</td>
        <td>${fmtMoney(fin.tasa)} / ${escapeHtml(fin.unidad)}</td>
        <td><strong>${fmtMoney(fin.cobrado)}</strong></td>
        <td>${fmtMoney(fin.costo)}</td>
        <td><span class="${fin.ganancia >= 0 ? 'badge-profit' : 'badge-loss'}">${fmtMoney(fin.ganancia)} (${fin.margen.toFixed(0)}%)</span></td>
        <td>
          <button type="button" class="btn-primary btn-sm" onclick="openEditMblById(${mbl.id}, '${escapeJs(envio.codigo_interno)}')">
            Editar Tasa
          </button>
        </td>
      </tr>
    `).join('');
  }
}

// ------------------------------------------------------------------
// Por Cliente (Master-Detail View)
// ------------------------------------------------------------------
function openClientDetail(clientName) {
  selectedClientName = clientName;
  switchTab('clientes');
  renderClientsMasterDetail();
}

function renderClientsMasterDetail() {
  const listEl = document.getElementById('client-list-items');
  const detailEl = document.getElementById('client-detail-pane');
  if (!listEl || !detailEl) return;

  const filterText = (document.getElementById('client-filter-input')?.value || '').trim().toLowerCase();

  // Merge clients from `clientes` table + unique clients from `envios`
  const merged = new Map();
  currentClients.forEach(c => {
    merged.set(c.nombre_completo, { ...c, envios: [] });
  });
  currentShipments.forEach(s => {
    if (!merged.has(s.cliente_nombre)) {
      merged.set(s.cliente_nombre, {
        nombre_completo: s.cliente_nombre,
        email: s.cliente_email,
        destino: 'CARACAS',
        estatus: 'Active',
        envios: []
      });
    }
    merged.get(s.cliente_nombre).envios.push(s);
  });

  const allClients = Array.from(merged.values()).filter(c =>
    !filterText || c.nombre_completo.toLowerCase().includes(filterText)
  );

  if (!allClients.length) {
    listEl.innerHTML = '<div style="padding:18px; color:var(--text-muted); font-size:13px;">No hay clientes que coincidan.</div>';
    detailEl.innerHTML = '<div class="panel-card"><p style="color:var(--text-muted);">Selecciona o registra un cliente.</p></div>';
    return;
  }

  if (!selectedClientName || !merged.has(selectedClientName)) {
    selectedClientName = allClients[0].nombre_completo;
  }

  listEl.innerHTML = allClients.map(c => {
    const isActive = c.nombre_completo === selectedClientName;
    return `
      <button type="button" class="client-list-item ${isActive ? 'active' : ''}" onclick="openClientDetail('${escapeJs(c.nombre_completo)}')">
        <div>
          <div style="font-weight:700; font-size:13.5px; color:var(--carbon-black);">${escapeHtml(c.nombre_completo)}</div>
          <div style="font-size:11.5px; color:var(--text-muted);">${c.envios.length} envío(s) · ${escapeHtml(c.destino || 'CARACAS')}</div>
        </div>
        <span style="font-size:11px; color:var(--text-muted);">${c.stephy_id ? `#${escapeHtml(c.stephy_id)}` : ''}</span>
      </button>
    `;
  }).join('');

  const sel = merged.get(selectedClientName);
  let cCobrado = 0;
  let cCosto = 0;
  let cVol = 0;
  const rows = [];

  sel.envios.forEach(envio => {
    (envio.master_bls || []).forEach(mbl => {
      const fin = getMblFinance(mbl);
      cCobrado += fin.cobrado;
      cCosto += fin.costo;
      cVol += fin.vol;
      rows.push({ envio, mbl, fin });
    });
  });

  const cGanancia = cCobrado - cCosto;
  const cMargen = cCobrado > 0 ? (cGanancia / cCobrado) * 100 : 0;

  detailEl.innerHTML = `
    <div class="panel-card">
      <div class="panel-header">
        <div>
          <h2>${escapeHtml(sel.nombre_completo)}</h2>
          <div style="font-size:12.5px; color:var(--text-muted);">
            ${escapeHtml(sel.email || 'Sin correo')} · ${escapeHtml(sel.telefono_1 || 'Sin teléfono')} · Destino: <strong>${escapeHtml(sel.destino || 'CARACAS')}</strong>
          </div>
        </div>
        <button type="button" class="btn-primary btn-sm" onclick="prefillShipmentForClient('${escapeJs(sel.nombre_completo)}', '${escapeJs(sel.email || '')}')">
          + Nuevo Envío para este Cliente
        </button>
      </div>

      <div class="kpi-grid" style="margin-bottom:18px;">
        <div class="kpi-card">
          <div class="kpi-label">Cobrado al Cliente</div>
          <div class="kpi-value" style="font-size:21px;">${fmtMoney(cCobrado)}</div>
          <div class="kpi-sub">${cVol.toFixed(2)} m³ acumulados</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Costo Nuestro</div>
          <div class="kpi-value cost" style="font-size:21px;">${fmtMoney(cCosto)}</div>
          <div class="kpi-sub">${rows.length} contenedor(es)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Ganancia Neta</div>
          <div class="kpi-value profit" style="font-size:21px;">${fmtMoney(cGanancia)}</div>
          <div class="kpi-sub">Margen: ${cMargen.toFixed(1)}%</div>
        </div>
      </div>

      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th>Envío</th>
              <th>Master BL / HBL</th>
              <th>Estatus</th>
              <th>Tasa</th>
              <th>Cobrado</th>
              <th>Costo</th>
              <th>Ganancia</th>
              <th>Acción</th>
            </tr>
          </thead>
          <tbody>
            ${!rows.length
              ? '<tr><td colspan="8" style="text-align:center; padding:18px; color:var(--text-muted);">Este cliente aún no tiene envíos LCL.</td></tr>'
              : rows.map(({ envio, mbl, fin }) => `
                <tr>
                  <td><strong>${escapeHtml(envio.codigo_interno)}</strong></td>
                  <td>
                    ${escapeHtml(mbl.numero_mbl)}
                    <br><small style="color:var(--text-muted);">${escapeHtml(mbl.house_bl?.numero_hbl || '')}</small>
                  </td>
                  <td><span class="badge-status">${escapeHtml(mbl.status)}</span></td>
                  <td>${fmtMoney(fin.tasa)}/${escapeHtml(fin.unidad)}</td>
                  <td><strong>${fmtMoney(fin.cobrado)}</strong></td>
                  <td>${fmtMoney(fin.costo)}</td>
                  <td><span class="${fin.ganancia >= 0 ? 'badge-profit' : 'badge-loss'}">${fmtMoney(fin.ganancia)}</span></td>
                  <td>
                    <button type="button" class="btn-secondary btn-sm" onclick="openEditMblById(${mbl.id}, '${escapeJs(envio.codigo_interno)}')">
                      Editar Tasa/Costo
                    </button>
                  </td>
                </tr>
              `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function prefillShipmentForClient(name, email) {
  switchTab('envios');
  document.getElementById('cliente_nombre').value = name;
  document.getElementById('cliente_email').value = email || '';
  document.getElementById('codigo_interno').focus();
}

// ------------------------------------------------------------------
// Envíos LCL & Tasas Table + Create + Edit Modal
// ------------------------------------------------------------------
function toggleMbl2Form() {
  const checked = document.getElementById('toggle-mbl2').checked;
  document.getElementById('mbl2-block').classList.toggle('hidden', !checked);
  document.getElementById('mbl2_numero').required = checked;
}

function renderShipmentsTable() {
  const tbody = document.getElementById('shipments-table-body');
  if (!tbody) return;

  if (!currentShipments.length) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:24px; color:var(--text-muted);">No hay envíos registrados aún.</td></tr>';
    return;
  }

  tbody.innerHTML = currentShipments.map(envio => {
    const mbls = envio.master_bls || [];
    const mblHtml = mbls.map(m => `
      <div style="margin-bottom:6px;">
        <strong>${escapeHtml(m.numero_mbl)}</strong>
        <br><small style="color:var(--text-muted);">HBL: ${escapeHtml(m.house_bl?.numero_hbl || 'N/A')}</small>
      </div>
    `).join('');

    const statusHtml = mbls.map(m => `
      <div style="margin-bottom:8px;">
        <span class="badge-status ${m.status === 'Entregado' ? 'delivered' : ''}">${escapeHtml(m.status)}</span>
      </div>
    `).join('');

    const tasaHtml = mbls.map(m => {
      const fin = getMblFinance(m);
      return `
        <div style="margin-bottom:6px;">
          <strong>${fmtMoney(fin.cobrado)}</strong>
          <br><small style="color:var(--text-muted);">${fmtMoney(fin.tasa)} / ${escapeHtml(fin.unidad)}</small>
        </div>
      `;
    }).join('');

    const costoHtml = mbls.map(m => {
      const fin = getMblFinance(m);
      return `
        <div style="margin-bottom:6px;">
          <span>Costo: ${fmtMoney(fin.costo)}</span>
          <br><span class="${fin.ganancia >= 0 ? 'badge-profit' : 'badge-loss'}">Gan: ${fmtMoney(fin.ganancia)}</span>
        </div>
      `;
    }).join('');

    const etaHtml = mbls.map(m => `<div style="margin-bottom:8px; font-weight:600; color:var(--accent-sky);">${escapeHtml(m.eta || 'Por definir')}</div>`).join('');

    const editBtns = mbls.map(m => `
      <button type="button" class="btn-primary btn-sm" onclick="openEditMblById(${m.id}, '${escapeJs(envio.codigo_interno)}')">
        Editar MBL #${m.posicion}
      </button>
    `).join(' ');

    return `
      <tr>
        <td><strong>${escapeHtml(envio.codigo_interno)}</strong></td>
        <td>
          <strong>${escapeHtml(envio.cliente_nombre)}</strong>
          <br><small style="color:var(--text-muted);">${escapeHtml(envio.cliente_email || '')}</small>
        </td>
        <td>${mblHtml}</td>
        <td>${statusHtml}</td>
        <td>${tasaHtml}</td>
        <td>${costoHtml}</td>
        <td>${etaHtml}</td>
        <td>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${editBtns}
            <button type="button" class="btn-secondary btn-sm" onclick="openWalletForCode('${escapeJs(envio.codigo_interno)}')">Wallet</button>
            <button type="button" class="btn-danger-outline" onclick="handleDeleteShipment(${envio.id}, '${escapeJs(envio.codigo_interno)}')">Eliminar</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function handleCreateShipment(event) {
  event.preventDefault();
  const codigo_interno = document.getElementById('codigo_interno').value.trim().toUpperCase();
  const cliente_nombre = document.getElementById('cliente_nombre').value.trim();
  const cliente_email = document.getElementById('cliente_email').value.trim();

  const buildMbl = (prefix, pos) => {
    const vol = Number(document.getElementById(`${prefix}_volumen`).value) || 0;
    const peso = Number(document.getElementById(`${prefix}_peso`).value) || 0;
    const unidad = document.getElementById(`${prefix}_unidad_tarifa`).value;
    const tasa = Number(document.getElementById(`${prefix}_tasa`).value) || 0;
    const costo = Number(document.getElementById(`${prefix}_costo`).value) || 0;
    const monto = unidad === 'KG' ? tasa * peso : unidad === 'FIJO' ? tasa : tasa * vol;
    return {
      posicion: pos,
      numero_mbl: document.getElementById(`${prefix}_numero`).value.trim().toUpperCase(),
      naviera_consolidador: document.getElementById(`${prefix}_naviera`).value.trim(),
      eta: document.getElementById(`${prefix}_eta`).value,
      status: document.getElementById(`${prefix}_status`).value,
      piezas: Number(document.getElementById(`${prefix}_piezas`).value) || 1,
      peso_kg: peso,
      volumen_cbm: vol,
      unidad_tarifa: unidad,
      tasa_cobrada: tasa,
      monto_cobrado: Number(monto.toFixed(2)),
      costo_real: costo
    };
  };

  const master_bls = [buildMbl('mbl1', 1)];
  if (document.getElementById('toggle-mbl2').checked) {
    master_bls.push(buildMbl('mbl2', 2));
  }

  if (appMode === 'api') {
    try {
      const res = await fetch(`${apiBaseUrl}/api/shipments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo_interno, cliente_nombre, cliente_email, master_bls })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast('❌ ' + (data.error || 'Error registrando envío.'));
        return;
      }
    } catch {
      showToast('❌ Error de conexión con el servidor.');
      return;
    }
  } else {
    const shipments = getLocalShipments();
    if (shipments.some(s => s.codigo_interno.toUpperCase() === codigo_interno)) {
      showToast(`❌ Ya existe el envío ${codigo_interno}.`);
      return;
    }
    const nowId = Date.now();
    shipments.unshift({
      id: nowId,
      codigo_interno,
      cliente_nombre,
      cliente_email: cliente_email || null,
      created_at: new Date().toISOString(),
      master_bls: master_bls.map((m, idx) => ({
        id: nowId + idx + 1,
        ...m,
        house_bl: {
          id: nowId + idx + 100,
          numero_hbl: `HBL-${m.numero_mbl}`,
          status: m.status,
          eta: m.eta || null,
          piezas: m.piezas,
          peso_kg: m.peso_kg,
          volumen_cbm: m.volumen_cbm
        }
      })),
      wallet_passes: []
    });
    saveLocalShipments(shipments);
    appendNotificationLog({
      code: codigo_interno,
      detail: `Envío registrado. Onboarding preparado para ${cliente_email || 'cliente'}.`
    });
  }

  showToast(`✅ Envío ${codigo_interno} guardado.`);
  document.getElementById('create-shipment-form').reset();
  document.getElementById('mbl2-block').classList.add('hidden');
  await loadAllData();
}

function openEditMblById(mblId, envioCode) {
  let targetMbl = null;
  for (const s of currentShipments) {
    const found = (s.master_bls || []).find(m => Number(m.id) === Number(mblId));
    if (found) {
      targetMbl = found;
      break;
    }
  }
  if (!targetMbl) return;

  const fin = getMblFinance(targetMbl);
  document.getElementById('update-mbl-id').value = targetMbl.id;
  document.getElementById('update-mbl-vol').value = fin.vol;
  document.getElementById('update-mbl-peso').value = fin.peso;
  document.getElementById('modal-title').textContent = `Editar ${envioCode} — MBL ${targetMbl.numero_mbl}`;

  document.getElementById('update-unidad').value = fin.unidad;
  document.getElementById('update-tasa').value = fin.tasa.toFixed(2);
  document.getElementById('update-monto').value = fin.cobrado.toFixed(2);
  document.getElementById('update-costo').value = fin.costo.toFixed(2);

  document.getElementById('update-status').value = targetMbl.status || 'En almacén origen';
  document.getElementById('update-eta').value = targetMbl.eta || '';
  document.getElementById('update-naviera').value = targetMbl.naviera_consolidador || '';

  updateModalPreviewOnly();
  document.getElementById('update-modal').classList.remove('hidden');
}

function recalcModalFinance() {
  const unidad = document.getElementById('update-unidad').value;
  const tasa = Number(document.getElementById('update-tasa').value) || 0;
  const vol = Number(document.getElementById('update-mbl-vol').value) || 0;
  const peso = Number(document.getElementById('update-mbl-peso').value) || 0;
  const monto = unidad === 'KG' ? tasa * peso : unidad === 'FIJO' ? tasa : tasa * vol;
  document.getElementById('update-monto').value = monto.toFixed(2);
  updateModalPreviewOnly();
}

function updateModalPreviewOnly() {
  const cobrado = Number(document.getElementById('update-monto').value) || 0;
  const costo = Number(document.getElementById('update-costo').value) || 0;
  const ganancia = cobrado - costo;
  const margen = cobrado > 0 ? (ganancia / cobrado) * 100 : 0;

  document.getElementById('prev-cobrado').textContent = fmtMoney(cobrado);
  document.getElementById('prev-costo').textContent = fmtMoney(costo);
  const gEl = document.getElementById('prev-ganancia');
  gEl.textContent = `${fmtMoney(ganancia)} (${margen.toFixed(1)}%)`;
  gEl.style.color = ganancia >= 0 ? '#34D399' : '#F87171';
}

function closeUpdateModal() {
  document.getElementById('update-modal').classList.add('hidden');
}

async function submitUpdateMBL(event) {
  event.preventDefault();
  const mblId = Number(document.getElementById('update-mbl-id').value);
  const payload = {
    unidad_tarifa: document.getElementById('update-unidad').value,
    tasa_cobrada: Number(document.getElementById('update-tasa').value) || 0,
    monto_cobrado: Number(document.getElementById('update-monto').value) || 0,
    costo_real: Number(document.getElementById('update-costo').value) || 0,
    status: document.getElementById('update-status').value,
    eta: document.getElementById('update-eta').value,
    naviera_consolidador: document.getElementById('update-naviera').value
  };

  if (appMode === 'api') {
    try {
      const res = await fetch(`${apiBaseUrl}/api/shipments/master-bl/${mblId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast('❌ ' + (data.error || 'Error actualizando MBL.'));
        return;
      }
    } catch {
      showToast('❌ Error de conexión con el servidor.');
      return;
    }
  } else {
    const shipments = getLocalShipments();
    let updatedCode = '';
    for (const s of shipments) {
      const mbl = (s.master_bls || []).find(m => Number(m.id) === mblId);
      if (mbl) {
        Object.assign(mbl, payload);
        if (mbl.house_bl) {
          mbl.house_bl.status = payload.status;
          mbl.house_bl.eta = payload.eta || null;
        }
        updatedCode = s.codigo_interno;
        break;
      }
    }
    saveLocalShipments(shipments);
    appendNotificationLog({
      code: updatedCode,
      detail: `Actualizado a "${payload.status}". Cobrado: ${fmtMoney(payload.monto_cobrado)} / Costo: ${fmtMoney(payload.costo_real)}.`
    });
  }

  closeUpdateModal();
  showToast('✅ Tasa, costo y estatus actualizados.');
  await loadAllData();
}

async function handleDeleteShipment(envioId, code) {
  if (!confirm(`¿Eliminar el envío ${code}?`)) return;
  if (appMode === 'api') {
    await fetch(`${apiBaseUrl}/api/shipments/${envioId}`, { method: 'DELETE' });
  } else {
    saveLocalShipments(getLocalShipments().filter(s => Number(s.id) !== Number(envioId)));
  }
  showToast(`🗑️ Envío ${code} eliminado.`);
  await loadAllData();
}

// ------------------------------------------------------------------
// Casillero & Clientes (Stephy Tracking)
// ------------------------------------------------------------------
function renderReceiptsTable() {
  const tbody = document.getElementById('receipts-table-body');
  if (!tbody) return;
  if (!currentReceipts.length) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:24px; color:var(--text-muted);">No hay recibos de casillero.</td></tr>';
    return;
  }

  tbody.innerHTML = currentReceipts.map(r => {
    const kg = (Number(r.peso_lb || 0) * 0.453592).toFixed(1);
    const cbm = (Number(r.volumen_cuft || 0) * 0.0283168).toFixed(2);
    return `
      <tr>
        <td><strong>#${escapeHtml(r.stephy_receipt_no)}</strong></td>
        <td>${escapeHtml(r.fecha || '-')}</td>
        <td>${escapeHtml(r.shipper_nombre || '-')}</td>
        <td><strong>${escapeHtml(r.consignee_nombre || '-')}</strong></td>
        <td><code style="font-size:12px; background:var(--surface-muted); padding:2px 6px; border-radius:6px;">${escapeHtml(r.trackings || '-')}</code></td>
        <td>${r.piezas || 1} pza · ${r.peso_lb || 0} lb (${kg} kg) · ${cbm} m³</td>
        <td><span class="badge-status">${escapeHtml(r.status_stephy || 'Warehouse')}</span></td>
        <td>
          <button type="button" class="btn-primary btn-sm" onclick="consolidateReceipt('${escapeJs(r.consignee_nombre || '')}', ${Number(r.piezas) || 1}, ${kg}, ${cbm})">
            Consolidar LCL
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

async function handleCreateClient(event) {
  event.preventDefault();
  const payload = {
    nombre_completo: document.getElementById('cli_nombre').value.trim(),
    email: document.getElementById('cli_email').value.trim(),
    telefono_1: document.getElementById('cli_telefono').value.trim(),
    direccion: document.getElementById('cli_direccion').value.trim(),
    ciudad: document.getElementById('cli_ciudad').value.trim(),
    destino: document.getElementById('cli_destino').value,
    syncToStephy: document.getElementById('cli_sync_stephy').checked
  };

  if (appMode === 'api') {
    const res = await fetch(`${apiBaseUrl}/api/clients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      showToast('❌ ' + (data.error || 'Error creando cliente.'));
      return;
    }
  } else {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEYS.CLIENTS) || '[]');
    list.unshift({ id: Date.now(), stephy_id: null, estatus: 'Active', ...payload });
    localStorage.setItem(STORAGE_KEYS.CLIENTS, JSON.stringify(list));
  }

  selectedClientName = payload.nombre_completo;
  document.getElementById('create-client-form').reset();
  showToast(`✅ Cliente "${payload.nombre_completo}" registrado.`);
  await loadAllData();
}

async function handleStephySync() {
  if (appMode !== 'api') {
    showToast('ℹ️ La sincronización automática con Stephy requiere el servidor Node activo.');
    return;
  }
  showToast('🔄 Sincronizando con Stephy Tracking...');
  const res = await fetch(`${apiBaseUrl}/api/sync/stephy`, { method: 'POST' });
  const data = await res.json();
  showToast((data.success ? '✅ ' : '⚠️ ') + (data.message || 'Listo.'));
  await loadAllData();
}

function consolidateReceipt(consignee, piezas, pesoKg, volumenCbm) {
  switchTab('envios');
  const cleanName = consignee.replace(/\s*\[\d+\]\s*$/, '').trim();
  if (cleanName) document.getElementById('cliente_nombre').value = cleanName;
  document.getElementById('mbl1_piezas').value = piezas || 1;
  document.getElementById('mbl1_peso').value = pesoKg || 0;
  document.getElementById('mbl1_volumen').value = volumenCbm || 0;
  document.getElementById('codigo_interno').focus();
  showToast('📦 Datos del casillero cargados en Envíos LCL.');
}

// ------------------------------------------------------------------
// Tarjetas Wallet Studio
// ------------------------------------------------------------------
function openWalletForCode(code) {
  switchTab('wallet');
  const sel = document.getElementById('wallet-shipment-select');
  if (sel) sel.value = code;
  renderWalletStudio(code);
}

function populateWalletSelector() {
  const sel = document.getElementById('wallet-shipment-select');
  if (!sel) return;
  if (!currentShipments.length) {
    sel.innerHTML = '<option value="">Sin envíos</option>';
    renderWalletStudio('');
    return;
  }
  const prev = sel.value;
  sel.innerHTML = currentShipments.map(s =>
    `<option value="${escapeHtml(s.codigo_interno)}">${escapeHtml(s.codigo_interno)} — ${escapeHtml(s.cliente_nombre)}</option>`
  ).join('');
  const target = currentShipments.some(s => s.codigo_interno === prev) ? prev : currentShipments[0].codigo_interno;
  sel.value = target;
  renderWalletStudio(target);
}

function renderWalletStudio(code) {
  const container = document.getElementById('wallet-studio-content');
  if (!container) return;
  const shipment = currentShipments.find(s => s.codigo_interno === code);
  if (!shipment) {
    container.innerHTML = '<p style="color:var(--text-muted);">Selecciona un envío para generar su Tarjeta Wallet.</p>';
    return;
  }
  const mbl = (shipment.master_bls && shipment.master_bls[0]) || {};
  const hbl = mbl.house_bl || {};
  const baseHref = window.location.href.split('#')[0].split('?')[0];
  const shareUrl = `${baseHref}?pass=${encodeURIComponent(shipment.codigo_interno)}`;
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(shareUrl)}`;
  const logs = getNotificationLogs().slice(0, 8);

  container.innerHTML = `
    <div>
      <div class="wallet-pass-mockup">
        <div class="wallet-pass-top">
          <img src="./SVG/LOGOTIPO-white.svg" alt="Lucero Express" class="wallet-pass-logo">
          <span class="badge-pill">${escapeHtml(mbl.status || 'En almacén origen')}</span>
        </div>
        <div style="margin-bottom:12px;">
          <div class="wallet-field-lbl">Código Interno</div>
          <div class="wallet-field-gold">${escapeHtml(shipment.codigo_interno)}</div>
        </div>
        <div style="margin-bottom:12px;">
          <div class="wallet-field-lbl">Cliente</div>
          <div class="wallet-field-val">${escapeHtml(shipment.cliente_nombre)}</div>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div>
            <div class="wallet-field-lbl">Master BL</div>
            <div class="wallet-field-val">${escapeHtml(mbl.numero_mbl || 'N/A')}</div>
          </div>
          <div>
            <div class="wallet-field-lbl">House BL</div>
            <div class="wallet-field-val">${escapeHtml(hbl.numero_hbl || 'N/A')}</div>
          </div>
          <div>
            <div class="wallet-field-lbl">ETA</div>
            <div class="wallet-field-val" style="color:#38BDF8;">${escapeHtml(mbl.eta || 'Por confirmar')}</div>
          </div>
          <div>
            <div class="wallet-field-lbl">Volumen</div>
            <div class="wallet-field-val">${Number(hbl.volumen_cbm || 0).toFixed(2)} m³</div>
          </div>
        </div>
        <div style="text-align:center;">
          <div class="wallet-qr-box"><img src="${qrSrc}" alt="QR Wallet"></div>
        </div>
      </div>
    </div>

    <div>
      <h3 style="font-size:16px; font-weight:800; margin-bottom:8px;">Acciones de Tarjeta Smart Wallet</h3>
      <div class="wallet-buttons-stack">
        <button type="button" class="btn-apple-wallet" onclick="downloadApplePass('${escapeJs(shipment.codigo_interno)}')">🍎 Descargar Payload Apple Wallet (.json)</button>
        <button type="button" class="btn-google-wallet" onclick="openGoogleWallet('${escapeJs(shipment.codigo_interno)}')">🤖 Guardar en Google Wallet</button>
        <button type="button" class="btn-dark" onclick="copyWalletShareUrl('${escapeJs(shareUrl)}')">🔗 Copiar Enlace del Pase</button>
      </div>
      <h4 style="font-size:13.5px; font-weight:800; margin:20px 0 8px;">Historial de Notificaciones</h4>
      <div class="activity-log">
        ${logs.map(l => `
          <div class="activity-item">
            <div class="activity-time">${new Date(l.time).toLocaleString('es-ES')} · ${escapeHtml(l.code)}</div>
            <div>${escapeHtml(l.detail)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function downloadApplePass(code) {
  const s = currentShipments.find(x => x.codigo_interno === code);
  if (!s) return;
  const m = (s.master_bls && s.master_bls[0]) || {};
  const payload = {
    formatVersion: 1,
    organizationName: 'Lucero Express',
    serialNumber: `LUCERO-${s.codigo_interno}`,
    primaryFields: [{ key: 'status', label: 'ESTATUS', value: m.status || 'En almacén origen' }],
    secondaryFields: [{ key: 'cliente', label: 'CLIENTE', value: s.cliente_nombre }]
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${s.codigo_interno}-apple-pass.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function openGoogleWallet(code) {
  const s = currentShipments.find(x => x.codigo_interno === code);
  if (!s) return;
  const m = (s.master_bls && s.master_bls[0]) || {};
  const payload = {
    id: `3388000000000000000.${s.codigo_interno}_MBL1`,
    classId: '3388000000000000000.lucero_lcl_shipment',
    state: 'ACTIVE',
    cardTitle: { defaultValue: { language: 'es-419', value: 'LUCERO EXPRESS LCL' } },
    header: { defaultValue: { language: 'es-419', value: s.cliente_nombre } },
    textModulesData: [{ id: 'status', header: 'ESTATUS', body: m.status || 'En almacén origen' }]
  };
  window.open(`https://pay.google.com/gp/v/save/${encodeURIComponent(JSON.stringify(payload))}`, '_blank');
}

function copyWalletShareUrl(url) {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(url).then(() => showToast('🔗 Enlace copiado.'));
  }
}

// ------------------------------------------------------------------
// Rastreo Rápido
// ------------------------------------------------------------------
function quickSearch(code) {
  switchTab('tracking');
  document.getElementById('search-input').value = code;
  performSearch(code);
}

function handleSearch(event) {
  event.preventDefault();
  const code = document.getElementById('search-input').value.trim();
  if (code) performSearch(code);
}

async function performSearch(rawCode) {
  const code = rawCode.trim().toUpperCase();
  const box = document.getElementById('tracking-result');
  box.classList.remove('hidden');

  const match = currentShipments.find(s =>
    s.codigo_interno.toUpperCase() === code ||
    (s.master_bls || []).some(m => m.house_bl && m.house_bl.numero_hbl.toUpperCase() === code)
  );

  if (!match) {
    box.innerHTML = `<div class="panel-card"><p style="color:var(--accent-red);">No se encontró el código <strong>${escapeHtml(code)}</strong>.</p></div>`;
    return;
  }

  box.innerHTML = (match.master_bls || []).map(m => {
    const idx = Math.max(0, STATUS_STEPS.indexOf(m.status || 'En almacén origen'));
    const fill = (idx / (STATUS_STEPS.length - 1)) * 100;
    const stepsHtml = STATUS_STEPS.map((st, i) => `
      <div class="step-node ${i < idx ? 'completed' : i === idx ? 'current' : ''}">
        <div class="step-circle">${i < idx ? '✓' : i + 1}</div>
        <div class="step-label">${escapeHtml(st)}</div>
      </div>
    `).join('');
    return `
      <div class="panel-card">
        <div class="panel-header">
          <div>
            <h2>${escapeHtml(match.codigo_interno)} — ${escapeHtml(match.cliente_nombre)}</h2>
            <div style="font-size:12.5px; color:var(--text-muted);">MBL: ${escapeHtml(m.numero_mbl)} · HBL: ${escapeHtml(m.house_bl?.numero_hbl || 'N/A')}</div>
          </div>
          <span class="badge-status">${escapeHtml(m.status)}</span>
        </div>
        <div class="progress-tracker">
          <div class="progress-line-fill" style="width:calc(${fill}% - 24px);"></div>
          ${stepsHtml}
        </div>
      </div>
    `;
  }).join('');
}

// ------------------------------------------------------------------
// Export / Import JSON & Settings
// ------------------------------------------------------------------
function exportShipmentsJson() {
  const blob = new Blob([JSON.stringify(currentShipments, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lucero-finanzas-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('📦 Respaldo JSON exportado.');
}

function importShipmentsJson(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!Array.isArray(parsed)) throw new Error();
      saveLocalShipments(parsed);
      await loadAllData();
      showToast(`✅ ${parsed.length} envíos importados.`);
    } catch {
      showToast('❌ Archivo JSON inválido.');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

function openSettingsModal() {
  document.getElementById('api-url-input').value = localStorage.getItem(STORAGE_KEYS.API_URL) || '';
  document.getElementById('settings-modal').classList.remove('hidden');
}

function closeSettingsModal() {
  document.getElementById('settings-modal').classList.add('hidden');
}

async function saveApiSettings() {
  const val = document.getElementById('api-url-input').value.trim().replace(/\/+$/, '');
  if (val) localStorage.setItem(STORAGE_KEYS.API_URL, val);
  else localStorage.removeItem(STORAGE_KEYS.API_URL);
  closeSettingsModal();
  await detectBackendMode();
  await loadAllData();
  showToast('✅ Configuración guardada.');
}

async function resetDemoData() {
  if (!confirm('¿Restaurar los datos demo?')) return;
  localStorage.setItem(STORAGE_KEYS.SHIPMENTS, JSON.stringify(getDefaultSeedShipments()));
  localStorage.setItem(STORAGE_KEYS.CLIENTS, JSON.stringify(getDefaultSeedClients()));
  localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify(getDefaultSeedReceipts()));
  closeSettingsModal();
  await loadAllData();
  showToast('🔄 Datos demo restaurados.');
}

function showToast(msg) {
  const c = document.getElementById('toast-container');
  if (!c) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  c.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJs(str) {
  return String(str ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
