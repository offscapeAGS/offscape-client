import { SignInView } from '../views/signin.js'; 
import { SignUpView } from '../views/signup.js'; 
import { Auth } from "../js/auth.js"; 
import { supabase } from '../lib/supabase.js'; 

export const Router = { 
  routes: { 
    '/home': () => null, 
    '/signin': () => SignInView, 
    '/signup': () => SignUpView, 
    '/verify-pending': () => import('../views/verifyPendingView.js').then(m => m.VerifyPendingView), 
    '/kyc-pending': () => import('../views/kycPending.js').then(m => m.KycPendingView), 
    '/verify-email': () => import('../views/verifyEmail.js').then(m => m.VerifyEmailView), 
    '/customer': () => import('../views/dashCustomer.js').then(m => m.CustomerDashView), 
    '/merchant': () => import('../views/dashMerchant.js').then(m => m.MerchantDashView), 
    '/pickman': () => import('../views/dashPickman.js').then(m => m.PickmanDashView), 
    '/admin': () => import('../views/dashAdmin.js').then(m => m.AdminDashView), 
    '/support': () => import('../views/dashSupport.js').then(m => m.SupportDashView), 
    '/forgot-password': () => import('../views/forgotPassword.js').then(m => m.ForgotPasswordView), 
    '/not-found': () => import('../views/notFound.js').then(m => m.NotFoundView), 
  }, 

  go(path, push = true) { 
  // Get the string version of the clean path
  const targetPath = path.split('?')[0];
  const currentPath = window.location.pathname;

  // CRITICAL BREAK: If we are already on this path, refuse to route again!
  if (targetPath === currentPath && !push) {
    console.log(`Blocked duplicate routing loop to: ${targetPath}`);
    return;
  }

  if (push) history.pushState({}, '', path); 
  this._render(path); 
},


  init() { 
    window.addEventListener('popstate', () => { 
      this._render(window.location.pathname); 
    }); 
  }, 

  async _render(path) { 
    // FIXED: Added [0] to extract the string out of the split array
    const cleanPath = path.split('?')[0]; 
    console.log('Attempting to route to:', cleanPath); 

    if (cleanPath === '/' || cleanPath === '/home') { 
      document.getElementById('app').style.display = ''; 
      document.getElementById('app-container').style.display = 'none'; 
      document.getElementById('siteHeader').style.display = ''; 
      document.getElementById('mainFooter').style.display = ''; 
      window.scrollTo(0, 0); 
      return; 
    } 

    const routeLoader = this.routes[cleanPath]; 
    if (!routeLoader) { 
      console.warn(`No route found for path: ${cleanPath} — falling back to /not-found`); 
    } 
    const finalLoader = routeLoader || this.routes['/not-found']; 

    const authPaths = ['/signin', '/signup', '/forgot-password', '/verify-pending', '/verify-email', '/kyc-pending']; 
    const dashPaths = ['/customer', '/merchant', '/pickman', '/admin', '/support']; 
    
    const isAuth = authPaths.includes(cleanPath); 
    const isDash = dashPaths.includes(cleanPath); 
    const isHome = cleanPath === '/home'; 

    document.body.classList.toggle('auth-page', isAuth); 
    document.body.classList.toggle('dash-page', isDash); 

    const hdr = document.getElementById('siteHeader'); 
    const ftr = document.getElementById('mainFooter'); 
    if (hdr) hdr.style.display = (isAuth || isDash) ? 'none' : ''; 
    if (ftr) ftr.style.display = isDash ? 'none' : ''; 

    const appContainer = document.getElementById('app-container'); 
    const appEl = document.getElementById('app'); 
    if (appEl) appEl.style.display = 'none'; 
    if (appContainer) appContainer.style.display = ''; 

    if (isHome) { 
      if (appEl) appEl.style.display = ''; 
      if (appContainer) appContainer.style.display = 'none'; 
      if (hdr) hdr.style.display = ''; 
      if (ftr) ftr.style.display = ''; 
      window.scrollTo(0, 0); 
      return; 
    } 

    // Global Auth check
    if (isDash && !window.OS?.currentUser) { 
      this.go('/signin'); 
      return; 
    } 

    // KYC Pending Route Verification Guard
    if (cleanPath === '/kyc-pending') { 
      if (!window.OS?.currentUser) { 
        this.go('/signin'); 
        return; 
      } 
      if (window.OS.currentUser.role !== 'pickman') { 
        const correctPath = await Auth.routeToDashboardByRole(window.OS.currentUser.id); 
        this.go(correctPath); 
        return; 
      } 

      const { data: details } = await supabase 
        .from('pickman_details') 
        .select('kyc_status') 
        .eq('profile_id', window.OS.currentUser.id) 
        .single(); 

      if (details && details.kyc_status !== 'pending') { 
        const correctPath = await Auth.routeToDashboardByRole(window.OS.currentUser.id); 
        this.go(correctPath); 
        return; 
      } 
      
      console.log("SUCCESS: Access verified. Loading view files.");
    } 

    // 4. SHOW LOADING UI 
    if (appContainer) { 
      appContainer.innerHTML = ` 
        <div style="display:flex;align-items:center;justify-content:center;height:100vh;flex-direction:column;gap:12px"> 
          <div style="width:32px;height:32px;border:3px solid #e74c3c;border-top-color:transparent;border-radius:50%;animation:spin .7s linear infinite"></div> 
          <div style="font-size:13px;color:#64748b">Loading...</div> 
        </div> 
        <style>@keyframes spin{to{transform:rotate(360deg)}}</style>`; 
    } 
    window.scrollTo(0, 0); 

    // 5. LOAD AND RENDER THE VIEW 
    try { 
      const view = await finalLoader(); 
      if (appContainer) { 
        appContainer.innerHTML = ''; 
        if (view && typeof view.render === 'function') { 
          view.render(appContainer); 
        } else if (view instanceof Node) { 
          appContainer.appendChild(view); 
        } else if (view && view.KycPendingView) {
          // Handles explicit named export configurations
          view.KycPendingView.render(appContainer);
        }
      } 
    } catch (e) { 
      console.error(`Error loading route ${cleanPath}:`, e); 
      if (appContainer) { 
        appContainer.innerHTML = ` 
          <div style="padding:60px;text-align:center"> 
            <div style="font-size:40px;margin-bottom:16px">⚠️</div> 
            <div style="font-family:'Syne',sans-serif;font-size:20px;font-weight:800;margin-bottom:8px;color:#e74c3c"> Failed to load page </div> 
            <div style="font-size:13px;color:#64748b;margin-bottom:20px">${e.message}</div> 
            <button onclick="location.reload()" style="padding:10px 24px;background:#e74c3c;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer"> Reload </button> 
          </div>`; 
      } 
    } 
  } 
};
