// ==================== SIGN IN VIEW — Fixed ====================
// Changes:
// 1. Email field (was already correct UI — backend controllers now also use email)
// 2. Role-specific login calls: AuthAPI.loginCustomer, loginMerchant, loginPickman
// 3. Admin/support roles hidden from public role selector (separate login)

import { Auth }    from '../js/auth.js';
import { supabase } from '../lib/supabase.js';

export const SignInView = {
  render(container) {
    let selectedRole = 'customer';

    container.innerHTML = `
      <div class="auth-container">
        <div class="auth-left">
          <div class="auth-brand-logo">Off<span>Scape</span></div>
          <h1>Delivery, <em>done right.</em></h1>
          <p>Book in minutes, track in real time. Built for Ibadan and beyond.</p>
          <ul class="auth-feature-list">
            <li><div class="dot"></div> Real-time GPS tracking on every order</li>
            <li><div class="dot"></div> Verified, background-checked Pickmen</li>
            <li><div class="dot"></div> Secure Paystack payments or wallet</li>
            <li><div class="dot"></div> Airtime &amp; data → instant wallet cash</li>
          </ul>
        </div>

        <div class="auth-right">
          <div class="auth-form-header">
            <h2>Welcome back</h2>
            <p>Don't have an account? <a href="#" data-page="signup">Sign up free</a></p>
          </div>

          <!-- ROLE SELECTOR — only 3 public roles -->
          <div style="margin-bottom:20px">
            <div class="field-label">Sign in as</div>
            <div class="role-selector" id="roleSelector" style="grid-template-columns:repeat(3,1fr)">
              ${[
                ['customer', '<i class="fa-regular fa-user"></i>',       'Customer', 'Track orders'],
                ['merchant', '<i class="fa-solid fa-store"></i>',      'Merchant', 'Ship goods'],
                ['pickman',    '<i class="fa-solid fa-motorcycle"></i>', 'Pickman',    'Accept jobs'],
              ].map(([r, icon, name, desc], i) => `
              <div class="role-card${i === 0 ? ' active' : ''}" onclick="siSelectRole(this,'${r}')">
                <div class="role-card-icon">${icon}</div>
                <div class="role-card-name">${name}</div>
                <div class="role-card-desc">${desc}</div>
              </div>`).join('')}
            </div>
          </div>

          <div class="auth-error" id="siError"></div>

          <form id="signinForm" onsubmit="handleSignIn(event)" novalidate>
            <div class="form-group">
              <label>Email Address</label>
              <input class="form-input" type="email" id="siEmail"
                placeholder="you@example.com"
                autocomplete="email"
                oninput="siValidateEmail(this)"
                onblur="siValidateEmail(this)">
              <div class="field-error" id="siEmailError" style="display:none;color:var(--danger);font-size:12px;margin-top:4px"></div>
            </div>

            <div class="form-group">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                <label style="margin-bottom:0">Password</label>
                <a href="#" data-page="forgot-password"
                   style="font-size:12px;color:var(--red);font-weight:700;text-decoration:none">
                  Forgot password?
                </a>
              </div>
              <div class="password-wrap">
                <input class="form-input" type="password" id="siPassword"
                  placeholder="••••••••"
                  autocomplete="current-password"
                  oninput="siValidatePassword(this)">
                <button type="button" class="toggle-pw"
                  onclick="togglePw('siPassword',this)"><i class="fa-regular fa-eye"></i></button>
              </div>
              <div class="field-error" id="siPasswordError" style="display:none;color:var(--danger);font-size:12px;margin-top:4px"></div>
            </div>

            <div style="display:flex;align-items:center;gap:8px;margin-bottom:18px">
              <input type="checkbox" id="rememberMe" style="accent-color:var(--red);width:16px;height:16px;cursor:pointer">
              <label for="rememberMe" style="font-size:13px;color:var(--text2);cursor:pointer;text-transform:none;letter-spacing:0">
                Keep me signed in
              </label>
            </div>

            <button type="submit" class="auth-submit" id="siBtn">
              <div class="auth-spinner" id="siSpinner"></div>
              <span id="siBtnText">Sign In →</span>
            </button>
          </form>

          <div class="auth-divider">or</div>
          <a href="https://wa.me/2349110339553" class="btn-whatsapp" target="_blank" rel="noopener">
            <i class="fa-brands fa-whatsapp"></i>Get help on WhatsApp
          </a>
          <div class="auth-switch-link">
            New to OffScape? <a href="#" data-page="signup">Create an account</a>
          </div>
        </div>
      </div>`;

     // ── Role picker — kept for UI consistency, no longer changes login behavior ──
    window.siSelectRole = function(el, role) {
      selectedRole = role;
      document.querySelectorAll('#roleSelector .role-card').forEach(c => c.classList.remove('active'));
      el.classList.add('active');
    };

    let emailTimer, passTimer;

    window.siValidateEmail = function(input) {
      clearTimeout(emailTimer);
      emailTimer = setTimeout(() => {
        const errEl = document.getElementById('siEmailError');
        const val   = input.value.trim();
        if (!val) {
          showFieldError(input, errEl, 'Email is required');
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
          showFieldError(input, errEl, 'Enter a valid email address');
        } else {
          clearFieldError(input, errEl);
        }
      }, 400);
    };

    window.siValidatePassword = function(input) {
      clearTimeout(passTimer);
      passTimer = setTimeout(() => {
        const errEl = document.getElementById('siPasswordError');
        if (!input.value) {
          showFieldError(input, errEl, 'Password is required');
        } else if (input.value.length < 8) {
          showFieldError(input, errEl, 'Password must be at least 8 characters');
        } else {
          clearFieldError(input, errEl);
        }
      }, 400);
    };

    function showFieldError(input, errEl, msg) {
      input.style.borderColor = 'var(--danger)';
      errEl.textContent = msg;
      errEl.style.display = 'block';
    }

    function clearFieldError(input, errEl) {
      input.style.borderColor = '';
      errEl.style.display = 'none';
    }

    window.togglePw = function(id, btn) {
      const inp = document.getElementById(id);
      if (!inp) return;
      inp.type = inp.type === 'password' ? 'text' : 'password';
      btn.innerHTML = inp.type === 'password'
                          ? '<i class="fa-regular fa-eye"></i>'
                          : '<i class="fa-regular fa-eye-slash"></i>';
    };

    // ── Main submit — Supabase auth, role determined from profiles after login ──
    window.handleSignIn = async function(e) {
      e.preventDefault();
      const email  = document.getElementById('siEmail')?.value.trim();
      const pass   = document.getElementById('siPassword')?.value;
      const errEl  = document.getElementById('siError');
      const btn    = document.getElementById('siBtn');
      const spin   = document.getElementById('siSpinner');
      const btnTxt = document.getElementById('siBtnText');

      errEl.textContent = '';
      errEl.classList.remove('show');

      if (!email || !pass) {
        errEl.textContent = 'Please enter both your email and password.';
        errEl.classList.add('show');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errEl.textContent = 'Please enter a valid email address.';
        errEl.classList.add('show');
        return;
      }
      if (pass.length < 8) {
        errEl.textContent = 'Password must be at least 8 characters.';
        errEl.classList.add('show');
        return;
      }

      btn.disabled = true;
      spin.style.display = 'block';
      btnTxt.textContent = 'Signing in...';

      const { data, error } = await supabase.auth.signInWithPassword({ email, password: pass });

      if (error) {
        errEl.textContent = error.message || 'Incorrect email or password. Please try again.';
        errEl.classList.add('show');
        btn.disabled = false;
        spin.style.display = 'none';
        btnTxt.textContent = 'Sign In →';
        return;
      }

      Auth.setSession(data.session.access_token, data.user);
      showToast('Welcome back! 🎉', 'success');
      setTimeout(() => Auth.routeToDashboardByRole(data.user.id), 400);
    };

    // ── Resend Verification — kept as-is conceptually, but this now needs
    //    a Supabase equivalent instead of AuthAPI.resendVerification.
    //    Supabase's method is: supabase.auth.resend({ type: 'signup', email })
    window.resendVerificationEmail = async function() {
      const email = sessionStorage.getItem('pendingVerifyEmail');
      if (!email) {
        showToast('Could not find your email. Please sign in again.', 'error');
        return;
      }
      const { error } = await supabase.auth.resend({ type: 'signup', email });
      if (error) {
        showToast(error.message || 'Could not resend. Try again.', 'error');
      } else {
        showToast('Verification email sent! Check your inbox.', 'success');
      }
    };
  }
};