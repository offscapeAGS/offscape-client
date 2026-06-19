import { Merchant } from './api.js';

// ==================== MERCHANT DASHBOARD VIEW ====================
// Backend Alignment Version — v1.1
// Extends the base MerchantDashView to connect every UI section to
// its backend endpoint, SSE event, or trust gate.
//
// ─── API ENDPOINTS CONSUMED ─────────────────────────────────────
//  GET  /api/merchant/dashboard                → Overview stats + trust level card
//  GET  /api/merchant/trust-score              → Trust score breakdown
//  GET  /api/merchant/kyc/status               → KYC status banner
//  POST /api/merchant/orders                   → Post single shipment (Section: Post Shipment)
//  POST /api/merchant/orders/:id/bid-open      → Open bidding (Level 3+)
//  POST /api/merchant/orders/bulk/preview      → Geocode + lock fees before payment
//  POST /api/merchant/orders/bulk              → Create batch record (after preview)
//  POST /api/merchant/orders/bulk/:id/pay      → Initiate batch payment
//  GET  /api/merchant/orders/bulk/:id          → Batch status — SSE fallback polling
//  PATCH /api/merchant/orders/bulk/:id         → Cancel or retry failed orders
//  GET  /api/merchant/riders                   → List merchant's linked riders
//  POST /api/merchant/riders/onboard-link      → Generate rider referral link
//  POST /api/merchant/kyc/tier2/submit         → Upload KYC documents (multipart)
//
// ─── SSE EVENTS CONSUMED (via existing sseManager.js) ───────────
//  batch:progress   → Live bulk order progress bar + counters
//  batch:complete   → Batch completion summary screen
//  trust:levelup    → Level-up overlay + dashboard refresh
//  kyc:approved     → KYC banner update + feature unlock toast
//  kyc:rejected     → KYC rejection reason banner
//
// ─── TRUST GATE BEHAVIOUR ───────────────────────────────────────
//  Level 1 → Overview, Post Shipment (auto-match only), History, Wallet
//  Level 2 → + Direct assignment, COD, My Riders tab, KYC Tier 2 upload
//  Level 3 → + Bulk Orders tab, Open Bidding in Post Shipment
//  Level 4 → + Fast processing speed in Bulk Orders, 4.5% fee display


// ─── SSE Connection ──────────────────────────────────────────────
// Opens a persistent SSE connection to receive real-time events.
// Backend serves this via the existing sseManager.js endpoint.
// [BACKEND: GET /api/sse — returns text/event-stream]
let _sseSource = null;

function connectMerchantSSE() {
  if (_sseSource) return;
  _sseSource = new EventSource('/api/sse');

  // [SSE EVENT: batch:progress]
  // Payload: { processed, successful, failed, progress, eta, currentOrder: { from, to, status } }
  _sseSource.addEventListener('batch:progress', e => {
    const d = JSON.parse(e.data);
    const bar  = document.getElementById('bulk-progress-bar');
    const pct  = document.getElementById('bulk-progress-pct');
    const proc = document.getElementById('bulk-processed');
    const ok   = document.getElementById('bulk-successful');
    const fail = document.getElementById('bulk-failed');
    const eta  = document.getElementById('bulk-eta');
    const cur  = document.getElementById('bulk-current-order');
    if (bar)  bar.style.width  = d.progress + '%';
    if (pct)  pct.textContent  = Math.round(d.progress) + '%';
    if (proc) proc.textContent = d.processed;
    if (ok)   ok.textContent   = d.successful;
    if (fail) fail.textContent = d.failed;
    if (eta)  eta.textContent  = d.eta;
    if (cur && d.currentOrder) {
      cur.textContent = `${d.currentOrder.from} → ${d.currentOrder.to} (${d.currentOrder.status})`;
    }
  });

  // [SSE EVENT: batch:complete]
  // Payload: { batchId, status, successful, failed, totalCost }
  _sseSource.addEventListener('batch:complete', e => {
    const d = JSON.parse(e.data);
    showBulkComplete(d);
  });

  // [SSE EVENT: trust:levelup]
  // Payload: { newLevel, levelName, unlockedFeatures: [] }
  _sseSource.addEventListener('trust:levelup', e => {
    const d = JSON.parse(e.data);
    showLevelUpOverlay(d);
    refreshDashboardStats();
  });

  // [SSE EVENT: kyc:approved]
  // Payload: { level, newFeatures: [] }
  _sseSource.addEventListener('kyc:approved', e => {
    const d = JSON.parse(e.data);
    showToast('✅ KYC approved! New features unlocked.', 'success');
    refreshKYCBanner();
    refreshDashboardStats();
  });

  // [SSE EVENT: kyc:rejected]
  // Payload: { reason }
  _sseSource.addEventListener('kyc:rejected', e => {
    const d = JSON.parse(e.data);
    showToast(`❌ KYC rejected: ${d.reason}`, 'error');
    refreshKYCBanner();
  });

  _sseSource.onerror = () => {
    _sseSource.close();
    _sseSource = null;
    setTimeout(connectMerchantSSE, 5000); // reconnect after 5s
  };
}


// API calls handled by Merchant export from api.js — see import at top


// ─── Trust Gate Check ────────────────────────────────────────────
// Called before rendering gated panels. If the merchant's level is
// insufficient, renders a locked-feature screen instead.
// The backend returns a 403 with a structured roadmap payload when a
// gated endpoint is hit — this mirrors that response in the UI.
function trustGate(merchantData, requiredLevel, panelId) {
  const levelMap = { '1_new': 1, '2_verified': 2, '3_established': 3, '4_trusted': 4 };
  const current  = levelMap[merchantData.trustLevel] || 1;
  if (current >= requiredLevel) return false; // gate passes

  const levelNames = { 2: 'Level 2: Verified', 3: 'Level 3: Established', 4: 'Level 4: Trusted' };
  const unlocks    = {
    2: ['Direct rider assignment', 'COD payments', 'My Riders tab'],
    3: ['Bulk Orders (up to 20/batch)', 'Open Bidding', 'Up to 50 riders'],
    4: ['Bulk Orders up to 50/batch', 'Fast processing', '4.5% platform fee']
  };

  const el = document.getElementById(panelId);
  if (!el) return true;

  // [BACKEND NOTE] The /api/merchant/dashboard response includes progressTo
  // which powers this screen. Expected shape:
  // { progressTo: { nextLevel, requirements: { successfulOrders, daysActive },
  //                 yourProgress: { successfulOrders, daysActive, progressPercent } } }
  el.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;padding:60px 20px;text-align:center">
      <div style="font-size:48px;margin-bottom:16px">🔒</div>
      <div style="font-family:'Switzer',sans-serif;font-size:22px;font-weight:800;margin-bottom:8px">
        ${levelNames[requiredLevel]} Required
      </div>
      <div style="color:var(--text2);font-size:14px;max-width:420px;margin-bottom:24px">
        You're currently at Level ${current}. Complete more deliveries to unlock this feature.
      </div>
      <div style="background:var(--bg);border:1.5px solid var(--border);border-radius:12px;padding:20px;max-width:380px;width:100%;margin-bottom:24px">
        <div style="font-size:13px;font-weight:700;margin-bottom:12px;color:var(--text1)">What unlocks at ${levelNames[requiredLevel]}:</div>
        ${unlocks[requiredLevel].map(f => `
          <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px">
            <span style="color:var(--success)">✓</span> ${f}
          </div>`).join('')}
      </div>
      <div style="background:var(--bg);border:1.5px solid var(--border);border-radius:12px;padding:16px;max-width:380px;width:100%;margin-bottom:20px">
        <div style="font-size:13px;font-weight:700;margin-bottom:10px">Your Progress</div>
        <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px">
          <span style="color:var(--text2)">Successful Orders</span>
          <span class="mono">${merchantData.successfulOrders || 0} / ${requiredLevel === 2 ? 10 : requiredLevel === 3 ? 50 : 100}</span>
        </div>
        <div style="height:6px;background:var(--border);border-radius:99px;overflow:hidden">
          <div style="height:100%;width:${merchantData.progressPercent || 0}%;background:var(--primary);border-radius:99px;transition:.4s"></div>
        </div>
      </div>
      <button class="btn btn-outline" onclick="mPanel('overview', document.querySelector('[data-panel=m-overview]'))">Back to Overview</button>
    </div>`;
  return true; // gate blocks
}


// ─── Dashboard Stats Refresh ─────────────────────────────────────
// [BACKEND: GET /api/merchant/dashboard]
// Expected response shape:
// {
//   merchant: { name, trustLevel, trustScore, successfulOrders, nextLevelAt,
//               progressPercent, featureAccessRestricted, features: {
//                 autoMatch, directAssignment, openBidding, bulkOrders,
//                 riderOnboarding, codPayments } },
//   stats: { activeShipments, revenueThisMonth, deliveriesDone, platformFeesPaid }
// }
async function refreshDashboardStats() {
  try {
    const data = await Merchant.getDashboard();
    updateTrustCard(data.merchant);
    updateKYCBanner(data.merchant);
    if (data.stats) {
      document.querySelectorAll('.stat-sv-active').forEach(el => el.textContent = data.stats.activeShipments);
      document.querySelectorAll('.stat-sv-revenue').forEach(el => el.textContent = '₦' + data.stats.revenueThisMonth.toLocaleString());
      document.querySelectorAll('.stat-sv-done').forEach(el => el.textContent = data.stats.deliveriesDone);
      document.querySelectorAll('.stat-sv-fees').forEach(el => el.textContent = '₦' + data.stats.platformFeesPaid.toLocaleString());
    }
    window._merchantData = data.merchant; // cache for trust gates
  } catch (e) {
    console.error('Dashboard refresh failed:', e);
  }
}


// ─── Trust Card Update ───────────────────────────────────────────
function updateTrustCard(merchant) {
  const card = document.getElementById('trust-level-card');
  if (!card || !merchant) return;
  const levelLabels  = { '1_new':'Level 1: New', '2_verified':'Level 2: Verified', '3_established':'Level 3: Established', '4_trusted':'Level 4: Trusted' };
  const levelColors  = { '1_new':'var(--text2)', '2_verified':'#3b82f6', '3_established':'#f59e0b', '4_trusted':'var(--success)' };
  const levelEmojis  = { '1_new':'🆕', '2_verified':'✅', '3_established':'🚀', '4_trusted':'👑' };
  const nextFeatures = {
    '1_new':         ['Direct rider assignment', 'COD payments', 'My Riders'],
    '2_verified':    ['Open Bidding', 'Bulk Orders (20/batch)', 'Manage 50 riders'],
    '3_established': ['Bulk Orders (50/batch)', 'Priority support', '4.5% fees'],
    '4_trusted':     []
  };

  const isTrusted = merchant.trustLevel === '4_trusted';
  card.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
      <div style="font-size:14px;font-weight:700;color:${levelColors[merchant.trustLevel]}">
        ${levelEmojis[merchant.trustLevel]} ${labelNames[merchant.trustLevel] || labelLabels[merchant.trustLevel]}
      </div>
      <span class="mono" style="font-size:12px;color:var(--text2)">Score: ${merchant.trustScore || 0}</span>
    </div>
    <div style="font-size:12px;color:var(--text2);margin-bottom:6px">
      ${isTrusted ? 'Maximum level reached' : `${merchant.successfulOrders || 0} / ${merchant.nextLevelAt || '?'} orders to next level`}
    </div>
    <div style="height:6px;background:var(--border);border-radius:99px;overflow:hidden;margin-bottom:12px">
      <div style="height:100%;width:${merchant.progressPercent || 0}%;background:${levelColors[merchant.trustLevel]};border-radius:99px;transition:.6s"></div>
    </div>
    ${nextFeatures[merchant.trustLevel] && nextFeatures[merchant.trustLevel].length ? `
      <div style="font-size:11px;color:var(--text2);margin-bottom:6px">Unlocks next:</div>
      ${nextFeatures[merchant.trustLevel].map(f => `
        <div style="font-size:12px;color:var(--text2);padding:2px 0">🔒 ${f}</div>`).join('')}` : `
      <div style="font-size:12px;color:var(--success)">All features unlocked ✓</div>`}
    ${merchant.featureAccessRestricted ? `
      <div style="margin-top:10px;padding:8px 10px;background:rgba(239,68,68,.1);border-radius:8px;font-size:12px;color:#ef4444">
        ⚠️ Advanced features temporarily restricted due to low trust score. Resolve disputes to restore access.
      </div>` : ''}`;
}


// ─── KYC Banner Refresh ──────────────────────────────────────────
// [BACKEND: GET /api/merchant/kyc/status]
// Expected response shape:
// { tier1: { status }, tier2: { status, submittedAt, rejectionReason }, tier3: { status } }
async function refreshKYCBanner() {
  try {
    const data = await Merchant.getKycStatus();
    updateKYCBanner(null, data);
  } catch(e) {}
}

function updateKYCBanner(merchant, kycData) {
  const banner = document.getElementById('kyc-banner');
  if (!banner) return;

  // If tier2 is not yet needed (Level 1) — hide banner
  if (merchant && merchant.successfulOrders < 10) { banner.style.display = 'none'; return; }

  const status = kycData?.tier2?.status || (merchant?.kycStatus);
  if (!status || status === 'approved') { banner.style.display = 'none'; return; }

  banner.style.display = 'block';
  if (status === 'pending') {
    banner.innerHTML = `
      <div class="kyc-banner pending">
        ⏳ <strong>KYC Under Review</strong> — Your documents were received. Admin will approve within 24–48 hours.
      </div>`;
  } else if (status === 'rejected') {
    banner.innerHTML = `
      <div class="kyc-banner rejected">
        ❌ <strong>KYC Rejected</strong> — ${kycData?.tier2?.rejectionReason || 'See details.'}
        <button class="btn btn-sm btn-outline" onclick="openKYCUpload()" style="margin-left:10px">Resubmit Documents</button>
      </div>`;
  } else if (status === 'not_required' || !status) {
    // Level 2 reached, KYC not yet submitted
    banner.innerHTML = `
      <div class="kyc-banner action-needed">
        📋 <strong>Business Verification Required</strong> — You've reached Level 2. Upload your documents to unlock rider onboarding.
        <button class="btn btn-sm btn-primary" onclick="openKYCUpload()" style="margin-left:10px">Upload Documents</button>
      </div>`;
  }
}


// ─── KYC Upload Modal ────────────────────────────────────────────
// [BACKEND: POST /api/merchant/kyc/tier2/submit — multipart/form-data]
// Fields by merchant type:
//   logistics_operator: cacCert, ownerId, addressPhoto, bankStatements[]
//   business_owner:     cacCert, ownerId, addressPhoto
//   vendor:             no KYC required
function openKYCUpload() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal" style="max-width:520px">
      <div class="modal-head">
        <span style="font-weight:700">📋 Business Verification (KYC Tier 2)</span>
        <button class="btn btn-ghost btn-sm" onclick="this.closest('.modal-overlay').remove()">✕</button>
      </div>
      <div class="modal-body">
        <div style="font-size:13px;color:var(--text2);margin-bottom:16px">
          Upload your business documents for verification. Approval takes 24–48 hours.
        </div>
        <div class="form-group">
          <label>CAC Certificate <span style="color:var(--red)">*</span></label>
          <input type="file" id="kyc-cac" class="form-input" accept=".pdf,.jpg,.jpeg,.png">
        </div>
        <div class="form-group">
          <label>Owner ID (National ID / Passport) <span style="color:var(--red)">*</span></label>
          <input type="file" id="kyc-id" class="form-input" accept=".pdf,.jpg,.jpeg,.png">
        </div>
        <div class="form-group">
          <label>Business Address Photo (must be geotagged) <span style="color:var(--red)">*</span></label>
          <input type="file" id="kyc-address" class="form-input" accept=".jpg,.jpeg,.png">
          <div style="font-size:11px;color:var(--text2);margin-top:4px">
            ℹ️ Take the photo at your business location with location services on.
          </div>
        </div>
        <div class="form-group" id="kyc-bank-group">
          <label>Bank Statements (last 3 months) <span style="color:var(--red)">*</span></label>
          <input type="file" id="kyc-bank" class="form-input" accept=".pdf" multiple>
          <div style="font-size:11px;color:var(--text2);margin-top:4px">
            ℹ️ Logistics Operators only. Business Owners may skip this.
          </div>
        </div>
        <button class="btn btn-primary btn-full" onclick="submitKYCDocuments(this)">Submit for Review →</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
}

async function submitKYCDocuments(btn) {
  const cac     = document.getElementById('kyc-cac')?.files[0];
  const ownerId = document.getElementById('kyc-id')?.files[0];
  const addr    = document.getElementById('kyc-address')?.files[0];
  const bank    = document.getElementById('kyc-bank')?.files;

  if (!cac || !ownerId || !addr) {
    return showToast('Please upload all required documents', 'error');
  }

  const fd = new FormData();
  fd.append('cacCert', cac);
  fd.append('ownerId', ownerId);
  fd.append('addressPhoto', addr);
  if (bank && bank.length) {
    Array.from(bank).forEach(f => fd.append('bankStatements', f));
  }

  btn.disabled = true;
  btn.textContent = 'Uploading...';

  // [BACKEND: POST /api/merchant/kyc/tier2/submit]
  // Joi schema validates: cacCert (required), ownerId (required), addressPhoto (required),
  // bankStatements (required for logistics_operator, optional otherwise)
  // Controller reads: req.sanitizedData (files processed via multer into req.files)
  // Response: { status: 'pending', message: 'Documents submitted for review' }
  const res = await Merchant.submitKycTier2(fd);

  if (res.status === 'pending') {
    showToast('✅ Documents submitted! Approval in 24–48 hours.', 'success');
    document.querySelector('.modal-overlay')?.remove();
    refreshKYCBanner();
  } else {
    showToast(res.message || 'Upload failed. Try again.', 'error');
    btn.disabled = false;
    btn.textContent = 'Submit for Review →';
  }
}


// ─── Level Up Overlay ────────────────────────────────────────────
// Triggered by trust:levelup SSE event
function showLevelUpOverlay({ newLevel, levelName, unlockedFeatures }) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" style="max-width:440px;text-align:center">
      <div style="font-size:56px;margin-bottom:8px">🎉</div>
      <div style="font-family:'Switzer',sans-serif;font-size:24px;font-weight:800;margin-bottom:6px">${levelName} Unlocked!</div>
      <div style="color:var(--text2);font-size:14px;margin-bottom:24px">Congratulations — you've levelled up on OffScape!</div>
      <div style="background:var(--bg);border:1.5px solid var(--border);border-radius:12px;padding:16px;text-align:left;margin-bottom:20px">
        <div style="font-size:13px;font-weight:700;margin-bottom:10px">Newly Unlocked Features:</div>
        ${(unlockedFeatures || []).map(f => `
          <div style="display:flex;align-items:center;gap:8px;padding:5px 0;font-size:13px">
            <span style="color:var(--success);font-size:16px">✓</span> ${f}
          </div>`).join('')}
      </div>
      <button class="btn btn-primary btn-full" onclick="this.closest('.modal-overlay').remove();refreshDashboardStats()">
        Explore New Features →
      </button>
    </div>`;
  document.body.appendChild(overlay);
}


// ─── Bulk Order State ────────────────────────────────────────────
let _bulkState = {
  step: 1,           // 1=upload, 2=preview, 3=payment, 4=processing, 5=complete
  orders: [],        // raw order input
  preview: null,     // response from /bulk/preview
  batchId: null,     // from /bulk creation
  paymentRef: null,
  gateway: 'scriptbank'
};

function setBulkStep(step) {
  _bulkState.step = step;
  [1,2,3,4,5].forEach(s => {
    const el = document.getElementById(`bulk-step-${s}`);
    if (el) el.style.display = s === step ? 'block' : 'none';
  });
}

// [BACKEND: POST /api/merchant/orders/bulk/preview]
// Request body (JSON, Joi validated → req.sanitizedData):
// { orders: [{ pickup: { address, landmark }, delivery: { address, landmark },
//             package: { category, weight, value, fragile, speed },
//             assignment: { mode, budgetCap, directRiderId },
//             payment: { method }, insurance: bool }] }
// Response:
// { orders: [{ tempId, confirmedFee, pickupZone, deliveryZone, error? }],
//   totalCost, anyErrors: bool }
async function previewBulkOrders() {
  const btn = document.getElementById('bulk-preview-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Calculating fees...'; }

  const orders = _bulkState.orders;
  if (!orders.length) {
    showToast('Add at least one order first', 'error');
    if (btn) { btn.disabled = false; btn.textContent = 'Preview & Lock Fees →'; }
    return;
  }

  const res = await Merchant.previewBulk(orders);

  if (res.error) {
    showToast(res.message || 'Preview failed', 'error');
    if (btn) { btn.disabled = false; btn.textContent = 'Preview & Lock Fees →'; }
    return;
  }

  _bulkState.preview = res;

  // Render preview table
  const tbody = document.getElementById('bulk-preview-tbody');
  if (tbody) {
    tbody.innerHTML = res.orders.map((o, i) => `
      <tr style="${o.error ? 'background:rgba(239,68,68,.07)' : ''}">
        <td class="mono" style="font-size:11px">${i + 1}</td>
        <td style="font-size:12px">${o.pickupZone || '—'}</td>
        <td style="font-size:12px">${o.deliveryZone || '—'}</td>
        <td style="font-size:12px">${_bulkState.orders[i]?.assignment?.mode || 'auto'}</td>
        <td class="mono" style="color:${o.error ? 'var(--red)' : 'var(--success)'}">
          ${o.error ? '⚠ ' + o.error : '₦' + (o.confirmedFee || 0).toLocaleString()}
        </td>
      </tr>`).join('');
  }

  const totalEl = document.getElementById('bulk-preview-total');
  if (totalEl) totalEl.textContent = '₦' + (res.totalCost || 0).toLocaleString();

  const errNote = document.getElementById('bulk-preview-errors');
  if (errNote) errNote.style.display = res.anyErrors ? 'block' : 'none';

  setBulkStep(2);
}


// [BACKEND: POST /api/merchant/orders/bulk]
// Request body (Joi validated → req.sanitizedData):
// { orders: [...with confirmedFees from preview], processingSpeed: 'standard'|'fast' }
// Note: processingSpeed 'fast' is only available to Level 4 merchants.
// The trust gate middleware blocks this endpoint for Level 1 and 2.
// Response: { batchId, orderCount, status: 'queued', message }
async function createBulkBatch() {
  const speed = (window._merchantData?.trustLevel === '4_trusted') ? 'fast' : 'standard';

  const res = await Merchant.createBulk({ orders: _bulkState.preview.orders.map((p, i) => ({ ..._bulkState.orders[i], confirmedFee: p.confirmedFee, pickupZone: p.pickupZone, deliveryZone: p.deliveryZone })), processingSpeed: speed })),
    processingSpeed: speed
  });

  if (res.batchId) {
    _bulkState.batchId = res.batchId;
    const el = document.getElementById('bulk-batch-id');
    if (el) el.textContent = res.batchId;
    setBulkStep(3);
  } else {
    showToast(res.message || 'Could not create batch', 'error');
  }
}


// [BACKEND: POST /api/merchant/orders/bulk/:batchId/pay]
// Request body (Joi validated → req.sanitizedData):
// { gateway: 'scriptbank'|'paystack', totalCost: number }
// Note: This hooks into the EXISTING Paystack webhook handler (not a new route).
// Backend detects BATCH-* payment refs and routes to BulkOrderQueueManager.startProcessing()
// Response: { paymentRef, status: 'processing', message }
async function payBulkBatch() {
  const btn = document.getElementById('bulk-pay-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Processing payment...'; }

  const res = await Merchant.payBulk(_bulkState.batchId, { gateway: _bulkState.gateway, totalCost: _bulkState.preview.totalCost });

  if (res.paymentRef) {
    _bulkState.paymentRef = res.paymentRef;
    showToast('✅ Payment confirmed! Processing your orders...', 'success');
    setBulkStep(4);
    // SSE will now push batch:progress events — see connectMerchantSSE()
    // Fallback polling if SSE is disconnected:
    startBulkPolling();
  } else {
    showToast(res.message || 'Payment failed', 'error');
    if (btn) { btn.disabled = false; btn.textContent = 'Confirm Payment →'; }
  }
}


// Polling fallback — used if SSE connection drops during processing
// [BACKEND: GET /api/merchant/orders/bulk/:batchId]
// Response: { batch: { processed, successful, failed, progress, eta }, orders: [...] }
function startBulkPolling() {
  const poll = setInterval(async () => {
    if (!_bulkState.batchId) return clearInterval(poll);
    try {
      const res = await Merchant.getBulkStatus(_bulkState.batchId);
      if (!res.batch) return;
      // Update same elements as SSE batch:progress
      const b = res.batch;
      const bar = document.getElementById('bulk-progress-bar');
      if (bar) bar.style.width = b.progress + '%';
      document.getElementById('bulk-progress-pct')  && (document.getElementById('bulk-progress-pct').textContent  = Math.round(b.progress) + '%');
      document.getElementById('bulk-processed')     && (document.getElementById('bulk-processed').textContent     = b.processed);
      document.getElementById('bulk-successful')    && (document.getElementById('bulk-successful').textContent    = b.successful);
      document.getElementById('bulk-failed')        && (document.getElementById('bulk-failed').textContent        = b.failed);
      document.getElementById('bulk-eta')           && (document.getElementById('bulk-eta').textContent           = b.eta);
      if (b.processed === b.orderCount) {
        clearInterval(poll);
        showBulkComplete({ batchId: _bulkState.batchId, status: b.batchStatus, successful: b.successful, failed: b.failed, totalCost: res.batch.totalCost });
      }
    } catch(e) {}
  }, 4000); // poll every 4 seconds
}

function showBulkComplete({ status, successful, failed, totalCost }) {
  setBulkStep(5);
  const el = document.getElementById('bulk-complete-summary');
  if (!el) return;
  el.innerHTML = `
    <div style="display:flex;gap:24px;justify-content:center;flex-wrap:wrap;margin-bottom:20px">
      <div style="text-align:center">
        <div class="sv" style="color:var(--success)">${successful}</div>
        <div class="sl">Successful</div>
      </div>
      <div style="text-align:center">
        <div class="sv" style="color:var(--red)">${failed}</div>
        <div class="sl">Failed</div>
      </div>
      <div style="text-align:center">
        <div class="sv">₦${(totalCost || 0).toLocaleString()}</div>
        <div class="sl">Total Paid</div>
      </div>
    </div>
    ${failed > 0 ? `
      <div style="background:rgba(239,68,68,.08);border-radius:8px;padding:12px;font-size:13px;margin-bottom:16px">
        ⚠️ ${failed} order(s) failed. Review and retry them below.
      </div>
      <button class="btn btn-outline btn-full" onclick="retryFailedOrders()" style="margin-bottom:10px">
        Retry Failed Orders →
      </button>` : ''}
    <button class="btn btn-ghost btn-full" onclick="resetBulkOrders()">Post Another Batch</button>`;
}

// [BACKEND: PATCH /api/merchant/orders/bulk/:batchId]
// Request body: { action: 'retry_failed' }
// Response: { queued, message }
async function retryFailedOrders() {
  const res = await Merchant.updateBulk(_bulkState.batchId, 'retry_failed');
  if (res.queued) {
    showToast(`↩️ Retrying ${res.queued} failed orders...`, 'info');
    setBulkStep(4);
    startBulkPolling();
  } else {
    showToast(res.message || 'Could not retry', 'error');
  }
}

// [BACKEND: PATCH /api/merchant/orders/bulk/:batchId]
// Request body: { action: 'cancel' }
async function cancelBulkBatch() {
  if (!_bulkState.batchId) return resetBulkOrders();
  await Merchant.updateBulk(_bulkState.batchId, 'cancel');
  showToast('Batch cancelled. Orders created so far are kept.', 'info');
  resetBulkOrders();
}

function resetBulkOrders() {
  _bulkState = { step: 1, orders: [], preview: null, batchId: null, paymentRef: null, gateway: 'scriptbank' };
  setBulkStep(1);
}


// ─── Rider Management ────────────────────────────────────────────
// [BACKEND: GET /api/merchant/riders] (Level 2+)
// Response: { riders: [{ id, name, phone, status, rating, vehicleType, assignedOrders }] }
async function loadRiders() {
  const list = document.getElementById('riders-list');
  if (!list) return;
  list.innerHTML = '<div style="color:var(--text2);font-size:13px;padding:20px">Loading riders...</div>';

  const res = await Merchant.getRiders();
  if (!res.riders || !res.riders.length) {
    list.innerHTML = `
      <div style="padding:30px;text-align:center;color:var(--text2)">
        <div style="font-size:32px;margin-bottom:10px">🛵</div>
        <div style="font-size:14px">No riders yet. Share your referral link to onboard your first rider.</div>
      </div>`;
    return;
  }

  list.innerHTML = res.riders.map(r => `
    <div class="job-card" style="margin-bottom:10px;display:flex;align-items:center;gap:14px">
      <div style="width:40px;height:40px;border-radius:50%;background:linear-gradient(135deg,#3b82f6,#7b2fff);display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:800;color:#fff;flex-shrink:0">
        ${r.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
      </div>
      <div style="flex:1">
        <div style="font-size:13px;font-weight:700">${r.name}</div>
        <div style="font-size:11px;color:var(--text2)">${r.vehicleType} · ⭐ ${r.rating || 'New'} · ${r.phone}</div>
      </div>
      <span class="badge ${r.status === 'available' ? 'badge-green' : r.status === 'on_delivery' ? 'badge-amber' : 'badge-gray'}">
        ${r.status === 'available' ? 'Available' : r.status === 'on_delivery' ? 'On Delivery' : 'Offline'}
      </span>
      <button class="btn btn-ghost btn-sm" onclick="showToast('Rider details coming soon','info')">Details</button>
    </div>`).join('');
}

// [BACKEND: POST /api/merchant/riders/onboard-link] (Level 2+)
// Response: { link, expiresAt }
async function generateRiderLink() {
  const btn = document.getElementById('gen-link-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Generating...'; }

  const res = await Merchant.generateRiderLink();

  if (res.link) {
    const el = document.getElementById('rider-link-output');
    if (el) {
      el.style.display = 'block';
      el.querySelector('.rider-link-url').textContent = res.link;
      el.querySelector('.rider-link-exp').textContent = `Expires: ${new Date(res.expiresAt).toLocaleString('en-NG')}`;
    }
    showToast('✅ Referral link generated!', 'success');
  } else {
    showToast(res.message || 'Could not generate link', 'error');
  }

  if (btn) { btn.disabled = false; btn.textContent = '+ Generate New Link'; }
}


// ─── Panel Navigation ────────────────────────────────────────────
window.mPanel = function(name, el) {
  document.querySelectorAll('.dash-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.dash-nav-tab').forEach(t => t.classList.remove('active'));
  const panel = document.getElementById(`mp-${name}`);
  if (panel) panel.classList.add('active');
  if (el)    el.classList.add('active');

  if (name === 'overview')  { refreshDashboardStats(); initMOverviewMap(); }
  if (name === 'active')    { initMActiveMap(); }
  if (name === 'riders')    { loadRiders(); }
  if (name === 'analytics') { loadAnalytics(); }
};


// ==================== MAIN VIEW EXPORT ====================
const M_STORE   = [6.4545, 3.3847];
const M_CUST1   = [6.4355, 3.4713];
const M_CUST2   = [6.5244, 3.3792];
const M_RIDER1  = [6.4430, 3.4200];
const M_RIDER2  = [6.4980, 3.3700];
const LAGOS_C   = [6.4531, 3.3958];
const IBD_C     = [7.3775, 3.9470];
let mMaps = {};

export const MerchantDashView = {
  render(container) {
    const u = OS.currentUser || { name:'Balogun Traders Ltd.', initials:'BT', color:'#f59e0b', role:'merchant' };

    container.innerHTML = `
    <div class="dash-wrapper">
      <div class="dash-topbar">
        <div class="dtb-logo">Off<span>Scape</span></div>
        <div class="dash-nav-tabs">
          <button class="dash-nav-tab active" onclick="mPanel('overview',this)" data-panel="m-overview">🏠 Overview</button>
          <button class="dash-nav-tab" onclick="mPanel('post',this)" data-panel="m-post">📤 Post Shipment</button>
          <button class="dash-nav-tab" onclick="mPanel('active',this)" data-panel="m-active">📡 Active Deliveries</button>
          <button class="dash-nav-tab" onclick="mPanel('history',this)" data-panel="m-history">📋 History</button>
          <button class="dash-nav-tab" onclick="mPanel('wallet',this)" data-panel="m-wallet">💳 Wallet</button>
          <button class="dash-nav-tab" onclick="mPanel('analytics',this)" data-panel="m-analytics">📊 Analytics</button>
          <button class="dash-nav-tab" onclick="mPanel('riders',this)" data-panel="m-riders">🛵 My Riders</button>
          <button class="dash-nav-tab" onclick="mPanel('bulk',this)" data-panel="m-bulk">📦 Bulk Orders</button>
        </div>
        <div class="dtb-right">
          <span class="role-badge merchant">🏪 MERCHANT</span>
          <div class="dtb-avatar" style="background:${u.color}">${u.initials}</div>
          <button class="btn btn-ghost btn-sm" onclick="OS.logout()">← Exit</button>
        </div>
      </div>

      <!-- KYC BANNER -->
      <!-- [BACKEND] Powered by GET /api/merchant/kyc/status + SSE kyc:approved / kyc:rejected -->
      <div id="kyc-banner" style="display:none;padding:0 24px 0"></div>

      <div class="dash-content">

        <!-- ═══ OVERVIEW ═══ -->
        <!-- [BACKEND] Stats powered by GET /api/merchant/dashboard -->
        <div id="mp-overview" class="dash-panel active">
          <div style="font-family:'Switzer',sans-serif;font-size:20px;font-weight:800;margin-bottom:4px">Merchant Dashboard 🏪</div>
          <div style="font-size:13px;color:var(--text2);margin-bottom:20px">${u.name} · Lagos Island · Today: ${new Date().toLocaleDateString('en-NG',{weekday:'long'})}</div>

          <!-- TRUST LEVEL CARD -->
          <!-- [BACKEND] Powered by merchant.trustLevel + trustScore + progressPercent from /api/merchant/dashboard -->
          <!-- [SSE] trust:levelup refreshes this card and shows the level-up overlay -->
          <div id="trust-level-card" style="background:var(--bg);border:1.5px solid var(--border);border-radius:12px;padding:16px;margin-bottom:20px">
            <div style="color:var(--text2);font-size:13px">Loading trust level...</div>
          </div>

          <div class="stats-grid">
            <div class="stat-card"><div class="sv stat-sv-active">7</div><div class="sl">Active Shipments</div><div class="ss">4 in transit</div></div>
            <div class="stat-card"><div class="sv stat-sv-revenue" style="color:var(--success)">₦84,200</div><div class="sl">Revenue This Month</div><div class="ss">+12% vs last month</div></div>
            <div class="stat-card"><div class="sv stat-sv-done">143</div><div class="sl">Deliveries Done</div><div class="ss">This month</div></div>
            <div class="stat-card"><div class="sv stat-sv-fees" style="color:var(--warning)">₦4,210</div><div class="sl">Platform Fees Paid</div><div class="ss">5% of transactions</div></div>
          </div>
          <div class="g2">
            <div>
              <div class="card-head">Active Deliveries</div>
              ${[
                {id:'ORD-LAG-2844',title:'Fashion Items × 3',from:'Balogun Market, Lagos Island',to:'Lekki Phase 1',rider:'Tunde B.',eta:'8 mins',amount:'₦2,100',status:'badge-amber',statusTxt:'In Transit'},
                {id:'ORD-LAG-2839',title:'Electronics Package',from:'Computer Village, Ikeja',to:'Surulere, Lagos',rider:'Chukwu O.',eta:'4 mins to pickup',amount:'₦3,400',status:'badge-blue',statusTxt:'Pickup Pending'},
              ].map(j=>`
              <div class="job-card" style="margin-bottom:10px">
                <div class="job-header">
                  <div>
                    <div style="font-size:14px;font-weight:700">${j.title}</div>
                    <div class="mono" style="font-size:11px;color:var(--text2)">${j.id}</div>
                  </div>
                  <span class="badge ${j.status}"><span class="pulse-dot" style="margin-right:3px"></span>${j.statusTxt}</span>
                </div>
                <div class="job-route">
                  <div class="route-point"><div class="route-dot"></div>${j.from}</div>
                  <div class="route-point" style="margin-left:0"><div class="route-vline"></div></div>
                  <div class="route-point"><div class="route-dot end"></div>${j.to}</div>
                </div>
                <div class="job-meta">
                  <span class="job-meta-item">🛵 ${j.rider}</span>
                  <span class="job-meta-item">📍 ${j.eta}</span>
                  <span class="job-meta-item" style="color:var(--success);font-weight:700">${j.amount}</span>
                </div>
              </div>`).join('')}
              <button class="btn btn-outline btn-full" onclick="mPanel('active',document.querySelector('[data-panel=m-active]'))">View All Active →</button>
            </div>
            <div>
              <div class="card-head">Live Rider Map <span class="badge badge-green"><span class="pulse-dot"></span> GPS</span></div>
              <div id="mOverviewMap" class="dash-map" style="height:280px"></div>
            </div>
          </div>
        </div>

        <!-- ═══ POST SHIPMENT ═══ -->
        <!-- [BACKEND] POST /api/merchant/orders — Joi validates req.sanitizedData -->
        <!-- [BACKEND] POST /api/merchant/orders/:id/bid-open — Level 3+ only (trust gate) -->
        <!-- [BACKEND] Trust gate: pricing mode options are gated by trustLevel -->
        <!--           Level 1 = auto-match only, Level 2 = + direct, Level 3+ = + open bidding -->
        <div id="mp-post" class="dash-panel">
          <div style="font-family:'Switzer',sans-serif;font-size:20px;font-weight:800;margin-bottom:4px">Post New Shipment</div>
          <div style="font-size:13px;color:var(--text2);margin-bottom:20px">List goods for delivery. Nearby verified riders will be matched automatically.</div>
          <div class="g2">
            <div>
              <div class="dash-card">
                <div style="font-size:15px;font-weight:700;margin-bottom:14px">📦 Shipment Details</div>
                <div class="form-group"><label>Goods Description</label>
                  <input class="form-input" id="post-desc" placeholder="e.g. 3 pairs of shoes, sizes 40-44"></div>
                <div class="g2" style="gap:10px">
                  <div class="form-group"><label>Category</label>
                    <select class="input-sel" id="post-category">
                      <option>Fashion & Clothes</option><option>Electronics</option>
                      <option>Food & Groceries</option><option>Documents</option>
                      <option>Building Materials</option><option>Furniture</option>
                    </select></div>
                  <div class="form-group"><label>Weight (kg)</label>
                    <input class="form-input" id="post-weight" type="number" placeholder="3" value="3"></div>
                  <div class="form-group"><label>Quantity / Pieces</label>
                    <input class="form-input" id="post-qty" type="number" placeholder="5" value="3"></div>
                  <div class="form-group"><label>Goods Value (₦)</label>
                    <input class="form-input" id="post-value" type="number" placeholder="25000"></div>
                </div>
                <div class="form-group"><label>Fragile / Handling</label>
                  <select class="input-sel" id="post-handling"><option>Standard</option><option>Handle with Care</option><option>Fragile — Extra Careful</option><option>Temperature Sensitive</option></select></div>
              </div>
              <div class="dash-card">
                <div style="font-size:15px;font-weight:700;margin-bottom:14px">📍 Pickup & Delivery</div>
                <div class="form-group"><label>Pickup Address (Your Location)</label>
                  <input class="form-input" id="post-pickup" value="14 Balogun Street, Lagos Island"></div>
                <div class="form-group"><label>Delivery Address</label>
                  <input class="form-input" id="post-delivery" placeholder="Customer's full address"></div>
                <div class="g2" style="gap:10px">
                  <div class="form-group"><label>Customer Name</label>
                    <input class="form-input" id="post-cust-name" placeholder="Full name"></div>
                  <div class="form-group"><label>Customer Phone</label>
                    <input class="form-input" id="post-cust-phone" placeholder="+234 ..."></div>
                </div>
                <div class="form-group"><label>Delivery Deadline</label>
                  <select class="input-sel" id="post-deadline"><option>ASAP (Express)</option><option>Same Day</option><option>Next Day</option><option>Specific Date</option></select></div>
              </div>
            </div>
            <div>
              <div class="dash-card">
                <div style="font-size:15px;font-weight:700;margin-bottom:14px">💰 Pricing & Rider</div>
                <!-- [BACKEND NOTE] Pricing mode options are gated by trust level:
                     Auto-match: all levels
                     Direct assignment: Level 2+ (trustGate enforces on backend)
                     Open bidding: Level 3+ (trustGate enforces on backend) -->
                <div class="form-group"><label>Pricing Mode</label>
                  <select class="input-sel" id="post-pricing-mode">
                    <option value="auto_match">Auto-match (OffScape sets price)</option>
                    <option value="direct">Set Budget — Riders bid below it</option>
                    <option value="open_bid">Open Bidding — Lowest bid wins</option>
                  </select></div>
                <div class="form-group"><label>Your Budget / Max Price (₦)</label>
                  <input class="form-input" id="post-budget" type="number" placeholder="2500"></div>
                <div class="price-breakdown">
                  <div class="pb-row"><span class="lbl">Estimated delivery</span><span class="val">₦2,100</span></div>
                  <div class="pb-row"><span class="lbl">Platform fee (5%)</span><span class="val" style="color:var(--warning)">₦105</span></div>
                  <div class="pb-row total"><span class="lbl">You pay</span><span class="val">₦2,205</span></div>
                </div>
                <div class="pb-fee-note" style="margin-bottom:16px">ℹ️ Rider receives ₦2,100 directly. OffScape earns ₦105 (5%).</div>
              </div>
              <div class="dash-card">
                <div style="font-size:15px;font-weight:700;margin-bottom:14px">👥 Nearby Riders</div>
                ${[
                  {init:'KA',name:'Kehinde Adeyemi',meta:'⭐ 4.9 · 0.8km away · Bike',grad:'135deg, #f59e0b, #ff6b00'},
                  {init:'TO',name:'Taiwo Ogundimu',meta:'⭐ 4.7 · 1.2km away · Bike',grad:'135deg, #3b82f6, #7b2fff'},
                  {init:'CB',name:'Chukwuemeka B.',meta:'⭐ 4.8 · 2.1km away · Van',grad:'135deg, #ef4444, #ff8c00'},
                ].map((r,i)=>`
                <div style="display:flex;align-items:center;gap:10px;padding:10px;background:var(--bg);border-radius:8px;margin-bottom:8px">
                  <div style="width:36px;height:36px;border-radius:50%;background:linear-gradient(${r.grad});display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800;color:#fff;flex-shrink:0">${r.init}</div>
                  <div style="flex:1">
                    <div style="font-size:13px;font-weight:700">${r.name}</div>
                    <div style="font-size:11px;color:var(--text2)">${r.meta}</div>
                  </div>
                  <button class="btn ${i===0?'btn-primary':'btn-ghost'} btn-sm" onclick="showToast('${r.name} assigned to this shipment!','success')">Assign</button>
                </div>`).join('')}
              </div>
              <!-- [BACKEND] POST /api/merchant/orders
                   Joi schema fields (all validated via req.sanitizedData):
                   goods: { description, category, weight, quantity, value, handling }
                   pickup: { address }
                   delivery: { address, customerName, customerPhone }
                   deadline: 'asap'|'same_day'|'next_day'
                   pricing: { mode: 'auto_match'|'direct'|'open_bid', budgetCap }
                   payment: { method: 'wallet'|'paystack'|'cod' }
                   Response: { orderId, orderRef, status, estimatedFee, riderId? } -->
              <button class="btn btn-primary btn-full" onclick="postSingleShipment()">Post Shipment & Match Rider →</button>
            </div>
          </div>
        </div>

        <!-- ═══ ACTIVE DELIVERIES ═══ -->
        <!-- [BACKEND] Real-time positions powered by SSE (rider GPS updates via sseManager.js) -->
        <div id="mp-active" class="dash-panel">
          <div style="font-family:'Switzer',sans-serif;font-size:20px;font-weight:800;margin-bottom:4px">Active Deliveries</div>
          <div style="font-size:13px;color:var(--text2);margin-bottom:20px">Track all your in-progress shipments in real time</div>
          <div class="g2">
            <div>
              ${[
                {id:'ORD-LAG-2844',title:'Fashion Items × 3',from:'Balogun Market',to:'Lekki Phase 1',rider:'Tunde Bakare',eta:'8 mins to delivery',amount:'₦2,100',time:'2:05 PM',status:'badge-amber',st:'In Transit'},
                {id:'ORD-LAG-2839',title:'Electronics Package',from:'Computer Village, Ikeja',to:'Surulere',rider:'Chukwu O.',eta:'4 mins to pickup',amount:'₦3,400',time:'1:45 PM',status:'badge-blue',st:'Pickup Pending'},
                {id:'ORD-IBD-0415',title:'Groceries Box',from:'Bodija Market, Ibadan',to:'UI Road, Ibadan',rider:'Adekunle S.',eta:'15 mins to delivery',amount:'₦900',time:'1:20 PM',status:'badge-amber',st:'In Transit'},
              ].map(j=>`
              <div class="job-card" style="margin-bottom:12px;${j.st==='In Transit'?'border-color:rgba(245,158,11,.3)':''}">
                <div class="job-header">
                  <div>
                    <div style="font-size:14px;font-weight:700">${j.title}</div>
                    <div class="mono" style="font-size:11px;color:var(--text2)">${j.id} · ${j.time}</div>
                  </div>
                  <span class="badge ${j.status}"><span class="pulse-dot" style="margin-right:3px"></span>${j.st}</span>
                </div>
                <div class="job-route">
                  <div class="route-point"><div class="route-dot"></div>${j.from}</div>
                  <div class="route-point" style="margin-left:0"><div class="route-vline"></div></div>
                  <div class="route-point"><div class="route-dot end"></div>${j.to}</div>
                </div>
                <div class="job-meta" style="margin-bottom:10px">
                  <span class="job-meta-item">🛵 ${j.rider}</span>
                  <span class="job-meta-item">📍 ${j.eta}</span>
                  <span class="job-meta-item" style="color:var(--success);font-weight:700">${j.amount}</span>
                </div>
                <div style="display:flex;gap:8px">
                  <div class="icon-btn" title="Call rider">📞</div>
                  <div class="icon-btn" title="View on map">🗺️</div>
                  <button class="btn btn-ghost btn-sm" style="margin-left:auto">Details →</button>
                </div>
              </div>`).join('')}
            </div>
            <div>
              <div class="card-head">All Riders Live <span class="badge badge-green"><span class="pulse-dot"></span> 3 Active</span></div>
              <div id="mActiveMap" class="dash-map" style="height:420px"></div>
            </div>
          </div>
        </div>

        <!-- ═══ HISTORY ═══ -->
        <!-- [BACKEND] GET /api/merchant/orders?status=&dateRange=&search= -->
        <div id="mp-history" class="dash-panel">
          <div style="font-family:'Switzer',sans-serif;font-size:20px;font-weight:800;margin-bottom:4px">Delivery History</div>
          <div style="font-size:13px;color:var(--text2);margin-bottom:20px">All your past shipments and their outcomes</div>
          <div class="dash-card">
            <div style="display:flex;gap:10px;margin-bottom:16px;flex-wrap:wrap">
              <input class="form-input" placeholder="Search orders..." style="max-width:260px">
              <select class="input-sel" style="width:auto">
                <option>All Status</option><option>Delivered</option><option>In Transit</option><option>Cancelled</option>
              </select>
              <select class="input-sel" style="width:auto">
                <option>This Month</option><option>Last Month</option><option>Last 3 Months</option>
              </select>
            </div>
            <div class="table-wrap">
              <table class="dash-table">
                <thead><tr><th>Order</th><th>Route</th><th>Goods</th><th>Amount</th><th>Platform Fee</th><th>Rider</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>
                  ${[
                    ['ORD-LAG-2844','Balogun → Lekki','Fashion ×3','₦2,100','₦105','Tunde B.','badge-amber','In Transit','Today'],
                    ['ORD-LAG-2841','Computer Village → Magodo','Electronics','₦3,200','₦160','Kehinde A.','badge-green','Delivered','Today'],
                    ['ORD-LAG-2835','Ikeja → Ajah','Clothes ×5','₦2,800','₦140','Taiwo O.','badge-green','Delivered','Yesterday'],
                    ['ORD-IBD-0412','Dugbe → Bodija','Groceries','₦900','₦45','Adekunle S.','badge-green','Delivered','2 days ago'],
                    ['ORD-LAG-2820','Surulere → VI','Documents','₦750','₦38','Emeka C.','badge-red','Cancelled','3 days ago'],
                  ].map(r=>`<tr>
                    <td><span class="mono" style="color:var(--red);font-size:11px">${r[0]}</span></td>
                    <td style="font-size:12px">${r[1]}</td>
                    <td style="font-size:12px">${r[2]}</td>
                    <td class="mono">${r[3]}</td>
                    <td class="mono" style="color:var(--warning)">${r[4]}</td>
                    <td style="font-size:12px">${r[5]}</td>
                    <td><span class="badge ${r[6]}">${r[7]}</span></td>
                    <td style="color:var(--text3);font-size:11px">${r[8]}</td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- ═══ WALLET ═══ -->
        <!-- [BACKEND] GET /api/merchant/wallet — balance + recent transactions -->
        <!-- [BACKEND] POST /api/merchant/wallet/withdraw — initiate bank transfer -->
        <div id="mp-wallet" class="dash-panel">
          <div style="font-family:'Switzer',sans-serif;font-size:20px;font-weight:800;margin-bottom:4px">Business Wallet</div>
          <div style="font-size:13px;color:var(--text2);margin-bottom:20px">Manage your merchant funds and fee summary</div>
          <div class="g2">
            <div>
              <div class="wallet-card">
                <div class="wallet-lbl">Available Balance</div>
                <div class="wallet-bal">₦28,400.00</div>
                <div class="wallet-id">OffScape Merchant Escrow · OS-BIZ-7742</div>
                <div class="wallet-actions">
                  <div class="w-btn" onclick="showToast('Withdrawal to bank initiated!','success')">🏦 Withdraw</div>
                  <div class="w-btn" onclick="showToast('Bank funding opens here','info')">➕ Add Funds</div>
                  <div class="w-btn" onclick="showToast('Generating statement PDF...','info')">📊 Statement</div>
                </div>
              </div>
              <div class="dash-card">
                <div class="card-head">Monthly Fee Summary</div>
                <div style="display:flex;flex-direction:column;gap:8px;font-size:13px">
                  <div style="display:flex;justify-content:space-between"><span style="color:var(--text2)">Total Transactions</span><span class="mono">₦84,200</span></div>
                  <div style="display:flex;justify-content:space-between"><span style="color:var(--text2)">Platform Fees Paid (5%)</span><span class="mono" style="color:var(--warning)">₦4,210</span></div>
                  <div style="display:flex;justify-content:space-between"><span style="color:var(--text2)">Cancelled Orders Refunded</span><span class="mono" style="color:var(--success)">+₦750</span></div>
                  <div style="display:flex;justify-content:space-between;border-top:1.5px solid var(--border);padding-top:8px;margin-top:4px">
                    <span style="font-weight:700">Net Revenue</span>
                    <span class="mono" style="color:var(--success);font-weight:700">₦80,740</span>
                  </div>
                </div>
              </div>
              <div class="dash-card">
                <div class="card-head">Withdraw to Bank</div>
                <div style="display:flex;flex-direction:column;gap:10px">
                  <div class="form-group" style="margin-bottom:0"><label>Bank</label>
                    <select class="input-sel"><option>First Bank</option><option>GTBank</option><option>Zenith Bank</option><option>UBA</option><option>Access Bank</option></select></div>
                  <div class="form-group" style="margin-bottom:0"><label>Account Number</label>
                    <input class="form-input" placeholder="3012345678"></div>
                  <div class="form-group" style="margin-bottom:0"><label>Amount (₦)</label>
                    <input class="form-input" type="number" placeholder="10000"></div>
                  <button class="btn btn-primary btn-full" onclick="showToast('💸 Withdrawal initiated! Arrives in ~60 seconds.','success')">Withdraw Now</button>
                </div>
              </div>
            </div>
            <div class="dash-card">
              <div class="card-head">Recent Transactions</div>
              <!-- [BACKEND] GET /api/merchant/wallet/transactions
                   Response: { transactions: [{ ref, type, amount, description, date, balance }] } -->
              <div class="table-wrap">
                <table class="dash-table">
                  <thead><tr><th>Ref</th><th>Description</th><th>Amount</th><th>Balance After</th><th>Date</th></tr></thead>
                  <tbody>
                    ${[
                      ['PAY-8821','Order ORD-LAG-2841 payment','-₦3,360','₦28,400','Today 2:01 PM'],
                      ['PAY-8820','Order ORD-LAG-2839 payment','-₦2,205','₦31,760','Today 1:40 PM'],
                      ['REF-0041','Refund: ORD-LAG-2820 cancelled','+₦750','₦33,965','Yesterday'],
                      ['PAY-8815','Order ORD-LAG-2835 payment','-₦2,940','₦33,215','Yesterday'],
                      ['TOP-0029','Wallet top-up via Paystack','+₦50,000','₦36,155','2 days ago'],
                    ].map(r=>`<tr>
                      <td><span class="mono" style="font-size:11px;color:var(--primary)">${r[0]}</span></td>
                      <td style="font-size:12px">${r[1]}</td>
                      <td class="mono" style="${r[2].startsWith('+') ? 'color:var(--success)' : 'color:var(--red)'}">${r[2]}</td>
                      <td class="mono">${r[3]}</td>
                      <td style="color:var(--text3);font-size:11px">${r[4]}</td>
                    </tr>`).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        <!-- ═══ ANALYTICS ═══ -->
        <!-- [BACKEND] GET /api/merchant/analytics?period=month -->
        <!-- Response: { deliveries: { total, successful, cancelled, onTime },
        <!--             revenue: { gross, fees, net, byWeek: [] },
        <!--             topRoutes: [], topRiders: [], avgDeliveryTime } -->
        <div id="mp-analytics" class="dash-panel">
          <div style="font-family:'Switzer',sans-serif;font-size:20px;font-weight:800;margin-bottom:4px">Analytics</div>
          <div style="font-size:13px;color:var(--text2);margin-bottom:20px">Business performance overview</div>
          <div class="stats-grid" style="margin-bottom:20px">
            <div class="stat-card"><div class="sv" style="color:var(--success)">94%</div><div class="sl">On-Time Rate</div><div class="ss">Target: 90%</div></div>
            <div class="stat-card"><div class="sv">₦2,100</div><div class="sl">Avg Order Value</div><div class="ss">This month</div></div>
            <div class="stat-card"><div class="sv" style="color:var(--primary)">38 min</div><div class="sl">Avg Delivery Time</div><div class="ss">-4 min vs last month</div></div>
            <div class="stat-card"><div class="sv" style="color:var(--warning)">3.2%</div><div class="sl">Cancellation Rate</div><div class="ss">Industry avg: 6%</div></div>
          </div>
          <div class="g2">
            <div class="dash-card">
              <div class="card-head">Revenue This Month — Weekly Breakdown</div>
              <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
                ${[['Week 1','₦18,400',46],['Week 2','₦22,100',55],['Week 3','₦19,600',49],['Week 4','₦24,100',60]].map(([w,v,p])=>`
                <div>
                  <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                    <span style="color:var(--text2)">${w}</span><span class="mono" style="color:var(--success)">${v}</span>
                  </div>
                  <div style="height:8px;background:var(--border);border-radius:99px;overflow:hidden">
                    <div style="height:100%;width:${p}%;background:var(--primary);border-radius:99px"></div>
                  </div>
                </div>`).join('')}
              </div>
            </div>
            <div class="dash-card">
              <div class="card-head">Top Routes This Month</div>
              <div class="table-wrap">
                <table class="dash-table">
                  <thead><tr><th>Route</th><th>Orders</th><th>Avg Fee</th></tr></thead>
                  <tbody>
                    ${[['Balogun → Lekki','38','₦2,100'],['Computer Village → Magodo','22','₦3,200'],['Bodija → UI Road','18','₦900'],['Ikeja → Ajah','14','₦2,800'],['Surulere → VI','11','₦750']].map(r=>`
                    <tr>
                      <td style="font-size:12px">${r[0]}</td>
                      <td class="mono">${r[1]}</td>
                      <td class="mono" style="color:var(--success)">${r[2]}</td>
                    </tr>`).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <div class="dash-card" style="margin-top:20px">
            <div class="card-head">Top Performing Riders</div>
            <div class="table-wrap">
              <table class="dash-table">
                <thead><tr><th>Rider</th><th>Deliveries</th><th>On-Time %</th><th>Avg Rating</th><th>Earnings</th></tr></thead>
                <tbody>
                  ${[['Tunde Bakare','42','97%','4.9','₦52,000'],['Kehinde Adeyemi','38','95%','4.9','₦46,800'],['Taiwo Ogundimu','31','91%','4.7','₦38,500'],['Chukwu Okafor','28','89%','4.8','₦35,200']].map(r=>`
                  <tr>
                    <td style="font-size:12px;font-weight:600">${r[0]}</td>
                    <td class="mono">${r[1]}</td>
                    <td style="color:var(--success)">${r[2]}</td>
                    <td>⭐ ${r[3]}</td>
                    <td class="mono">${r[4]}</td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- ═══ MY RIDERS ═══ -->
        <!-- [BACKEND] Trust gate: Level 2+ required -->
        <!-- [BACKEND] GET /api/merchant/riders → loads rider list -->
        <!-- [BACKEND] POST /api/merchant/riders/onboard-link → generates referral link -->
        <div id="mp-riders" class="dash-panel">
          <div style="font-family:'Switzer',sans-serif;font-size:20px;font-weight:800;margin-bottom:4px">My Riders</div>
          <div style="font-size:13px;color:var(--text2);margin-bottom:20px">Manage and monitor your linked delivery riders</div>
          <div class="g2">
            <div>
              <div class="dash-card">
                <div class="card-head">Onboard a New Rider</div>
                <div style="font-size:13px;color:var(--text2);margin-bottom:14px">
                  Share a unique referral link with your rider. They use it to complete their KYC and get linked to your account.
                </div>
                <button id="gen-link-btn" class="btn btn-primary" onclick="generateRiderLink()">+ Generate Referral Link</button>
                <div id="rider-link-output" style="display:none;margin-top:14px;background:var(--bg);border:1.5px solid var(--border);border-radius:10px;padding:14px">
                  <div style="font-size:11px;color:var(--text2);margin-bottom:4px">Share this link with your rider:</div>
                  <div class="rider-link-url mono" style="font-size:12px;word-break:break-all;color:var(--primary);margin-bottom:6px"></div>
                  <div class="rider-link-exp" style="font-size:11px;color:var(--text3)"></div>
                  <button class="btn btn-ghost btn-sm" style="margin-top:8px" onclick="navigator.clipboard.writeText(document.querySelector('.rider-link-url').textContent);showToast('Link copied!','success')">Copy Link</button>
                </div>
              </div>
              <div class="dash-card">
                <div class="card-head">Rider Limits by Level</div>
                <div style="font-size:13px;color:var(--text2);margin-bottom:10px">Your current tier determines how many riders you can manage.</div>
                ${[['Level 2: Verified','Up to 5 riders'],['Level 3: Established','Up to 50 riders'],['Level 4: Trusted','Unlimited riders']].map(([l,v])=>`
                <div style="display:flex;justify-content:space-between;font-size:13px;padding:6px 0;border-bottom:1px solid var(--border)">
                  <span style="color:var(--text2)">${l}</span><span class="mono">${v}</span>
                </div>`).join('')}
              </div>
            </div>
            <div>
              <div class="card-head">Active Riders</div>
              <div id="riders-list">
                <div style="color:var(--text2);font-size:13px;padding:20px">Loading riders...</div>
              </div>
            </div>
          </div>
        </div>

        <!-- ═══ BULK ORDERS ═══ -->
        <!-- [BACKEND] Trust gate: Level 3+ required (trustGate middleware blocks /api/merchant/orders/bulk) -->
        <!-- 5-step flow: Upload → Preview (fees locked) → Payment → Processing (SSE) → Complete -->
        <div id="mp-bulk" class="dash-panel">
          <div style="font-family:'Switzer',sans-serif;font-size:20px;font-weight:800;margin-bottom:4px">Bulk Orders</div>
          <div style="font-size:13px;color:var(--text2);margin-bottom:20px">Process up to 20 orders (Level 3) or 50 orders (Level 4) in a single batch</div>

          <!-- Step indicators -->
          <div style="display:flex;gap:0;margin-bottom:24px;border:1.5px solid var(--border);border-radius:10px;overflow:hidden">
            ${['Upload','Preview Fees','Payment','Processing','Complete'].map((s,i)=>`
            <div style="flex:1;padding:10px 6px;text-align:center;font-size:12px;font-weight:600;background:var(--bg);border-right:${i<4?'1px solid var(--border)':'none'};color:var(--text2)">
              <span style="display:block;font-size:18px;margin-bottom:2px">${['📤','🔍','💳','⚙️','✅'][i]}</span>${s}
            </div>`).join('')}
          </div>

          <!-- STEP 1: Upload -->
          <div id="bulk-step-1">
            <div class="g2">
              <div class="dash-card">
                <div style="font-size:15px;font-weight:700;margin-bottom:14px">📤 Add Orders</div>
                <div style="font-size:13px;color:var(--text2);margin-bottom:16px">
                  Add orders one by one or paste from a CSV. Each order is geocoded and priced before you pay.
                </div>
                <div style="background:var(--bg);border:2px dashed var(--border);border-radius:10px;padding:28px;text-align:center;margin-bottom:16px">
                  <div style="font-size:28px;margin-bottom:6px">📎</div>
                  <div style="font-size:14px;font-weight:600;margin-bottom:4px">Drop CSV here or click to upload</div>
                  <div style="font-size:12px;color:var(--text2);margin-bottom:10px">Columns: pickup_address, delivery_address, category, weight, assignment_mode</div>
                  <input type="file" accept=".csv" style="display:none" id="bulk-csv-input">
                  <button class="btn btn-outline btn-sm" onclick="document.getElementById('bulk-csv-input').click()">Browse File</button>
                </div>
                <div style="text-align:center;font-size:12px;color:var(--text2);margin-bottom:16px">— or add manually —</div>
                <div class="g2" style="gap:8px">
                  <div class="form-group" style="margin-bottom:0"><label style="font-size:11px">Pickup Address</label>
                    <input class="form-input" id="bulk-pickup" placeholder="e.g. 14 Balogun Street, Lagos Island"></div>
                  <div class="form-group" style="margin-bottom:0"><label style="font-size:11px">Delivery Address</label>
                    <input class="form-input" id="bulk-delivery" placeholder="e.g. 22 Admiralty Way, Lekki"></div>
                </div>
                <div class="g2" style="gap:8px;margin-top:8px">
                  <div class="form-group" style="margin-bottom:0"><label style="font-size:11px">Category</label>
                    <select class="input-sel" id="bulk-cat"><option>Fashion</option><option>Electronics</option><option>Documents</option><option>Groceries</option></select></div>
                  <div class="form-group" style="margin-bottom:0"><label style="font-size:11px">Assignment</label>
                    <select class="input-sel" id="bulk-mode"><option value="auto_match">Auto-match</option><option value="open_bid">Open Bidding</option></select></div>
                </div>
                <button class="btn btn-outline btn-full" style="margin-top:12px" onclick="addBulkOrderRow()">+ Add This Order</button>
              </div>
              <div class="dash-card">
                <div style="font-size:15px;font-weight:700;margin-bottom:14px">Order Queue <span id="bulk-order-count" style="color:var(--primary);font-size:13px">(0 orders)</span></div>
                <div id="bulk-order-list" style="min-height:120px;color:var(--text2);font-size:13px">
                  No orders added yet.
                </div>
                <div style="border-top:1.5px solid var(--border);margin-top:14px;padding-top:14px;display:flex;align-items:center;justify-content:space-between">
                  <span style="font-size:13px;color:var(--text2)">Orders ready to preview</span>
                  <!-- [BACKEND] Calls /api/merchant/orders/bulk/preview — geocodes all addresses + locks fees -->
                  <button id="bulk-preview-btn" class="btn btn-primary" onclick="previewBulkOrders()">Preview & Lock Fees →</button>
                </div>
              </div>
            </div>
          </div>

          <!-- STEP 2: Preview (fees locked from backend) -->
          <!-- [BACKEND] Response from /api/merchant/orders/bulk/preview populates this table -->
          <!-- confirmedFee per order is set by backend and stored — not recalculated again -->
          <div id="bulk-step-2" style="display:none">
            <div class="dash-card">
              <div style="font-size:15px;font-weight:700;margin-bottom:14px">🔍 Confirmed Fees Preview</div>
              <div style="font-size:13px;color:var(--text2);margin-bottom:16px">
                Fees are <strong>locked</strong> at these amounts. You pay exactly this total — no surprises during processing.
              </div>
              <div id="bulk-preview-errors" style="display:none;background:rgba(239,68,68,.08);border-radius:8px;padding:10px;font-size:12px;color:#ef4444;margin-bottom:14px">
                ⚠️ Some orders have address errors (shown in red). Fix them and re-preview before proceeding.
              </div>
              <div class="table-wrap">
                <table class="dash-table">
                  <thead><tr><th>#</th><th>Pickup Zone</th><th>Delivery Zone</th><th>Assignment</th><th>Confirmed Fee</th></tr></thead>
                  <tbody id="bulk-preview-tbody"></tbody>
                </table>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;padding-top:14px;border-top:1.5px solid var(--border)">
                <div>
                  <div style="font-size:12px;color:var(--text2)">Total to Pay</div>
                  <div class="mono" id="bulk-preview-total" style="font-size:22px;font-weight:800;color:var(--success)">₦—</div>
                </div>
                <div style="display:flex;gap:10px">
                  <button class="btn btn-ghost" onclick="setBulkStep(1)">← Back</button>
                  <button class="btn btn-primary" onclick="createBulkBatch()">Confirm & Select Payment →</button>
                </div>
              </div>
            </div>
          </div>

          <!-- STEP 3: Payment -->
          <!-- [BACKEND] POST /api/merchant/orders/bulk/:batchId/pay -->
          <!-- Hooks into existing Paystack webhook — backend detects BATCH-* refs -->
          <div id="bulk-step-3" style="display:none">
            <div class="dash-card" style="max-width:480px;margin:0 auto">
              <div style="font-size:15px;font-weight:700;margin-bottom:4px">💳 Select Payment Method</div>
              <div style="font-size:12px;color:var(--text2);margin-bottom:20px">Batch ID: <span id="bulk-batch-id" class="mono" style="color:var(--primary)">—</span></div>
              ${[
                {id:'scriptbank',label:'Scriptbank',sub:'No transaction fees',fee:'₦0',icon:'🏦'},
                {id:'paystack',label:'Paystack',sub:'Standard processing fee applies',fee:'+1.5%',icon:'💳'},
              ].map((g,i)=>`
              <div style="border:2px solid ${i===0?'var(--primary)':'var(--border)'};border-radius:10px;padding:14px;margin-bottom:12px;cursor:pointer" onclick="selectGateway('${g.id}',this)">
                <div style="display:flex;align-items:center;gap:10px">
                  <span style="font-size:24px">${g.icon}</span>
                  <div style="flex:1">
                    <div style="font-size:14px;font-weight:700">${g.label}</div>
                    <div style="font-size:12px;color:var(--text2)">${g.sub}</div>
                  </div>
                  <span class="mono" style="color:var(--success);font-weight:700">${g.fee}</span>
                </div>
              </div>`).join('')}
              <div style="background:var(--bg);border-radius:8px;padding:12px;margin-bottom:16px;font-size:13px">
                <div style="display:flex;justify-content:space-between"><span style="color:var(--text2)">Batch Total</span><span id="pay-total" class="mono">₦—</span></div>
                <div style="display:flex;justify-content:space-between;font-weight:700;margin-top:6px;padding-top:6px;border-top:1px solid var(--border)"><span>You Pay</span><span id="pay-final" class="mono" style="color:var(--success)">₦—</span></div>
              </div>
              <button id="bulk-pay-btn" class="btn btn-primary btn-full" onclick="payBulkBatch()">Confirm Payment →</button>
              <button class="btn btn-ghost btn-full" style="margin-top:8px" onclick="setBulkStep(2)">← Back to Preview</button>
            </div>
          </div>

          <!-- STEP 4: Processing (powered by SSE batch:progress events) -->
          <!-- [BACKEND] BullMQ worker processes one order every 5s (standard) or 2s (Level 4 fast) -->
          <!-- SSE pushes batch:progress after each job — UI updates in real time -->
          <div id="bulk-step-4" style="display:none">
            <div class="dash-card" style="max-width:600px;margin:0 auto">
              <div style="font-size:15px;font-weight:700;margin-bottom:20px;text-align:center">⚙️ Processing Orders...</div>
              <div style="margin-bottom:8px;display:flex;justify-content:space-between;font-size:13px">
                <span style="color:var(--text2)">Progress</span>
                <span id="bulk-progress-pct" class="mono" style="color:var(--primary)">0%</span>
              </div>
              <div style="height:12px;background:var(--border);border-radius:99px;overflow:hidden;margin-bottom:20px">
                <div id="bulk-progress-bar" style="height:100%;width:0%;background:linear-gradient(90deg,var(--primary),#7b2fff);border-radius:99px;transition:width .4s ease"></div>
              </div>
              <div style="display:flex;gap:20px;justify-content:center;margin-bottom:20px;text-align:center">
                <div><div class="sv" id="bulk-processed" style="font-size:28px">0</div><div class="sl">Processed</div></div>
                <div><div class="sv" id="bulk-successful" style="font-size:28px;color:var(--success)">0</div><div class="sl">Successful</div></div>
                <div><div class="sv" id="bulk-failed" style="font-size:28px;color:var(--red)">0</div><div class="sl">Failed</div></div>
              </div>
              <div style="background:var(--bg);border-radius:8px;padding:12px;font-size:12px;color:var(--text2);margin-bottom:16px">
                <div>ETA: <span id="bulk-eta" style="color:var(--primary)">Calculating...</span></div>
                <div style="margin-top:4px">Current: <span id="bulk-current-order">—</span></div>
              </div>
              <button class="btn btn-ghost btn-full" style="color:var(--red)" onclick="cancelBulkBatch()">Cancel Remaining Orders</button>
            </div>
          </div>

          <!-- STEP 5: Complete (triggered by SSE batch:complete event) -->
          <div id="bulk-step-5" style="display:none">
            <div class="dash-card" style="max-width:480px;margin:0 auto;text-align:center">
              <div style="font-size:48px;margin-bottom:10px">✅</div>
              <div style="font-family:'Switzer',sans-serif;font-size:20px;font-weight:800;margin-bottom:6px">Batch Complete!</div>
              <div id="bulk-complete-summary"></div>
            </div>
          </div>

        </div>

      </div>
    </div>`;

    // Initialise maps and SSE after render
    setTimeout(() => {
      initMOverviewMap();
      connectMerchantSSE();
      refreshDashboardStats();
      refreshKYCBanner();
    }, 100);
  }
};


// ─── Post Single Shipment ────────────────────────────────────────
// [BACKEND] POST /api/merchant/orders
// Joi schema validates req.sanitizedData fields below
// Trust gate checks: pricing mode vs trust level, daily limit, max order value
async function postSingleShipment() {
  const body = {
    goods: {
      description: document.getElementById('post-desc')?.value,
      category:    document.getElementById('post-category')?.value,
      weight:      parseFloat(document.getElementById('post-weight')?.value),
      quantity:    parseInt(document.getElementById('post-qty')?.value),
      value:       parseFloat(document.getElementById('post-value')?.value),
      handling:    document.getElementById('post-handling')?.value
    },
    pickup:   { address: document.getElementById('post-pickup')?.value },
    delivery: {
      address:       document.getElementById('post-delivery')?.value,
      customerName:  document.getElementById('post-cust-name')?.value,
      customerPhone: document.getElementById('post-cust-phone')?.value
    },
    deadline: document.getElementById('post-deadline')?.value,
    pricing:  {
      mode:      document.getElementById('post-pricing-mode')?.value,
      budgetCap: parseFloat(document.getElementById('post-budget')?.value) || null
    },
    payment: { method: 'wallet' }
  };

  // [BACKEND RESPONSE SHAPE]
  // { orderId, orderRef, status: 'assigned'|'matching', estimatedFee, riderId? }
  // 403 if trust level insufficient: { error: 'TRUST_LEVEL_INSUFFICIENT', progressTo: {...} }
  const res = await Merchant.createOrder(body);

  if (res.orderRef) {
    showToast(`📦 Order ${res.orderRef} posted! Matching rider...`, 'success');
    mPanel('active', document.querySelector('[data-panel=m-active]'));
  } else if (res.error === 'TRUST_LEVEL_INSUFFICIENT') {
    showToast(`🔒 ${res.reason}`, 'error');
  } else {
    showToast(res.message || 'Failed to post shipment', 'error');
  }
}


// ─── Bulk Order Row Management ───────────────────────────────────
function addBulkOrderRow() {
  const pickup   = document.getElementById('bulk-pickup')?.value?.trim();
  const delivery = document.getElementById('bulk-delivery')?.value?.trim();
  const cat      = document.getElementById('bulk-cat')?.value;
  const mode     = document.getElementById('bulk-mode')?.value;

  if (!pickup || !delivery) return showToast('Pickup and delivery address required', 'error');

  _bulkState.orders.push({ pickup: { address: pickup }, delivery: { address: delivery }, package: { category: cat }, assignment: { mode } });

  const list  = document.getElementById('bulk-order-list');
  const count = document.getElementById('bulk-order-count');
  if (count) count.textContent = `(${_bulkState.orders.length} orders)`;
  if (list) {
    list.innerHTML = _bulkState.orders.map((o, i) => `
      <div style="display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--border);font-size:12px">
        <span class="mono" style="color:var(--text3);min-width:20px">${i+1}</span>
        <div style="flex:1">
          <div>${o.pickup.address}</div>
          <div style="color:var(--text2)">→ ${o.delivery.address}</div>
        </div>
        <span class="badge badge-gray" style="font-size:10px">${o.assignment.mode}</span>
        <button onclick="_bulkState.orders.splice(${i},1);addBulkOrderRow.name" style="background:none;border:none;cursor:pointer;color:var(--red);font-size:14px">×</button>
      </div>`).join('');
  }

  // Clear inputs
  if (document.getElementById('bulk-pickup'))   document.getElementById('bulk-pickup').value   = '';
  if (document.getElementById('bulk-delivery')) document.getElementById('bulk-delivery').value = '';
}

function selectGateway(id, el) {
  _bulkState.gateway = id;
  document.querySelectorAll('#mp-bulk [onclick^="selectGateway"]').forEach(d => d.style.border = '2px solid var(--border)');
  el.style.border = '2px solid var(--primary)';
  // Update pay total display
  const total = _bulkState.preview?.totalCost || 0;
  const fee   = id === 'paystack' ? Math.round(total * 0.015) : 0;
  const payTotalEl = document.getElementById('pay-total');
  const payFinalEl = document.getElementById('pay-final');
  if (payTotalEl) payTotalEl.textContent = '₦' + total.toLocaleString();
  if (payFinalEl) payFinalEl.textContent = '₦' + (total + fee).toLocaleString();
}

async function loadAnalytics() {
  // [BACKEND] GET /api/merchant/analytics?period=month
  // Charts and tables are populated from the response
  // Already rendered with mock data in the static panel above
}


// ─── Map Initialisation ──────────────────────────────────────────
function initMOverviewMap() {
  if (mMaps.overview) return;
  const el = document.getElementById('mOverviewMap');
  if (!el || typeof L === 'undefined') return;
  mMaps.overview = L.map('mOverviewMap', { zoomControl:false }).setView(M_STORE, 13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(mMaps.overview);
  L.marker(M_STORE).addTo(mMaps.overview).bindPopup('Your Store').openPopup();
  L.marker(M_RIDER1).addTo(mMaps.overview).bindPopup('Tunde B. · In Transit');
  L.marker(M_RIDER2).addTo(mMaps.overview).bindPopup('Chukwu O. · Pickup Pending');
}

function initMActiveMap() {
  if (mMaps.active) return;
  const el = document.getElementById('mActiveMap');
  if (!el || typeof L === 'undefined') return;
  mMaps.active = L.map('mActiveMap', { zoomControl:false }).setView(LAGOS_C, 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(mMaps.active);
  [[M_STORE,'Your Store'],[M_RIDER1,'Tunde B. · In Transit'],[M_RIDER2,'Chukwu O. · Pickup Pending'],[M_CUST1,'Delivery: Lekki'],[M_CUST2,'Delivery: Ikeja']].forEach(([p,l]) => {
    L.marker(p).addTo(mMaps.active).bindPopup(l);
  });
}
