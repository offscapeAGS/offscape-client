import { supabase } from '../lib/supabase.js';
import { Router } from "../js/router.js";

export const Auth = {
  init() {
    supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        if (window.OS) {
          OS.token = session.access_token;
          OS.currentUser = session.user;
          
          // Check role and route cleanly on initial app mount/login
          if (event === 'SIGNED_IN') {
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
