// ==================== API.JS — Fixed ====================
// All fixes applied:
// 1. Role-split auth endpoints
// 2. Email-based login (not phone)
// 3. Orders.confirm(id, otp) with OTP param
// 4. Orders.arrivedAtDelivery method added
// 5. pickmans.uploadKycDoc FormData uploader added
// 6. Wallet.getBalance alias + settleCodDebit + getCodDebit
// 7. Zones.getAll alias

import { supabase } from '../lib/supabase.js';

const BASE_URL = window.OS?.BASE_URL || 'http://localhost:4000';

async function api(method, path, body) {
  const token = localStorage.getItem('os_token');
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  };
  if (token) opts.headers['Authorization'] = `Bearer ${token}`;
  if (body && !['GET', 'HEAD'].includes(method)) opts.body = JSON.stringify(body);

  const res  = await fetch(`${BASE_URL}/api${path}`, opts);
  const data = await res.json();

  if (!res.ok) {
    const err = new Error(data.message || data.error || `Request failed (${res.status})`);
    Object.assign(err, data);
    throw err;
  }
  return data.data ?? data;
}

// ── FIX 1, 2: AUTH — role-split endpoints, email-based login ──
export const AuthAPI = {
  signupCustomer: (body) => api('POST', '/auth/customer/signup', body),
  signupMerchant: (body) => api('POST', '/auth/merchant/signup', body),
  signupPickman:    (body) => api('POST', '/auth/pickman/signup',    body),

  loginCustomer: (email, password) => api('POST', '/auth/customer/login', { email, password }),
  loginMerchant: (email, password) => api('POST', '/auth/merchant/login', { email, password }),
  loginPickman:    (email, password) => api('POST', '/auth/pickman/login',    { email, password }),

  logout:             ()           => api('POST',  '/auth/logout'),
  forgotPassword:     (email)      => api('POST',  '/auth/forgot-password', { email }),
  verifyResetOTP:     (email, otp) => api('POST',  '/auth/verify-reset-otp', { email, otp }),
  resendResetOTP:     (email)      => api('POST',  '/auth/resend-reset-otp', { email }),
  resetPassword:      (password, passwordConfirm) =>
                                      api('POST',  '/auth/reset-password', { password, passwordConfirm }),
  verifyEmail:        (token)      => api('GET',   `/auth/verify-email?token=${token}`),
  resendVerification: (email) => api('POST', '/auth/resend-verification', { email }),
  getMe:              ()           => api('GET',   '/auth/me'),
  refresh:            ()           => api('POST',  '/auth/refresh'),
  changePassword:     (currentPassword, newPassword) =>
                                      api('PATCH', '/auth/change-password', { currentPassword, newPassword }),
};

// ── ORDERS — FIX 3, 4 ──
export const Orders = {
  create:              (body)                => api('POST',  '/orders', body),
  quote:               (body)               => api('POST',  '/orders/quote', body),
  getAll:              (params = {})         => api('GET',   `/orders?${new URLSearchParams(params)}`),
  getOne:              (id)                  => api('GET',   `/orders/${id}`),
  cancel:              (id, reason)          => api('PATCH', `/orders/${id}/cancel`, { reason }),
  confirm:             (id, otp)             => api('PATCH', `/orders/${id}/confirm`, otp ? { otp } : {}),
  arrivedAtDelivery:   (id)                  => api('PATCH', `/orders/${id}/arrived`),
  rate:                (id, rating, comment) => api('PATCH', `/orders/${id}/rate`, { rating, comment }),
  submitBid:           (id, amount, note)    => api('POST',  `/orders/${id}/bid`, { amount, note }),
};

// ── WALLET — FIX 6 ──
export const Wallet = {
  get:           ()             => api('GET',  '/wallet'),
  getBalance:    ()             => api('GET',  '/wallet'),
  topup:         (amount)       => api('POST', '/wallet/topup', { amount }),
  verifyTopup:   (ref)          => api('GET',  `/wallet/verify?ref=${ref}`),
  withdraw:      (body)         => api('POST', '/wallet/withdraw', body),
  verifyBank:    (body)         => api('POST', '/wallet/verify-bank', body),
  listBanks:     ()             => api('GET',  '/wallet/banks'),
  airtime:       (body)         => api('POST', '/wallet/airtime', body),
  transactions:  (params = {})  => api('GET',  `/wallet/transactions?${new URLSearchParams(params)}`),
  getCodDebit:   ()             => api('GET',  '/wallet/cod-debit'),
  settleCodDebit:()             => api('POST', '/wallet/settle-cod'),
};

// ── PICKMEN  ──
// ── Static KYC requirements per vehicle type ──
// No backend needed — this mirrors your VEHICLE_FIELDS pattern from signup.
// Add/adjust doc keys here if requirements ever change; it's config, not code.
const KYC_REQUIREMENTS = {
  motorcycle: [
    { key: 'nin_slip',        label: 'NIN Slip',            hint: 'Clear photo of your National ID slip',        icon: 'id',       accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'drivers_license', label: "Driver's Licence",    hint: 'Valid motorcycle-class licence',               icon: 'license',  accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'vehicle_insurance', label: 'Vehicle Insurance',  hint: 'Current insurance certificate',                icon: 'shield',   accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'plate_photo',     label: 'Plate Number Photo',  hint: 'Clear photo of your plate number',             icon: 'camera',   accept: 'image/*',      maxSizeMB: 5, required: true },
    { key: 'guarantor_form',  label: 'Guarantor Form',      hint: "Signed form from your guarantor",              icon: 'file',     accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'profile_photo',   label: 'Profile Photo',       hint: 'Clear photo of your face',                     icon: 'photo',    accept: 'image/*',      maxSizeMB: 5, required: false },
  ],
  bicycle: [
    { key: 'nin_slip',       label: 'NIN Slip',       hint: 'Clear photo of your National ID slip', icon: 'id',   accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'guarantor_form', label: 'Guarantor Form', hint: "Signed form from your guarantor",       icon: 'file', accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'profile_photo',  label: 'Profile Photo',  hint: 'Clear photo of your face',              icon: 'photo',accept: 'image/*',      maxSizeMB: 5, required: false },
  ],
  car: [
    { key: 'nin_slip',        label: 'NIN Slip',           hint: 'Clear photo of your National ID slip', icon: 'id',      accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'drivers_license', label: "Driver's Licence",   hint: 'Valid licence',                          icon: 'license', accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'vehicle_insurance', label: 'Vehicle Insurance', hint: 'Current insurance certificate',          icon: 'shield',  accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'plate_photo',     label: 'Plate Number Photo', hint: 'Clear photo of your plate number',      icon: 'camera',  accept: 'image/*',      maxSizeMB: 5, required: true },
    { key: 'guarantor_form',  label: 'Guarantor Form',     hint: "Signed form from your guarantor",       icon: 'file',    accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'profile_photo',   label: 'Profile Photo',      hint: 'Clear photo of your face',              icon: 'photo',   accept: 'image/*',      maxSizeMB: 5, required: false },
  ],
  van: [
    { key: 'nin_slip',        label: 'NIN Slip',           hint: 'Clear photo of your National ID slip', icon: 'id',      accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'drivers_license', label: "Driver's Licence",   hint: 'Valid licence',                          icon: 'license', accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'vehicle_insurance', label: 'Vehicle Insurance', hint: 'Current insurance certificate',          icon: 'shield',  accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'plate_photo',     label: 'Plate Number Photo', hint: 'Clear photo of your plate number',      icon: 'camera',  accept: 'image/*',      maxSizeMB: 5, required: true },
    { key: 'guarantor_form',  label: 'Guarantor Form',     hint: "Signed form from your guarantor",       icon: 'file',    accept: 'image/*,.pdf', maxSizeMB: 5, required: true },
    { key: 'profile_photo',   label: 'Profile Photo',      hint: 'Clear photo of your face',              icon: 'photo',   accept: 'image/*',      maxSizeMB: 5, required: false },
  ],
};

export const Pickmen = {

  // Returns { docs: [...] } shaped exactly like KycPendingView already expects
  getKycRequirements: async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data: details, error } = await supabase
      .from('pickman_details')
      .select('vehicle_type')
      .eq('profile_id', user.id)
      .single();

    if (error || !details) throw new Error('Could not load your rider profile');

    const docs = KYC_REQUIREMENTS[details.vehicle_type] || [];
    return { docs };
  },

  // Uploads a file to Supabase Storage, records the path on pickman_details.doc_urls
  uploadKycDoc: async (docKey, file) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const path = `${user.id}/${docKey}-${Date.now()}.${file.name.split('.').pop()}`;

    const { error: uploadError } = await supabase.storage
      .from('kyc-docs')
      .upload(path, file, { upsert: true });

    if (uploadError) throw new Error(uploadError.message || 'Upload failed');

    // Fetch current doc_urls, merge in the new one, write back
    const { data: current } = await supabase
      .from('pickman_details')
      .select('doc_urls')
      .eq('profile_id', user.id)
      .single();

    const updatedUrls = { ...(current?.doc_urls || {}), [docKey]: path };

    const { error: updateError } = await supabase
      .from('pickman_details')
      .update({ doc_urls: updatedUrls })
      .eq('profile_id', user.id);

    if (updateError) throw new Error(updateError.message || 'Could not save upload record');

    return { success: true, path };
  },

  // Marks KYC as submitted — status stays 'pending' but timestamp records the submission
  submitKyc: async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { error } = await supabase
      .from('pickman_details')
      .update({ kyc_submitted_at: new Date().toISOString() })
      .eq('profile_id', user.id);

    if (error) throw new Error(error.message || 'Submission failed');
    return { success: true };
  },

  // Returns { status } matching what KycPendingView expects: 'pending' | 'approved' | 'rejected'
  getKycStatus: async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('pickman_details')
      .select('kyc_status, kyc_rejection_reason')
      .eq('profile_id', user.id)
      .single();

    if (error || !data) throw new Error('Could not check status');
    return { status: data.kyc_status, reason: data.kyc_rejection_reason };
  },

  // Online/offline toggle
  setStatus: async (status) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { error } = await supabase
      .from('profiles')
      .update({ status })
      .eq('id', user.id);

    if (error) throw new Error(error.message);
    return { success: true };
  },

  // Live location upsert — feeds the rider_locations table from Block 1
  updateLocation: async (lat, lng, orderId) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    const { error } = await supabase
      .from('rider_locations')
      .upsert({ rider_id: user.id, lat, lng, updated_at: new Date().toISOString() });

    if (error) throw new Error(error.message);
    return { success: true };
  },

  // Earnings — placeholder until wallet/orders financial logic exists
  getEarnings: async (period = 'today') => {
    // TODO: real aggregation once orders + wallet tables are built out
    return { total: 0, period };
  },
};

// ── ZONES ──
export const Zones = {
  getAll:       (city = 'ibadan') =>
                  api('GET', `/zones?city=${encodeURIComponent(city.toLowerCase())}`),
  getByCity:    (city = 'ibadan') =>
                  api('GET', `/zones?city=${encodeURIComponent(city.toLowerCase())}`),
  getZone:      (address, city)   => api('POST', '/zones/geocode', { address, city }),
  resolveLatLng:(lat, lng)        => api('GET',  `/zones/resolve?lat=${lat}&lng=${lng}`),
};

// ── ADMIN ──
export const Admin = {
  getStats:          ()           => api('GET',   '/admin/stats'),
  getFinance:        (period)     => api('GET',   `/admin/finance${period ? `?period=${period}` : ''}`),
  getUsers:          (params)     => api('GET',   `/admin/users?${new URLSearchParams(params)}`),
  suspendUser:       (id)         => api('PATCH', `/admin/users/${id}/suspend`),
  reactivateUser:    (id)         => api('PATCH', `/admin/users/${id}/reactivate`),
  getOrders:         (params)     => api('GET',   `/admin/orders?${new URLSearchParams(params)}`),
  getDisputes:       ()           => api('GET',   '/admin/disputes'),
  resolveDispute:    (orderId, resolution) =>
                                     api('PATCH', `/admin/disputes/${orderId}/resolve`, { resolution }),
  getKycQueue:     ()              => api('GET',  '/admin/kyc/pending'),
  getKycApp:       (id)            => api('GET',  `/admin/kyc/${id}`),
  getKycDocument:  (id, docKey)    => api('GET',  `/admin/kyc/${id}/document/${docKey}`),
  approveKYC:      (id)            => api('POST', `/admin/kyc/${id}/approve`),
  rejectKYC:       (id, reason)    => api('POST', `/admin/kyc/${id}/reject`, { reason }),
  getCompensationPool: ()         => api('GET',   '/admin/compensation-pool'),
  topupPool:         (amount)     => api('POST',  '/admin/compensation-pool/topup', { amount }),
  getConfig:         ()           => api('GET',   '/admin/config'),
  updateConfig:      (data)       => api('PATCH', '/admin/config', data),
  getZones:          ()           => api('GET',   '/admin/zones'),
  createZone:        (body)       => api('POST',  '/admin/zones', body),
};

// ── SUPPORT ──
export const Support = {
  getTickets:   ()           => api('GET',  '/support/tickets'),
  createTicket: (body)       => api('POST', '/support/tickets', body),
  sendMessage:  (id, message) => api('POST', `/support/tickets/${id}/message`, { message }),
  closeTicket:  (id, note)   => api('PATCH', `/support/tickets/${id}/close`, { note }),
  escalate:     (id, context) => api('POST', `/support/tickets/${id}/escalate`, { context }),
};

// ── MERCHANT ──
// All endpoints consumed by MerchantDashView.js
// Trust gate enforced on backend via trustGate() middleware before each controller.
// All request bodies are Joi-validated → available as req.sanitizedData (not req.body).
export const Merchant = {

  // ── Dashboard & Trust ──
  // GET /api/merchant/dashboard
  // Response: { merchant: { name, trustLevel, trustScore, successfulOrders, nextLevelAt,
  //             progressPercent, featureAccessRestricted, features: { autoMatch,
  //             directAssignment, openBidding, bulkOrders, riderOnboarding, codPayments } },
  //             stats: { activeShipments, revenueThisMonth, deliveriesDone, platformFeesPaid } }
  getDashboard:  () => api('GET', '/merchant/dashboard'),

  // GET /api/merchant/trust-score
  // Response: { trustScore, level, metrics: { successfulOrders, totalOrders,
  //             onTimeRate, disputes, cancellations } }
  getTrustScore: () => api('GET', '/merchant/trust-score'),

  // ── KYC ──
  // GET /api/merchant/kyc/status
  // Response: { tier1: { status }, tier2: { status, submittedAt, rejectionReason },
  //             tier3: { status } }
  getKycStatus: () => api('GET', '/merchant/kyc/status'),

  // POST /api/merchant/kyc/tier2/submit — multipart/form-data
  // Fields: cacCert (file), ownerId (file), addressPhoto (file),
  //         bankStatements (files, required for logistics_operator only)
  // Response: { status: 'pending', message }
  submitKycTier2: (formData) => {
    const token = localStorage.getItem('os_token');
    return fetch(`${BASE_URL}/api/merchant/kyc/tier2/submit`, {
      method:      'POST',
      headers:     { Authorization: `Bearer ${token}` },
      body:        formData,
      credentials: 'include',
    })
      .then(r => r.json())
      .then(d => {
        if (!d.status && !d.success) throw new Error(d.message || 'Upload failed');
        return d;
      });
  },

  // ── Single Orders ──
  // POST /api/merchant/orders — Trust gate: Level 1+
  // Joi body: { goods: { description, category, weight, quantity, value, handling },
  //             pickup: { address }, delivery: { address, customerName, customerPhone },
  //             deadline, pricing: { mode, budgetCap }, payment: { method } }
  // Response: { orderId, orderRef, status, estimatedFee, riderId? }
  // 403 if level insufficient: { error: 'TRUST_LEVEL_INSUFFICIENT', reason, progressTo }
  createOrder: (body) => api('POST', '/merchant/orders', body),

  // POST /api/merchant/orders/:id/bid-open — Trust gate: Level 3+
  // Opens an order to the bidding system so riders can submit price bids.
  // Response: { orderId, status: 'bidding_open' }
  openBidding: (id) => api('POST', `/merchant/orders/${id}/bid-open`),

  // ── Bulk Orders ──
  // POST /api/merchant/orders/bulk/preview — Trust gate: Level 3+
  // Geocodes all addresses + calculates confirmed fees before payment.
  // Joi body: { orders: [{ pickup: { address }, delivery: { address },
  //             package: { category }, assignment: { mode } }] }
  // Response: { orders: [{ tempId, confirmedFee, pickupZone, deliveryZone, error? }],
  //             totalCost, anyErrors }
  previewBulk: (orders) => api('POST', '/merchant/orders/bulk/preview', { orders }),

  // POST /api/merchant/orders/bulk — Trust gate: Level 3+
  // Creates batch record. Processing starts ONLY after payment is confirmed.
  // Joi body: { orders: [...with confirmedFee, pickupZone, deliveryZone],
  //             processingSpeed: 'standard'|'fast' }
  // Response: { batchId, orderCount, status: 'queued', message }
  createBulk: (body) => api('POST', '/merchant/orders/bulk', body),

  // POST /api/merchant/orders/bulk/:batchId/pay — Trust gate: Level 3+
  // Hooks into the EXISTING Paystack webhook handler (not a new route).
  // Backend detects BATCH-* payment refs → calls BulkOrderQueueManager.startProcessing()
  // Joi body: { gateway: 'scriptbank'|'paystack', totalCost: number }
  // Response: { paymentRef, status: 'processing', message }
  payBulk: (batchId, body) => api('POST', `/merchant/orders/bulk/${batchId}/pay`, body),

  // GET /api/merchant/orders/bulk/:batchId
  // SSE fallback — frontend polls this if the SSE connection drops during processing.
  // Response: { batch: { processed, successful, failed, progress, eta, batchStatus },
  //             orders: [{ tempOrderId, status, error?, createdOrderId? }] }
  getBulkStatus: (batchId) => api('GET', `/merchant/orders/bulk/${batchId}`),

  // PATCH /api/merchant/orders/bulk/:batchId
  // Joi body: { action: 'cancel'|'retry_failed' }
  // cancel       → stops queue, keeps already-created orders. Response: { cancelled: true }
  // retry_failed → requeues failed orders (max 3 total retries). Response: { queued: number }
  updateBulk: (batchId, action) => api('PATCH', `/merchant/orders/bulk/${batchId}`, { action }),

  // ── Riders ──
  // GET /api/merchant/riders — Trust gate: Level 2+
  // Response: { riders: [{ id, name, phone, status, rating, vehicleType, assignedOrders }] }
  getRiders: () => api('GET', '/merchant/riders'),

  // POST /api/merchant/riders/onboard-link — Trust gate: Level 2+
  // Generates a one-time referral link the merchant shares with a rider.
  // Rider uses it to begin KYC and gets linked to merchant on completion.
  // Response: { link, expiresAt }
  generateRiderLink: () => api('POST', '/merchant/riders/onboard-link'),

  // ── Analytics ──
  // GET /api/merchant/analytics?period=month
  // Response: { deliveries: { total, successful, cancelled, onTime },
  //             revenue: { gross, fees, net, byWeek: [] },
  //             topRoutes: [], topRiders: [], avgDeliveryTime }
  getAnalytics: (period = 'month') => api('GET', `/merchant/analytics?period=${period}`),
};
