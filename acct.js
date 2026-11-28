/* SOBO TERMINAL accounts: email + password (instant register, no email wait), optional email link, optional Google.
   Passwords are hashed by Supabase. This file holds no secrets; the anon key is public by design and RLS guards the data. */
(() => {
  'use strict';
  const CFG = (window.SOBOT_CFG || {}).supabase || {};
  const ready = !!(CFG.url && CFG.anonKey && window.supabase && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(CFG.url));
  const sb = ready ? window.supabase.createClient(CFG.url, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'sobo-terminal-auth' } }) : null;
  const siteUrl = () => (window.SOBOT_CFG || {}).siteUrl || (location.origin + location.pathname);
  const LAST = 'sobo-last-email';

  const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
  const NAME = /^[A-Za-z0-9 ._-]{2,24}$/;
  function normPhone(p) {
    let s = String(p || '').replace(/[^\d+]/g, '');
    if (/^\d{10}$/.test(s)) s = '+91' + s;
    if (/^91\d{10}$/.test(s)) s = '+' + s;
    return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
  }
  function pwIssue(pw) {
    if (!pw || pw.length < 10) return 'Password needs at least 10 characters.';
    if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use letters and numbers in the password.';
    if (/^(.)\1+$/.test(pw) || /password|123456|qwerty/i.test(pw)) return 'That password is too easy to guess.';
    return '';
  }
  function rememberEmail(email) { try { if (email) localStorage.setItem(LAST, String(email).trim().toLowerCase()); } catch (e) {} }
  function lastEmail() { try { return localStorage.getItem(LAST) || ''; } catch (e) { return ''; } }
  function isOffline() { return typeof navigator !== 'undefined' && navigator.onLine === false; }

  /* Client-side lockout (the server also rate-limits per IP): 5 misses -> 1 min, doubling up to 30 min. */
  const LK = 'sobo-acct-lock';
  function lockState(email) { try { const o = JSON.parse(localStorage.getItem(LK) || '{}'); return o[email] || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } }
  function setLock(email, v) { try { const o = JSON.parse(localStorage.getItem(LK) || '{}'); if (v) o[email] = v; else delete o[email]; localStorage.setItem(LK, JSON.stringify(o)); } catch (e) {} }
  function lockedFor(email) { const s = lockState(email); return Math.max(0, s.until - Date.now()); }
  function noteFail(email) { const s = lockState(email); s.n += 1; if (s.n >= 5) s.until = Date.now() + Math.min(30, 2 ** (s.n - 5)) * 60000; setLock(email, s); }

  const explain = (e) => {
    if (isOffline() || /failed to fetch|networkerror|load failed|err_internet|offline/i.test(String((e && (e.message || e)) || ''))) {
      return { text: 'You appear to be offline. Check your connection and try again.', action: 'retry', code: 'offline' };
    }
    const raw = String((e && (e.message || e.error_description || e.code)) || e || 'Something went wrong');
    const m = raw + ' ' + String((e && e.code) || '');
    if (/already_registered|already registered|email_exists|user already/i.test(m))
      return { text: 'This email already has an account. Sign in with your password — you do not need to wait for an email.', action: 'signin', code: 'exists' };
    if (/invalid login|invalid_credentials|invalid email or password|wrong (email or )?password/i.test(m))
      return { text: 'That email or password is wrong. Try the password again. A reset email only works after the free mailer pause ends (about an hour).', action: 'reset', code: 'badpw' };
    if (/email not confirmed|email_not_confirmed/i.test(m))
      return { text: 'This account still needs a one-time email confirmation. If you already confirmed it, sign in with your password. To resend the link, tap below — or wait if the mailer is busy.', action: 'resend', code: 'unconfirmed' };
    if (/rate limit|too many|over_email_send_rate_limit|429|email rate/i.test(m))
      return { text: 'The free email service has paused after too many tries (usually about an hour). You can still sign in with your password right now — no need to wait. Reset emails and sign-in links must wait until the pause ends.', action: 'signin', code: 'ratelimit' };
    if (/unsupported provider|provider is not enabled|validation_failed/i.test(m) && /google|provider/i.test(m))
      return { text: 'Google sign-in is not switched on yet. Use your email and password — that works immediately.', action: 'signin', code: 'google_off' };
    if (/signups are closed|sign-ups are closed|closed right now/i.test(m))
      return { text: 'Sign-ups are closed right now.', action: '', code: 'closed' };
    if (/banned|suspended/i.test(m))
      return { text: 'This account is suspended.', action: '', code: 'banned' };
    if (/otp|token|invalid code|expired/i.test(m) && /code|otp|token|verify/i.test(m))
      return { text: 'That code did not work or has expired. Try the latest code, or sign in with your password instead.', action: 'signin', code: 'badotp' };
    if (/user not found|unable to (confirm|validate)|signup_disabled/i.test(m))
      return { text: 'No account was found for that email. Create an account — it opens immediately, with no email wait.', action: 'signup', code: 'missing' };
    return { text: raw.slice(0, 180), action: '', code: 'other' };
  };
  const friendly = (e) => explain(e).text;

  async function emailRegistered(email) {
    if (!ready) return null;
    email = String(email || '').trim().toLowerCase();
    if (!EMAIL.test(email)) return null;
    try {
      const { data, error } = await sb.rpc('email_registered', { p_email: email });
      if (error) return null;
      return !!data;
    } catch (e) { return null; }
  }

  const Acct = {
    ready, client: sb, normPhone, pwIssue, EMAIL, NAME, rememberEmail, lastEmail, isOffline, explain, friendly,
    async emailRegistered(email) { return emailRegistered(email); },
    async signUp({ email, password, phone, name, adult, terms }) {
      if (!ready) throw new Error('Accounts open soon.');
      if (isOffline()) throw new Error(friendly({ message: 'offline' }));
      email = String(email || '').trim().toLowerCase();
      if (!EMAIL.test(email)) throw new Error('Enter a valid email.');
      const ph = normPhone(phone); if (!ph) throw new Error('Enter a valid phone number, like 98765 43210.');
      name = String(name || '').trim(); if (!NAME.test(name)) throw new Error('Name: 2–24 letters or numbers.');
      const pi = pwIssue(password); if (pi) throw new Error(pi);
      if (!adult) throw new Error('You must be 18 or older.');
      if (!terms) throw new Error('Please accept the Terms and Privacy Policy.');
      const exists = await emailRegistered(email);
      if (exists === true) { rememberEmail(email); return { alreadyRegistered: true, email }; }
      const res = await fetch(CFG.url + '/functions/v1/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': CFG.anonKey, 'Authorization': 'Bearer ' + CFG.anonKey },
        body: JSON.stringify({ email, password, phone: ph, name, adult: true, terms: true })
      });
      let body = {};
      try { body = await res.json(); } catch (e) {}
      if (body && body.code === 'already_registered') { rememberEmail(email); return { alreadyRegistered: true, email }; }
      if (!res.ok || body.ok === false) throw new Error(friendly({ message: body.message || body.code || 'Could not create the account.', code: body.code }));
      rememberEmail(email);
      const session = await this.signIn(email, password);
      return { needsConfirm: false, session };
    },
    async signIn(email, password) {
      if (!ready) throw new Error('Accounts open soon.');
      if (isOffline()) throw new Error(friendly({ message: 'offline' }));
      email = String(email || '').trim().toLowerCase();
      if (!EMAIL.test(email)) throw new Error('Enter a valid email.');
      if (!password) throw new Error('Enter your password.');
      const wait = lockedFor(email);
      if (wait) throw new Error('Too many wrong tries. Try again in ' + Math.ceil(wait / 60000) + ' min, or use your password carefully — a reset email must wait if the mailer is paused.');
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) { if (/invalid login/i.test(error.message || '')) noteFail(email); throw new Error(friendly(error)); }
      setLock(email, null);
      rememberEmail(email);
      sb.rpc('log_event', { p_action: 'sign_in' }).then(() => {}, () => {});
      return data.session;
    },
    async sendSignInLink(email) {
      if (!ready) throw new Error('Accounts open soon.');
      if (isOffline()) throw new Error(friendly({ message: 'offline' }));
      email = String(email || '').trim().toLowerCase();
      if (!EMAIL.test(email)) throw new Error('Enter a valid email first.');
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: siteUrl() } });
      if (error) throw new Error(friendly(error));
      rememberEmail(email);
    },
    async verifyEmailOtp(email, token) {
      if (!ready) throw new Error('Accounts open soon.');
      if (isOffline()) throw new Error(friendly({ message: 'offline' }));
      email = String(email || '').trim().toLowerCase();
      token = String(token || '').replace(/\D/g, '');
      if (!EMAIL.test(email)) throw new Error('Enter a valid email first.');
      if (!/^\d{6,8}$/.test(token)) throw new Error('Enter the 6-digit code from the email.');
      const { data, error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
      if (error) throw new Error(friendly(error));
      setLock(email, null);
      rememberEmail(email);
      sb.rpc('log_event', { p_action: 'sign_in' }).then(() => {}, () => {});
      return data.session;
    },
    async signInWithGoogle() {
      if (!ready) throw new Error('Accounts open soon.');
      if (isOffline()) throw new Error(friendly({ message: 'offline' }));
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: siteUrl(), queryParams: { prompt: 'select_account', access_type: 'online' } }
      });
      if (error) throw new Error(friendly(error));
    },
    async resend(email) {
      if (!ready) return;
      if (isOffline()) throw new Error(friendly({ message: 'offline' }));
      const { error } = await sb.auth.resend({ type: 'signup', email: String(email || '').trim().toLowerCase() });
      if (error) throw new Error(friendly(error));
    },
    async reset(email) {
      if (!ready) throw new Error('Accounts open soon.');
      if (isOffline()) throw new Error(friendly({ message: 'offline' }));
      email = String(email || '').trim().toLowerCase();
      if (!EMAIL.test(email)) throw new Error('Enter your email first, then tap Forgot password.');
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: siteUrl() });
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
    async requestDelete() { const { error } = await sb.rpc('request_account_deletion'); if (error) throw new Error(friendly(error)); }
  };
  window.Acct = Object.freeze(Acct);
})();
