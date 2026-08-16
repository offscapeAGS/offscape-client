import { SignInView } from '../views/signin.js'; 
import { SignUpView } from '../views/signup.js'; 
import { Auth } from "../js/auth.js"; 
import { supabase } from '../lib/supabase.js'; 

export const Router = { 

  // These are the object properties of the Router object defined as an objects of functions 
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

// 1: The function that pushes the exact path of where user wants to navigate from the current path, { currentpath - targetpath this is the function responsible for it}
go(path, push = true) { 
  // The function go takes the two parameters path and push (which is boolean value default to true)
  /*
   The targetPath variable is defined to take the path parameter to navigate by the user, split it into array using the concatenating sign ? so it check exactly where the ? this is in the path and split from theire so the return two strings of array to now seletc the target path [0] this is use to pick the first index 
   example:
   path = https://cabinetpffscape.com/support?q=user23488901&&hai34s0013no=1;
   path.split("?") = [" https://cabinetpffscape.com/support", "q=user23488901&&hai34s0013no=1"];
   path.split("?")[0] = " https://cabinetpffscape.com/support";

   The currentPath, this signify the cuurent path with the path of the user currently so we get the location of the user path name through predefined global function window.location.pathname;

   so next the if else statement 
   if(targetPath === currentPath && !push) {
    console.log(`Blocked duplicate routing loop to: ${targetPath}`);
    return
   }

  so if the target path where the user is going to is the same as the currentpath and the push value is not true which is first, you know by the default the push value is boolean true so my question how do we know the oush is false, so console log the blocing path to target path thate means if user is click on the same route from the same route nothing should happen execpt a log in the console and return sop runing any other function or anything below


but if 

if push is true as it of it default state subscioncious javacsript already know after the firt if the second if will run if the condition is not meant just as an else, so the push value is tur eby default and still valid up til now if the first condition is not met, so if the push value is true  then call a function history predefiend javascript object responsible for calling a implicit function pushstate which takes in empty object, a string and a exact path of the user naviagaing to.

Lastly the this.render call is called on path isnside of the go function declaration which makes it that whenever go function is called it implicitly called the path that user enters in the go fucntion so the this keyword reference the function exactly in the go function so the call site of the this keyword determines it only useful for the go function 

so i now see from the approach while is this veriable target pat and current path neccessary is it because to check if user on the same ppath requesting the same path to naviaget there because i don't know yet 


and i will like to know why  this approach is been taken

  */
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


// 2: The function that initiate the router object to start locating file pathname to navigate to
init() { 
    window.addEventListener('popstate', () => { 
      this._render(window.location.pathname); 
    }); 
  }, 

  // 3: The third render functon that server each file path the user navigate to
  async _render(path) { 
    // Added [0] to extract the string out of the split array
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
    console.log('KYC GUARD CHECK — role:', window.OS?.currentUser?.role, 'user:', window.OS?.currentUser);

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', window.OS.currentUser.id)
        .single();

      if (!profile || profile.role !== 'pickman') { 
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
