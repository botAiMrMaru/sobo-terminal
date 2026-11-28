/* SOBO TERMINAL accounts: Supabase Auth (email + password, email verification) + checked database functions.
   Passwords are hashed by Supabase. This file holds no secrets; the anon key is public by design and RLS guards the data. */
(() => {
  'use strict';
  const CFG = (window.SOBOT_CFG || {}).supabase || {};
  const ready = !!(CFG.url && CFG.anonKey && window.supabase && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(CFG.url));
  const sb = ready ? window.supabase.createClient(CFG.url, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'sobo-terminal-auth' } }) : null;

  const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
  const NAME = /^[A-Za-z0-9 ._-]{2,24}$/;
  function normPhone(p) {
    let s = String(p || '').replace(/[^\d+]/g, '');
    if (/^\d{10}$/.test(s)) s = '+91' + s;            // Indian 10-digit number
    if (/^91\d{10}$/.test(s)) s = '+' + s;
    return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
  }
  function pwIssue(pw) {
    if (!pw || pw.length < 10) return 'Password needs at least 10 characters.';
    if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use letters and numbers in the password.';
    if (/^(.)\1+$/.test(pw) || /password|123456|qwerty/i.test(pw)) return 'That password is too easy to guess.';
    return '';
  }
  /* Client-side lockout (the server also rate-limits per IP): 5 misses -> 1 min, doubling up to 30 min. */
  const LK = 'sobo-acct-lock';
  function lockState(email) { try { const o = JSON.parse(localStorage.getItem(LK) || '{}'); return o[email] || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } }
  function setLock(email, v) { try { const o = JSON.parse(localStorage.getItem(LK) || '{}'); if (v) o[email] = v; else delete o[email]; localStorage.setItem(LK, JSON.stringify(o)); } catch (e) {} }
  function lockedFor(email) { const s = lockState(email); return Math.max(0, s.until - Date.now()); }
  function noteFail(email) { const s = lockState(email); s.n += 1; if (s.n >= 5) s.until = Date.now() + Math.min(30, 2 ** (s.n - 5)) * 60000; setLock(email, s); }

  const friendly = (e) => {
    const m = String((e && (e.message || e.error_description)) || e || 'Something went wrong');
    if (/invalid login/i.test(m)) return 'Email or password is wrong.';
    if (/email not confirmed/i.test(m)) return 'Please confirm your email first. Check your inbox for the link.';
    if (/rate limit|too many/i.test(m)) return 'Too many tries. Please wait a few minutes.';
    if (/already registered/i.test(m)) return 'This email already has an account. Sign in instead.';
    if (/banned/i.test(m)) return 'This account is suspended.';
    if (/closed/i.test(m)) return 'Sign-ups are closed right now.';
    return m.slice(0, 160);
  };

  const Acct = {
    ready, client: sb, normPhone, pwIssue, EMAIL, NAME,
    async signUp({ email, password, phone, name, adult, terms }) {
      if (!ready) throw new Error('Accounts open soon.');
      email = String(email || '').trim().toLowerCase();
      if (!EMAIL.test(email)) throw new Error('Enter a valid email.');
      const ph = normPhone(phone); if (!ph) throw new Error('Enter a valid phone number, like 98765 43210.');
      name = String(name || '').trim(); if (!NAME.test(name)) throw new Error('Name: 2–24 letters or numbers.');
      const pi = pwIssue(password); if (pi) throw new Error(pi);
      if (!adult) throw new Error('You must be 18 or older.');
      if (!terms) throw new Error('Please accept the Terms and Privacy Policy.');
      const { data, error } = await sb.auth.signUp({ email, password, options: {
        emailRedirectTo: (window.SOBOT_CFG || {}).siteUrl || location.origin + location.pathname,
        data: { phone: ph, display_name: name, accepted_terms: 'true' } } });
      if (error) throw new Error(friendly(error));
      return { needsConfirm: !data.session, user: data.user };
    },
    async signIn(email, password) {
      if (!ready) throw new Error('Accounts open soon.');
      email = String(email || '').trim().toLowerCase();
      if (!EMAIL.test(email)) throw new Error('Enter a valid email.');
      const wait = lockedFor(email);
      if (wait) throw new Error('Too many wrong tries. Try again in ' + Math.ceil(wait / 60000) + ' min.');
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) { if (/invalid login/i.test(error.message || '')) noteFail(email); throw new Error(friendly(error)); }
      setLock(email, null);
      sb.rpc('log_event', { p_action: 'sign_in' }).then(() => {}, () => {});
      return data.session;
    },
    async resend(email) { if (!ready) return; const { error } = await sb.auth.resend({ type: 'signup', email: String(email || '').trim().toLowerCase() }); if (error) throw new Error(friendly(error)); },
    async reset(email) {
      if (!ready) throw new Error('Accounts open soon.');
      const { error } = await sb.auth.resetPasswordForEmail(String(email || '').trim().toLowerCase(), { redirectTo: (window.SOBOT_CFG || {}).siteUrl });
      if (error) throw new Error(friendly(error));
    },
    async session() { if (!ready) return null; const { data } = await sb.auth.getSession(); return data.session; },
    async signOut() { if (!ready) return; try { await sb.rpc('log_event', { p_action: 'sign_out' }); } catch (e) {} await sb.auth.signOut(); },
    async me() { const { data, error } = await sb.rpc('me'); if (error) throw new Error(friendly(error)); return data; },
    async memberKey() { const { data, error } = await sb.rpc('member_feed_key'); if (error) return null; return data || null; },
    async updateProfile(name, phone) {
      name = String(name || '').trim(); if (name && !NAME.test(name)) throw new Error('Name: 2–24 letters or numbers.');
      const ph = phone ? normPhone(phone) : null; if (phone && !ph) throw new Error('Enter a valid phone number.');
      const { error } = await sb.rpc('update_my_profile', { p_display_name: name || null, p_phone: ph }); if (error) throw new Error(friendly(error));
    },
    async syncPlay(st) { if (!ready || !st) return; try { await sb.rpc('sync_play', { p_coins: Math.max(0, Math.floor(st.coins || 0)), p_xp: Math.floor(st.xp || 0), p_level: Math.floor(st.level || 1) }); } catch (e) {} },
    async claimAdjust() { try { const { data } = await sb.rpc('claim_coin_adjust'); return Number(data) || 0; } catch (e) { return 0; } },
    async leaderboard() { if (!ready) return []; try { const { data } = await sb.rpc('get_leaderboard'); return data || []; } catch (e) { return []; } },
    async announcements() { if (!ready) return []; try { const { data } = await sb.from('announcements').select('id,title,body,created_at').eq('active', true).order('created_at', { ascending: false }).limit(3); return data || []; } catch (e) { return []; } },
    async requestDelete() { const { error } = await sb.rpc('request_account_deletion'); if (error) throw new Error(friendly(error)); },
    friendly
  };
  window.Acct = Object.freeze(Acct);
})();
