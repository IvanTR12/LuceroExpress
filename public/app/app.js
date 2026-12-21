/**
 * Lucero Express - Gestión de Envíos LCL & Tarjetas Smart Wallet
 * Dual-mode frontend:
 *  - Server Mode: connects to Node/Express + SQLite backend (/api/*)
 *  - GitHub Pages / Static Mode: runs 100% client-side with localStorage
 */

const STATUS_STEPS = [
  'En almacén origen',
  'En tránsito marítimo',
  'En aduana puerto destino',
  'Disponible para entrega',
  'Entregado'
];

const STORAGE_KEYS = {
  SHIPMENTS: 'lucero_lcl_shipments_v1',
  LOGS: 'lucero_lcl_notification_logs_v1',
  CLIENTS: 'lucero_lcl_clients_v1',
  RECEIPTS: 'lucero_lcl_receipts_v1',
  API_URL: 'lucero_lcl_api_url'
};

let appMode = 'local'; // 'api' | 'local'
let apiBaseUrl = '';
let currentAdminShipments = [];

// ------------------------------------------------------------------
// Demo Seed Data (for GitHub Pages / Local Mode)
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
        {
          id: 301,
          plataforma: 'apple',
          device_id: 'iphone-demo-01',
          push_token: 'apns-demo-token-01',
          updated_at: '2026-08-10T14:25:00.000Z'
        }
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
        {
          id: 302,
          plataforma: 'google',
          device_id: 'android-demo-02',
          google_object_id: '3388000000000000000.EXP-2026-002_MBL1',
          updated_at: '2026-08-14T09:10:00.000Z'
        }
      ]
    }
  ];
}

// ------------------------------------------------------------------
// Initialization & Connection Detection
// ------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', async () => {
  await detectBackendMode();
  await loadAdminShipments();
  handleDeepLinks();
});

async function detectBackendMode() {
  const savedUrl = (localStorage.getItem(STORAGE_KEYS.API_URL) || '').trim().replace(/\/+$/, '');
  const candidateBase = savedUrl || '';

  // On github.io without a custom API URL, skip fetch probe to avoid 404 console noise
  const isStaticHost = window.location.hostname.endsWith('github.io') && !savedUrl;

  if (!isStaticHost) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1800);
      const res = await fetch(`${candidateBase}/api/health`, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const json = await res.json();
        if (json && json.status === 'online') {
          appMode = 'api';
          apiBaseUrl = candidateBase;
          updateConnectionBadge();
          return;
        }
      }
    } catch {
      // Fallback to static GitHub Pages / localStorage mode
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
    label.textContent = apiBaseUrl ? 'API Remota Conectada' : 'Servidor SQLite Activo';
  } else {
    dot.classList.add('local');
    label.textContent = 'Modo GitHub Pages (Local)';
  }
}

function ensureLocalSeed() {
  if (!localStorage.getItem(STORAGE_KEYS.SHIPMENTS)) {
    localStorage.setItem(STORAGE_KEYS.SHIPMENTS, JSON.stringify(getDefaultSeedShipments()));
  }
  if (!localStorage.getItem(STORAGE_KEYS.CLIENTS)) {
    localStorage.setItem(STORAGE_KEYS.CLIENTS, JSON.stringify([
      {
        id: 1,
        stephy_id: '2188',
        nombre_completo: 'LUCERO EXPRESS',
        email: 'info@lucero.com.ve',
        telefono_1: '+58 422 3002525',
        ciudad: 'Valencia',
        pais: 'VENEZUELA',
        destino: 'CARACAS',
        estatus: 'Active'
      }
    ]));
  }
  if (!localStorage.getItem(STORAGE_KEYS.RECEIPTS)) {
    localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify([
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
        status_stephy: 'Warehouse',
        envio_codigo: null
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
// Navigation & Deep Links
// ------------------------------------------------------------------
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

  if (hash === '#admin') switchTab('admin');
  else if (hash === '#wallet') switchTab('wallet');
}

function switchTab(tabName) {
  const tabs = ['tracking', 'admin', 'wallet', 'casillero'];
  tabs.forEach(name => {
    const btn = document.getElementById(`tab-${name}`);
    const view = document.getElementById(`view-${name}`);
    if (btn) btn.classList.toggle('active', name === tabName);
    if (view) view.classList.toggle('active', name === tabName);
  });

  if (tabName === 'admin') {
    loadAdminShipments();
  } else if (tabName === 'wallet') {
    populateWalletSelector();
  } else if (tabName === 'casillero') {
    loadCasilleroData();
  }
}

// ------------------------------------------------------------------
// Tracking Search
// ------------------------------------------------------------------
function quickSearch(code) {
  switchTab('tracking');
  const input = document.getElementById('search-input');
  if (input) input.value = code;
  performSearch(code);
}

function handleSearch(event) {
  event.preventDefault();
  const code = document.getElementById('search-input').value.trim();
  if (code) performSearch(code);
}

async function performSearch(rawCode) {
  const code = rawCode.trim().toUpperCase();
  const resultContainer = document.getElementById('tracking-result');
  resultContainer.innerHTML = `<div class="tracking-card" style="text-align:center;">Buscando envío <strong>${escapeHtml(code)}</strong>...</div>`;
  resultContainer.classList.remove('hidden');

  if (appMode === 'api') {
    try {
      const res = await fetch(`${apiBaseUrl}/api/tracking/${encodeURIComponent(code)}`);
      const data = await res.json();
      if (!res.ok || !data.success) {
        renderTrackingNotFound(data.error || `No se encontró el código '${code}'.`);
        return;
      }
      renderTrackingResult(data.data);
      return;
    } catch (err) {
      console.error('Search error:', err);
      renderTrackingNotFound('Error al conectar con el servidor de rastreo.');
      return;
    }
  }

  // Local / GitHub Pages mode lookup (codigo_interno or numero_hbl)
  const shipments = getLocalShipments();
  let match = shipments.find(s => s.codigo_interno.toUpperCase() === code);
  if (!match) {
    match = shipments.find(s =>
      (s.master_bls || []).some(m => m.house_bl && m.house_bl.numero_hbl.toUpperCase() === code)
    );
  }

  if (!match) {
    renderTrackingNotFound(`No se encontró ningún envío con el código o HBL '${code}'.`);
    return;
  }

  const enriched = {
    ...match,
    master_bls: (match.master_bls || []).map(mbl => {
      const idx = STATUS_STEPS.indexOf(mbl.status || 'En almacén origen');
      return {
        ...mbl,
        status_step_index: idx === -1 ? 0 : idx,
        total_steps: STATUS_STEPS.length,
        status_steps: STATUS_STEPS
      };
    })
  };
  renderTrackingResult(enriched);
}

function renderTrackingNotFound(message) {
  const resultContainer = document.getElementById('tracking-result');
  resultContainer.innerHTML = `
    <div class="tracking-card" style="text-align:center;">
      <h3 style="color:var(--accent-red); margin-bottom: 8px; font-weight:800;">No se encontró información</h3>
      <p style="color:var(--text-secondary);">${escapeHtml(message)}</p>
    </div>
  `;
}

function renderTrackingResult(shipment) {
  const resultContainer = document.getElementById('tracking-result');

  const mblsHtml = (shipment.master_bls || []).map(mbl => {
    const hbl = mbl.house_bl || {};
    const steps = mbl.status_steps || STATUS_STEPS;
    const stepIndex = typeof mbl.status_step_index === 'number'
      ? mbl.status_step_index
      : Math.max(0, steps.indexOf(mbl.status || 'En almacén origen'));

    const stepsHtml = steps.map((stepName, idx) => {
      let stepClass = '';
      if (idx < stepIndex) stepClass = 'completed';
      else if (idx === stepIndex) stepClass = 'current';
      return `
        <div class="step-node ${stepClass}">
          <div class="step-circle">${idx < stepIndex ? '✓' : (idx + 1)}</div>
          <div class="step-label">${escapeHtml(stepName)}</div>
        </div>
      `;
    }).join('');

    const fillPercent = steps.length > 1 ? (stepIndex / (steps.length - 1)) * 100 : 0;
    const isDelivered = mbl.status === 'Entregado';

    return `
      <div class="container-card">
        <div class="container-header">
          <div>
            <span style="font-size:11px; text-transform:uppercase; color:var(--text-muted); font-weight:700;">Contenedor Master BL #${mbl.posicion}</span>
            <div class="mbl-number">${escapeHtml(mbl.numero_mbl)}</div>
          </div>
          <span class="badge-status ${isDelivered ? 'delivered' : ''}">${escapeHtml(mbl.status)}</span>
        </div>

        <div class="progress-tracker">
          <div class="progress-line-fill" style="width: calc(${fillPercent}% - 24px);"></div>
          ${stepsHtml}
        </div>

        <div class="details-grid">
          <div>
            <div class="detail-row"><span class="lbl">House BL (HBL):</span> <span class="val" style="color:var(--amber-gold-hover);">${escapeHtml(hbl.numero_hbl || 'N/A')}</span></div>
            <div class="detail-row"><span class="lbl">Estatus Heredado HBL:</span> <span class="val">${escapeHtml(hbl.status || mbl.status)}</span></div>
            <div class="detail-row"><span class="lbl">Naviera / Consolidador:</span> <span class="val">${escapeHtml(mbl.naviera_consolidador || 'Lucero Line')}</span></div>
          </div>
          <div>
            <div class="detail-row"><span class="lbl">Piezas / Bultos:</span> <span class="val">${hbl.piezas || 1} bulto(s)</span></div>
            <div class="detail-row"><span class="lbl">Peso Total:</span> <span class="val">${hbl.peso_kg || 0} kg</span></div>
            <div class="detail-row"><span class="lbl">Volumen CBM:</span> <span class="val">${hbl.volumen_cbm || 0} m³</span></div>
            <div class="detail-row"><span class="lbl">ETA Llegada:</span> <span class="val" style="color:var(--accent-sky);">${escapeHtml(mbl.eta || 'Por confirmar')}</span></div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  resultContainer.innerHTML = `
    <div class="tracking-card">
      <div class="tracking-header">
        <div>
          <span style="font-size:11.5px; color:var(--text-muted); text-transform:uppercase; font-weight:700;">Código Interno de Seguimiento</span>
          <div class="tracking-code-pill">${escapeHtml(shipment.codigo_interno)}</div>
          <div class="client-name">Cliente: <strong>${escapeHtml(shipment.cliente_nombre)}</strong></div>
        </div>
        <div style="text-align:right;">
          <span style="font-size:11.5px; color:var(--text-muted); font-weight:600;">Fecha Registro</span>
          <div style="font-size:14px; font-weight:700; color:var(--text-primary);">${new Date(shipment.created_at).toLocaleDateString('es-ES')}</div>
        </div>
      </div>

      <h3 style="font-size:16px; font-weight:800; color:var(--carbon-black); margin-bottom:14px;">Detalle de Contenedores y Carga LCL</h3>
      ${mblsHtml}

      <div class="wallet-cta-banner">
        <div class="wallet-cta-text">
          <h3>📱 Tarjeta Digital para Apple & Google Wallet</h3>
          <p>Guarda este envío en tu smartphone para recibir notificaciones PUSH automáticas en tu pantalla de bloqueo cuando cambie el estatus o ETA.</p>
        </div>
        <button type="button" class="btn-primary" onclick="openWalletForCode('${escapeJs(shipment.codigo_interno)}')">
          Abrir Tarjeta Wallet
        </button>
      </div>
    </div>
  `;
}

// ------------------------------------------------------------------
// Admin Panel: List, Create, Update, Delete
// ------------------------------------------------------------------
function toggleMbl2Form() {
  const checkbox = document.getElementById('toggle-mbl2');
  const mbl2Block = document.getElementById('mbl2-block');
  const mbl2Input = document.getElementById('mbl2_numero');
  if (checkbox.checked) {
    mbl2Block.classList.remove('hidden');
    mbl2Input.required = true;
  } else {
    mbl2Block.classList.add('hidden');
    mbl2Input.required = false;
  }
}

async function loadAdminShipments() {
  let shipments = [];

  if (appMode === 'api') {
    try {
      const res = await fetch(`${apiBaseUrl}/api/shipments`);
      const data = await res.json();
      if (data.success) shipments = data.data;
    } catch (err) {
      console.error('Error loading API shipments:', err);
    }
  } else {
    shipments = getLocalShipments();
  }

  currentAdminShipments = shipments;
  updateMetrics(shipments);
  renderAdminTable(shipments);
  populateWalletSelector();
}

function updateMetrics(shipments) {
  document.getElementById('stat-total-shipments').textContent = shipments.length;
  let activeMbls = 0;
  let totalPasses = 0;
  shipments.forEach(s => {
    activeMbls += (s.master_bls || []).length;
    totalPasses += (s.wallet_passes || []).length;
  });
  document.getElementById('stat-active-mbls').textContent = activeMbls;
  document.getElementById('stat-wallet-passes').textContent = totalPasses;
}

function renderAdminTable(shipments) {
  const tbody = document.getElementById('shipments-table-body');
  if (!shipments || shipments.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:24px; color:var(--text-muted);">No hay envíos registrados aún.</td></tr>';
    return;
  }

  tbody.innerHTML = shipments.map(envio => {
    const mblsList = (envio.master_bls || []).map(mbl => `
      <div style="margin-bottom:6px;">
        <strong style="color:var(--carbon-black);">Pos #${mbl.posicion}:</strong> ${escapeHtml(mbl.numero_mbl)}
        <br><span style="font-size:11.5px; color:var(--text-muted);">${escapeHtml(mbl.naviera_consolidador || 'Lucero')}</span>
      </div>
    `).join('');

    const hblsList = (envio.master_bls || []).map(mbl => {
      const hbl = mbl.house_bl || {};
      return `
        <div style="margin-bottom:6px;">
          <strong>${escapeHtml(hbl.numero_hbl || 'N/A')}</strong>
          <br><span style="font-size:11.5px; color:var(--accent-sky); font-weight:600;">${hbl.volumen_cbm || 0} m³ / ${hbl.peso_kg || 0} kg</span>
        </div>
      `;
    }).join('');

    const statusList = (envio.master_bls || []).map(mbl => `
      <div style="margin-bottom:8px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
        <span class="badge-status ${mbl.status === 'Entregado' ? 'delivered' : ''}">${escapeHtml(mbl.status)}</span>
        <button type="button" class="btn-secondary btn-sm" onclick="openUpdateModal(${mbl.id}, '${escapeJs(mbl.status)}', '${escapeJs(mbl.eta || '')}', '${escapeJs(mbl.naviera_consolidador || '')}', '${escapeJs(envio.codigo_interno)}')">
          Editar
        </button>
      </div>
    `).join('');

    const etaList = (envio.master_bls || []).map(mbl => `
      <div style="margin-bottom:8px; font-size:13px; color:var(--accent-sky); font-weight:600;">
        ${escapeHtml(mbl.eta || 'Por definir')}
      </div>
    `).join('');

    const passCount = (envio.wallet_passes || []).length;

    return `
      <tr>
        <td>
          <strong style="color:var(--carbon-black); font-size:15px;">${escapeHtml(envio.codigo_interno)}</strong>
          <br><small style="color:var(--text-muted);">ID: ${envio.id}</small>
        </td>
        <td>
          <strong>${escapeHtml(envio.cliente_nombre)}</strong>
          <br><small style="color:var(--text-muted);">${escapeHtml(envio.cliente_email || 'Sin correo')}</small>
        </td>
        <td>${mblsList}</td>
        <td>${hblsList}</td>
        <td>${statusList}</td>
        <td>${etaList}</td>
        <td>
          <span class="badge-status" style="background:${passCount > 0 ? 'var(--accent-emerald-bg)' : 'var(--surface-muted)'}; color:${passCount > 0 ? 'var(--accent-emerald)' : 'var(--text-muted)'}; border-color:${passCount > 0 ? 'var(--accent-emerald-border)' : 'var(--border-light)'};">
            ${passCount} pases
          </span>
        </td>
        <td>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn-secondary btn-sm" onclick="openWalletForCode('${escapeJs(envio.codigo_interno)}')">
              Wallet
            </button>
            <button type="button" class="btn-danger-outline" onclick="handleDeleteShipment(${envio.id}, '${escapeJs(envio.codigo_interno)}')">
              Eliminar
            </button>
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

  const mbl1 = {
    posicion: 1,
    numero_mbl: document.getElementById('mbl1_numero').value.trim().toUpperCase(),
    naviera_consolidador: document.getElementById('mbl1_naviera').value.trim(),
    eta: document.getElementById('mbl1_eta').value,
    status: document.getElementById('mbl1_status').value,
    piezas: Number(document.getElementById('mbl1_piezas').value) || 1,
    peso_kg: Number(document.getElementById('mbl1_peso').value) || 0,
    volumen_cbm: Number(document.getElementById('mbl1_volumen').value) || 0
  };

  const master_bls = [mbl1];

  if (document.getElementById('toggle-mbl2').checked) {
    master_bls.push({
      posicion: 2,
      numero_mbl: document.getElementById('mbl2_numero').value.trim().toUpperCase(),
      naviera_consolidador: document.getElementById('mbl2_naviera').value.trim(),
      eta: document.getElementById('mbl2_eta').value,
      status: document.getElementById('mbl2_status').value,
      piezas: Number(document.getElementById('mbl2_piezas').value) || 1,
      peso_kg: Number(document.getElementById('mbl2_peso').value) || 0,
      volumen_cbm: Number(document.getElementById('mbl2_volumen').value) || 0
    });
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
      showToast(`✅ Envío ${codigo_interno} creado. Onboarding email enviado.`);
    } catch (err) {
      console.error('Error creating shipment:', err);
      showToast('❌ Error de conexión con el servidor.');
      return;
    }
  } else {
    const shipments = getLocalShipments();
    if (shipments.some(s => s.codigo_interno.toUpperCase() === codigo_interno)) {
      showToast(`❌ Ya existe un envío con el código ${codigo_interno}.`);
      return;
    }

    const nowId = Date.now();
    const newShipment = {
      id: nowId,
      codigo_interno,
      cliente_nombre,
      cliente_email: cliente_email || null,
      created_at: new Date().toISOString(),
      master_bls: master_bls.map((m, idx) => ({
        id: nowId + idx + 1,
        numero_mbl: m.numero_mbl,
        naviera_consolidador: m.naviera_consolidador || 'Lucero Line',
        posicion: m.posicion,
        status: m.status,
        eta: m.eta || null,
        house_bl: {
          id: nowId + idx + 100,
          numero_hbl: `HBL-${m.numero_mbl}`,
          status: m.status, // Inheritance rule
          eta: m.eta || null,
          piezas: m.piezas,
          peso_kg: m.peso_kg,
          volumen_cbm: m.volumen_cbm
        }
      })),
      wallet_passes: []
    };

    shipments.unshift(newShipment);
    saveLocalShipments(shipments);
    appendNotificationLog({
      type: 'EMAIL_ONBOARDING',
      code: codigo_interno,
      detail: cliente_email
        ? `Onboarding email preparado para ${cliente_email} con enlace Smart Wallet.`
        : 'Envío registrado sin correo; Tarjeta Wallet lista para compartir.'
    });
    showToast(`✅ Envío ${codigo_interno} guardado en modo local.`);
  }

  document.getElementById('create-shipment-form').reset();
  document.getElementById('mbl2-block').classList.add('hidden');
  document.getElementById('mbl2_numero').required = false;
  await loadAdminShipments();
}

function openUpdateModal(mblId, currentStatus, currentEta, naviera, envioCode) {
  document.getElementById('update-mbl-id').value = mblId;
  document.getElementById('modal-title').textContent = `Actualizar MBL — Envío ${envioCode}`;
  document.getElementById('update-status').value = currentStatus || 'En almacén origen';
  document.getElementById('update-eta').value = currentEta || '';
  document.getElementById('update-naviera').value = naviera || '';
  document.getElementById('update-modal').classList.remove('hidden');
}

function closeUpdateModal() {
  document.getElementById('update-modal').classList.add('hidden');
}

async function submitUpdateMBL(event) {
  event.preventDefault();

  const mblId = Number(document.getElementById('update-mbl-id').value);
  const status = document.getElementById('update-status').value;
  const eta = document.getElementById('update-eta').value;
  const naviera_consolidador = document.getElementById('update-naviera').value;

  if (appMode === 'api') {
    try {
      const res = await fetch(`${apiBaseUrl}/api/shipments/master-bl/${mblId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, eta, naviera_consolidador })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast('❌ ' + (data.error || 'Error actualizando estatus.'));
        return;
      }
      showToast(`✅ Estatus "${status}" sincronizado al House BL. Push Wallet enviado (sin email).`);
    } catch (err) {
      console.error('Update MBL error:', err);
      showToast('❌ Error de conexión con el servidor.');
      return;
    }
  } else {
    const shipments = getLocalShipments();
    let updatedCode = '';
    for (const envio of shipments) {
      const mbl = (envio.master_bls || []).find(m => Number(m.id) === mblId);
      if (mbl) {
        mbl.status = status;
        mbl.eta = eta || null;
        mbl.naviera_consolidador = naviera_consolidador;
        if (mbl.house_bl) {
          mbl.house_bl.status = status; // Inheritance rule
          mbl.house_bl.eta = eta || null;
        }
        updatedCode = envio.codigo_interno;
        break;
      }
    }
    saveLocalShipments(shipments);
    appendNotificationLog({
      type: 'WALLET_PUSH',
      code: updatedCode,
      detail: `HBL sincronizado a "${status}". Push Wallet disparado (sin email).`
    });
    showToast(`✅ Estatus "${status}" sincronizado al HBL. Push Wallet registrado.`);
  }

  closeUpdateModal();
  await loadAdminShipments();
}

async function handleDeleteShipment(envioId, code) {
  if (!confirm(`¿Eliminar el envío ${code} y todos sus contenedores vinculados?`)) return;

  if (appMode === 'api') {
    try {
      const res = await fetch(`${apiBaseUrl}/api/shipments/${envioId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast('❌ ' + (data.error || 'No se pudo eliminar.'));
        return;
      }
    } catch {
      showToast('❌ Error conectando con el servidor.');
      return;
    }
  } else {
    const shipments = getLocalShipments().filter(s => Number(s.id) !== Number(envioId));
    saveLocalShipments(shipments);
  }

  showToast(`🗑️ Envío ${code} eliminado.`);
  await loadAdminShipments();
}

// ------------------------------------------------------------------
// Smart Wallet Cards Studio (Client-side & Server-compatible)
// ------------------------------------------------------------------
function openWalletForCode(code) {
  switchTab('wallet');
  const select = document.getElementById('wallet-shipment-select');
  if (select) select.value = code;
  renderWalletStudio(code);
}

function populateWalletSelector() {
  const select = document.getElementById('wallet-shipment-select');
  if (!select) return;

  const previous = select.value;
  if (currentAdminShipments.length === 0) {
    select.innerHTML = '<option value="">Sin envíos disponibles</option>';
    renderWalletStudio('');
    return;
  }

  select.innerHTML = currentAdminShipments.map(s =>
    `<option value="${escapeHtml(s.codigo_interno)}">${escapeHtml(s.codigo_interno)} — ${escapeHtml(s.cliente_nombre)}</option>`
  ).join('');

  const target = currentAdminShipments.some(s => s.codigo_interno === previous)
    ? previous
    : currentAdminShipments[0].codigo_interno;
  select.value = target;
  renderWalletStudio(target);
}

function renderWalletStudio(code) {
  const container = document.getElementById('wallet-studio-content');
  if (!container) return;

  const shipment = currentAdminShipments.find(s => s.codigo_interno === code);
  if (!shipment) {
    container.innerHTML = '<p style="color:var(--text-muted);">Selecciona o crea un envío para generar su Tarjeta Smart Wallet.</p>';
    return;
  }

  const firstMbl = (shipment.master_bls && shipment.master_bls[0]) || {};
  const hbl = firstMbl.house_bl || {};
  const baseHref = window.location.href.split('#')[0].split('?')[0];
  const shareUrl = `${baseHref}?pass=${encodeURIComponent(shipment.codigo_interno)}`;
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(shareUrl)}`;
  const logs = getNotificationLogs().slice(0, 8);

  container.innerHTML = `
    <div>
      <div class="wallet-pass-mockup">
        <div class="wallet-pass-top">
          <img src="./SVG/LOGOTIPO-white.svg" alt="Lucero Express" class="wallet-pass-logo">
          <span class="wallet-pass-badge">${escapeHtml(firstMbl.status || 'En almacén origen')}</span>
        </div>

        <div style="margin-bottom:14px;">
          <div class="wallet-field-lbl">Código Interno</div>
          <div class="wallet-field-gold">${escapeHtml(shipment.codigo_interno)}</div>
        </div>

        <div style="margin-bottom:14px;">
          <div class="wallet-field-lbl">Cliente</div>
          <div class="wallet-field-val">${escapeHtml(shipment.cliente_nombre)}</div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
          <div>
            <div class="wallet-field-lbl">Master BL</div>
            <div class="wallet-field-val">${escapeHtml(firstMbl.numero_mbl || 'N/A')}</div>
          </div>
          <div>
            <div class="wallet-field-lbl">House BL (Heredado)</div>
            <div class="wallet-field-val">${escapeHtml(hbl.numero_hbl || 'N/A')}</div>
          </div>
          <div>
            <div class="wallet-field-lbl">ETA Estimado</div>
            <div class="wallet-field-val" style="color:#38BDF8;">${escapeHtml(firstMbl.eta || 'Por confirmar')}</div>
          </div>
          <div>
            <div class="wallet-field-lbl">Contenedores</div>
            <div class="wallet-field-val">${(shipment.master_bls || []).length} MBL(s)</div>
          </div>
        </div>

        <div style="text-align:center;">
          <div class="wallet-qr-box">
            <img src="${qrSrc}" alt="QR Pase ${escapeHtml(shipment.codigo_interno)}">
          </div>
        </div>
      </div>
    </div>

    <div>
      <h3 style="font-size:17px; font-weight:800; color:var(--carbon-black); margin-bottom:8px;">
        Acciones de Tarjeta Smart Wallet
      </h3>
      <p style="font-size:13.5px; color:var(--text-secondary); margin-bottom:16px;">
        Genera el payload oficial para Apple PassKit o Google Wallet, o comparte el enlace directo del pase con tu cliente.
      </p>

      <div class="wallet-buttons-stack">
        <button type="button" class="btn-apple-wallet" style="border:1.5px solid var(--border-light);" onclick="downloadApplePass('${escapeJs(shipment.codigo_interno)}')">
          🍎 Descargar Payload Apple Wallet (.json)
        </button>
        <button type="button" class="btn-google-wallet" onclick="openGoogleWallet('${escapeJs(shipment.codigo_interno)}')">
          🤖 Abrir / Guardar en Google Wallet
        </button>
        <button type="button" class="btn-secondary" onclick="simulateRegisterWalletDevice('${escapeJs(shipment.codigo_interno)}')">
          📲 Simular Registro de Dispositivo Push
        </button>
        <button type="button" class="btn-dark" onclick="copyWalletShareUrl('${escapeJs(shareUrl)}')">
          🔗 Copiar Enlace Universal del Pase
        </button>
      </div>

      <h4 style="font-size:14px; font-weight:800; color:var(--carbon-black); margin:24px 0 10px;">
        Historial de Notificaciones (1 Email Onboarding / Push-Only Updates)
      </h4>
      <div class="activity-log">
        ${logs.length === 0
          ? '<div style="font-size:12.5px; color:var(--text-muted);">Sin eventos recientes.</div>'
          : logs.map(l => `
            <div class="activity-item">
              <div class="activity-time">${new Date(l.time).toLocaleString('es-ES')} · <strong>${escapeHtml(l.code)}</strong></div>
              <div>${escapeHtml(l.detail)}</div>
            </div>
          `).join('')}
      </div>
    </div>
  `;
}

function downloadApplePass(code) {
  if (appMode === 'api') {
    window.open(`${apiBaseUrl}/pass/${encodeURIComponent(code)}?format=apple`, '_blank');
    return;
  }
  const shipment = currentAdminShipments.find(s => s.codigo_interno === code);
  if (!shipment) return;
  const mbl = (shipment.master_bls && shipment.master_bls[0]) || {};
  const hbl = mbl.house_bl || {};

  const payload = {
    formatVersion: 1,
    passTypeIdentifier: 'pass.ve.com.lucero.app',
    serialNumber: `LUCERO-${shipment.codigo_interno}-${mbl.posicion || 1}`,
    organizationName: 'Lucero Express',
    description: `Seguimiento LCL - ${shipment.codigo_interno}`,
    foregroundColor: 'rgb(255, 255, 255)',
    backgroundColor: 'rgb(28, 25, 23)',
    labelColor: 'rgb(242, 169, 0)',
    primaryFields: [{ key: 'status', label: 'ESTATUS ACTUAL', value: mbl.status || 'En almacén origen' }],
    secondaryFields: [
      { key: 'cliente', label: 'CLIENTE', value: shipment.cliente_nombre },
      { key: 'eta', label: 'ETA', value: mbl.eta || 'Por confirmar' }
    ],
    auxiliaryFields: [
      { key: 'mbl', label: 'MASTER BL', value: mbl.numero_mbl || 'N/A' },
      { key: 'hbl', label: 'HOUSE BL', value: hbl.numero_hbl || 'N/A' }
    ]
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${shipment.codigo_interno}-apple-pass.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`🍎 Payload Apple Wallet descargado (${shipment.codigo_interno}).`);
}

async function openGoogleWallet(code) {
  if (appMode === 'api') {
    try {
      const res = await fetch(`${apiBaseUrl}/pass/${encodeURIComponent(code)}?format=google`);
      const data = await res.json();
      if (data.saveUrl) {
        window.open(data.saveUrl, '_blank');
        return;
      }
    } catch {
      // Fallback below
    }
  }
  const shipment = currentAdminShipments.find(s => s.codigo_interno === code);
  if (!shipment) return;
  const mbl = (shipment.master_bls && shipment.master_bls[0]) || {};
  const payload = {
    id: `3388000000000000000.${shipment.codigo_interno}_MBL1`,
    classId: '3388000000000000000.lucero_lcl_shipment',
    state: 'ACTIVE',
    cardTitle: { defaultValue: { language: 'es-419', value: 'LUCERO EXPRESS LCL' } },
    header: { defaultValue: { language: 'es-419', value: shipment.cliente_nombre } },
    subheader: { defaultValue: { language: 'es-419', value: `CÓDIGO: ${shipment.codigo_interno}` } },
    hexBackgroundColor: '#1C1917',
    textModulesData: [
      { id: 'status', header: 'ESTATUS', body: mbl.status || 'En almacén origen' },
      { id: 'eta', header: 'ETA', body: mbl.eta || 'Por confirmar' }
    ]
  };
  const saveUrl = `https://pay.google.com/gp/v/save/${encodeURIComponent(JSON.stringify(payload))}`;
  window.open(saveUrl, '_blank');
}

async function simulateRegisterWalletDevice(code) {
  const shipment = currentAdminShipments.find(s => s.codigo_interno === code);
  if (!shipment) return;

  const isIOS = /iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent);
  const plataforma = isIOS ? 'apple' : 'google';

  if (appMode === 'api') {
    await fetch(`${apiBaseUrl}/api/wallet/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        envio_id: shipment.id,
        plataforma,
        device_id: `web-${Math.random().toString(36).slice(2, 8)}`,
        push_token: `push-${Date.now()}`,
        google_object_id: `3388000000000000000.${shipment.codigo_interno}_MBL1`
      })
    });
  } else {
    const list = getLocalShipments();
    const target = list.find(s => s.codigo_interno === code);
    if (target) {
      target.wallet_passes = target.wallet_passes || [];
      target.wallet_passes.push({
        id: Date.now(),
        plataforma,
        device_id: `web-${Math.random().toString(36).slice(2, 8)}`,
        updated_at: new Date().toISOString()
      });
      saveLocalShipments(list);
    }
    appendNotificationLog({
      type: 'WALLET_REGISTER',
      code,
      detail: `Dispositivo ${plataforma.toUpperCase()} registrado para notificaciones push.`
    });
  }

  showToast(`📲 Dispositivo ${plataforma.toUpperCase()} registrado en ${code}.`);
  await loadAdminShipments();
  renderWalletStudio(code);
}

function copyWalletShareUrl(url) {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(url).then(() => showToast('🔗 Enlace de tarjeta Wallet copiado.'));
  } else {
    prompt('Copia este enlace:', url);
  }
}

// ------------------------------------------------------------------
// Export / Import JSON & Settings Modal
// ------------------------------------------------------------------
function exportShipmentsJson() {
  const data = JSON.stringify(currentAdminShipments, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lucero-envios-${new Date().toISOString().slice(0, 10)}.json`;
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
      if (!Array.isArray(parsed)) throw new Error('Formato inválido');
      saveLocalShipments(parsed);
      showToast(`✅ ${parsed.length} envíos importados al navegador.`);
      await loadAdminShipments();
    } catch {
      showToast('❌ El archivo JSON no tiene un formato válido.');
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
  await loadAdminShipments();
  showToast(appMode === 'api' ? '✅ Conectado al servidor API.' : '✅ Modo GitHub Pages (Local) activo.');
}

async function resetDemoData() {
  if (!confirm('¿Restaurar los datos de demostración en el navegador?')) return;
  localStorage.setItem(STORAGE_KEYS.SHIPMENTS, JSON.stringify(getDefaultSeedShipments()));
  closeSettingsModal();
  await loadAdminShipments();
  showToast('🔄 Datos de demostración restaurados.');
}

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------
function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4200);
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

// ------------------------------------------------------------------
// Casillero & Clientes (Stephy Tracking Integration)
// ------------------------------------------------------------------
async function loadCasilleroData() {
  let clients = [];
  let receipts = [];

  if (appMode === 'api') {
    try {
      const [cRes, rRes] = await Promise.all([
        fetch(`${apiBaseUrl}/api/clients`),
        fetch(`${apiBaseUrl}/api/receipts`)
      ]);
      const cJson = await cRes.json();
      const rJson = await rRes.json();
      if (cJson.success) clients = cJson.data;
      if (rJson.success) receipts = rJson.data;
    } catch (err) {
      console.error('Error loading casillero data:', err);
    }
  } else {
    ensureLocalSeed();
    clients = JSON.parse(localStorage.getItem(STORAGE_KEYS.CLIENTS) || '[]');
    receipts = JSON.parse(localStorage.getItem(STORAGE_KEYS.RECEIPTS) || '[]');
  }

  renderReceiptsTable(receipts);
  renderClientsTable(clients);
}

function renderReceiptsTable(receipts) {
  const tbody = document.getElementById('receipts-table-body');
  if (!tbody) return;
  if (!receipts.length) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:24px; color:var(--text-muted);">No hay recibos de casillero registrados.</td></tr>';
    return;
  }

  tbody.innerHTML = receipts.map(r => {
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

function renderClientsTable(clients) {
  const tbody = document.getElementById('clients-table-body');
  if (!tbody) return;
  if (!clients.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:24px; color:var(--text-muted);">No hay clientes registrados.</td></tr>';
    return;
  }

  tbody.innerHTML = clients.map(c => `
    <tr>
      <td><strong>${escapeHtml(c.stephy_id ? `#${c.stephy_id}` : 'Local')}</strong></td>
      <td><strong>${escapeHtml(c.nombre_completo)}</strong></td>
      <td>
        <div>${escapeHtml(c.email || 'Sin correo')}</div>
        <small style="color:var(--text-muted);">${escapeHtml(c.telefono_1 || '')}</small>
      </td>
      <td>${escapeHtml(c.ciudad || '-')} → <strong>${escapeHtml(c.destino || 'CARACAS')}</strong></td>
      <td><span class="badge-status delivered">${escapeHtml(c.estatus || 'Active')}</span></td>
    </tr>
  `).join('');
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
    try {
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
      showToast('✅ Cliente guardado en base de datos.');
    } catch {
      showToast('❌ Error conectando con el servidor.');
      return;
    }
  } else {
    const clients = JSON.parse(localStorage.getItem(STORAGE_KEYS.CLIENTS) || '[]');
    clients.unshift({ id: Date.now(), stephy_id: null, estatus: 'Active', ...payload });
    localStorage.setItem(STORAGE_KEYS.CLIENTS, JSON.stringify(clients));
    showToast('✅ Cliente guardado en modo local.');
  }

  document.getElementById('create-client-form').reset();
  await loadCasilleroData();
}

async function handleStephySync() {
  if (appMode !== 'api') {
    showToast('ℹ️ La sincronización automática con Stephy requiere el servidor Node activo.');
    return;
  }
  showToast('🔄 Sincronizando con Stephy Tracking...');
  try {
    const res = await fetch(`${apiBaseUrl}/api/sync/stephy`, { method: 'POST' });
    const data = await res.json();
    showToast((data.success ? '✅ ' : '⚠️ ') + (data.message || 'Sincronización finalizada.'));
    await loadCasilleroData();
  } catch {
    showToast('❌ Error al sincronizar con Stephy Tracking.');
  }
}

function consolidateReceipt(consignee, piezas, pesoKg, volumenCbm) {
  switchTab('admin');
  const cleanName = consignee.replace(/\s*\[\d+\]\s*$/, '').trim();
  if (cleanName) document.getElementById('cliente_nombre').value = cleanName;
  document.getElementById('mbl1_piezas').value = piezas || 1;
  document.getElementById('mbl1_peso').value = pesoKg || 0;
  document.getElementById('mbl1_volumen').value = volumenCbm || 0;
  document.getElementById('codigo_interno').focus();
  showToast('📦 Datos del casillero cargados en el formulario de Envío LCL.');
}
