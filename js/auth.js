import { supabase } from '../lib/supabase.js';
import { Router } from "../js/router.js";

let _authInitialized = false;

export const Auth = {
  init() {
   if (_authInitialized) {
    console.log('Auth.init() blocked — already initialized');
    return;
  }
  _authInitialized = true;

  
    let lastRoutedUserId = null;   // ← moved here, OUTSIDE the callback

  console.log('Auth.init() running for the first time');

    supabase.auth.onAuthStateChange((event, session) => {
    console.log('AUTH EVENT FIRED:', event, session?.user?.id);

      if (session) {
        if (window.OS) {
          OS.token = session.access_token;
          OS.currentUser = session.user;
                 
          // Check role and route cleanly on initial app mount/login
          if (event === 'SIGNED_IN' && lastRoutedUserId !== session.user.id) {
          lastRoutedUserId = session.user.id;
          this.routeToDashboardByRole(session.user.id).then(path => Router.go(path));
        }
        }
      } else {
        if (window.OS) {
          OS.token = null;
          OS.currentUser = null;
        }
      }
    });
  },

  setSession(token, user) {
    if (window.OS) {
      OS.token = token;
      OS.currentUser = user;
    }
  },

  getToken() { return window.OS?.token || null; },
  getUser() { return window.OS?.currentUser || null; },
  async isLoggedIn() {
    const { data } = await supabase.auth.getSession();
    return !!data.session;
  },

  async clearSession() {
    await supabase.auth.signOut();
    if (window.OS) {
      OS.token = null;
      OS.currentUser = null;
    }
  },

  async restoreSession() {
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      if (window.OS) {
        OS.token = data.session.access_token;
        OS.currentUser = data.session.user;
      }
      return true;
    }
    return false;
  },

  async routeToDashboardByRole(userId) {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .single();

    if (error || !profile) return '/signin';

    if (profile.role === 'pickman') {
      const { data: details } = await supabase
        .from('pickman_details')
        .select('kyc_status')
        .eq('profile_id', userId)
        .single();

      if (details?.kyc_status === 'pending') {
        return '/kyc-pending';
      }
    }

    const roleRoutes = {
      customer: '/customer',
      merchant: '/merchant',
      pickman: '/pickman', // Matched with router routes configuration
      admin: '/admin',
      support: '/support'
    };

    return roleRoutes[profile.role] || '/signin';
  }
};
