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
// Request body (JSON, Joi validated 