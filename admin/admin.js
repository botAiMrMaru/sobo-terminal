/* SOBO ADMIN TERMINAL. Admin power is checked by the database (admins table + 2FA aal2), never by this page.
   This page holds no secrets: only the public anon key from ../config.js. */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const CFG = (window.SOBOT_CFG || {}).supabase || {};
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (n) => Number(n || 0).toLocaleString('en-IN');
  const ist = (t) => t ? new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '—';
  const msg = (t, err) => { const m = $('#msg'); m.textContent = t || ''; m.classList.toggle('err', !!err); };
  const toast = (t) => { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2600); };
  if (window.top !== window.self) { document.body.textContent = ''; return; }
  if (!CFG.url || !CFG.anonKey || !window.supabase) { msg('Accounts backend is not connected yet. Add the Supabase URL and anon key to config.js.', true); $('#f-login button').disabled = true; return; }
  const sb = window.supabase.createClient(CFG.url, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'sobo-admin-auth' } });

  const LAST = 'sobo-admin-last-email';
  const lastEmail = () => { try { return localStorage.getItem(LAST) || ''; } catch (e) { return ''; } };
  const rememberEmail = (e) => { try { if (e) localStorage.setItem(LAST, e); } catch (x) {} };
  const explain = (e) => {
    const m = String((e && (e.message || e.error_description || e.code)) || e || 'Something went wrong');
    if (/failed to fetch|networkerror|offline/i.test(m) || (typeof navigator !== 'undefined' && navigator.onLine === false))
      return 'You appear to be offline. Check your connection and try again.';
    if (/invalid login|invalid_credentials|wrong/i.test(m)) return 'That email or password is wrong. Try the password again. A reset email is not needed if you remember it.';
    if (/rate limit|too many/i.test(m)) return 'The free email service has paused. Sign in with your password — you do not need to wait for an email.';
    if (/invalid|expired|code did not/i.test(m) && /code|token|otp|mfa|factor/i.test(m)) return 'That 6-digit code did not work. Open your authenticator app and type the latest code.';
    return m.slice(0, 180);
  };
  const peek = $('#a-peek'), pass = $('#a-pass');
  if (peek && pass) peek.addEventListener('click', () => { const on = pass.type === 'password'; pass.type = on ? 'text' : 'password'; peek.textContent = on ? 'Hide' : 'Show'; peek.setAttribute('aria-pressed', on ? 'true' : 'false'); peek.setAttribute('aria-label', on ? 'Hide password' : 'Show password'); });
  const saved = lastEmail(); if (saved && $('#a-email') && !$('#a-email').value) $('#a-email').value = saved;

  let factorId = null, page = 0; const PAGE = 50; let lastAct = Date.now();
  const IDLE = 15 * 60 * 1000;
  ['pointerdown', 'keydown'].forEach(e => addEventListener(e, () => { lastAct = Date.now(); }, { passive: true }));
  setInterval(() => { if (!$('#app').classList.contains('hidden') && Date.now() - lastAct > IDLE) signOut('Signed out after 15 minutes idle.'); }, 15000);

  /* login lockout on this device (Supabase also rate-limits per IP) */
  const LK = 'sobo-admin-lock';
  const lk = () => { try { return JSON.parse(localStorage.getItem(LK) || '{"n":0,"until":0}'); } catch (e) { return { n: 0, until: 0 }; } };
  const setLk = (o) => { try { localStorage.setItem(LK, JSON.stringify(o)); } catch (e) {} };

  async function signOut(t) { try { await sb.rpc('log_event', { p_action: 'sign_out' }); } catch (e) {} await sb.auth.signOut(); $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); $('#mfa').classList.add('hidden'); $('#f-login').classList.remove('hidden'); msg(t || 'Signed out.'); }

  async function afterPassword() {
    const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.currentLevel === 'aal2') return enter();
    const { data: f } = await sb.auth.mfa.listFactors();
    const totp = ((f && f.totp) || []).find(x => x.status === 'verified');
    $('#f-login').classList.add('hidden'); $('#mfa').classList.remove('hidden');
    if (totp) { factorId = totp.id; $('#mfa-help').textContent = 'Enter the 6-digit code from your authenticator app.'; }
    else {
      // first time: only listed admins should enrol; the database still enforces it
      const { data: listed } = await sb.rpc('is_admin_listed');
      if (!listed) { await signOut(''); msg('This account is not an admin.', true); return; }
      const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'SOBO Admin ' + new Date().toISOString().slice(0, 10) });
      if (error) { msg(error.message, true); return; }
      factorId = data.id; $('#mfa-qr').src = data.totp.qr_code; $('#mfa-qr').classList.remove('hidden');
      $('#mfa-secret').textContent = data.totp.secret; $('#mfa-secret').classList.remove('hidden');
      $('#mfa-help').textContent = 'Set up 2-step sign-in: scan this QR code with Google Authenticator, Microsoft Authenticator or Authy, then type the 6-digit code.';
    }
    const c = $('#a-code'); if (c) { c.value = ''; c.setAttribute('autocomplete', 'one-time-code'); c.focus(); }
  }
  async function enter() {
    const { data: ok, error } = await sb.rpc('is_admin');
    if (error || !ok) { await signOut(''); msg('Not an admin, or 2-step sign-in missing.', true); return; }
    const { data: u } = await sb.auth.getUser();
    $('#who').textContent = (u && u.user && u.user.email) || '';
    $('#login').classList.add('hidden'); $('#app').classList.remove('hidden'); $('#mfa-secret').textContent = ''; $('#mfa-qr').removeAttribute('src');
    lastAct = Date.now(); tab('stats');
  }

  let loginBusy = false;
  $('#f-login').addEventListener('submit', async (e) => {
    e.preventDefault(); if (loginBusy) return; const l = lk();
    if (l.until > Date.now()) { msg('Locked. Try again in ' + Math.ceil((l.until - Date.now()) / 60000) + ' min.', true); return; }
    const email = $('#a-email').value.trim().toLowerCase(), password = $('#a-pass').value;
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) || !password) { msg('Enter email and password.', true); return; }
    loginBusy = true; const btn = $('#f-login button[type="submit"]'); if (btn) btn.disabled = true;
    msg('Signing in…');
    const { error } = await sb.auth.signInWithPassword({ email, password }); $('#a-pass').value = '';
    if (error) { l.n += 1; if (l.n >= 3) l.until = Date.now() + Math.min(60, 5 * 2 ** (l.n - 3)) * 60000; setLk(l); msg(explain(error), true); loginBusy = false; if (btn) btn.disabled = false; return; }
    rememberEmail(email); setLk({ n: 0, until: 0 }); sb.rpc('log_event', { p_action: 'sign_in' }).then(() => {}, () => {}); msg(''); loginBusy = false; if (btn) btn.disabled = false; afterPassword();
  });
  $('#f-mfa').addEventListener('submit', async (e) => {
    e.preventDefault(); if (loginBusy) return; const code = $('#a-code').value.replace(/\D/g, '');
    if (!/^\d{6}$/.test(code)) { msg('Enter the 6-digit code from your authenticator app.', true); return; }
    loginBusy = true; const btn = $('#f-mfa button[type="submit"]'); if (btn) btn.disabled = true;
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code }); $('#a-code').value = '';
    if (error) { const l = lk(); l.n += 1; if (l.n >= 5) l.until = Date.now() + 15 * 60000; setLk(l); msg(explain(error) || 'That code did not work. Try the latest 6-digit code.', true); loginBusy = false; if (btn) btn.disabled = false; $('#a-code').focus(); return; }
    setLk({ n: 0, until: 0 }); msg(''); loginBusy = false; if (btn) btn.disabled = false; enter();
  });
  const codeInp = $('#a-code');
  if (codeInp) codeInp.addEventListener('input', () => { codeInp.value = codeInp.value.replace(/\D/g, '').slice(0, 6); if (codeInp.value.length === 6) $('#f-mfa').requestSubmit(); });
  $('#out').addEventListener('click', () => signOut());

  function tab(t) {
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    $$('[data-pane]').forEach(p => p.classList.toggle('hidden', p.dataset.pane !== t));
    ({ stats, users: loadUsers, annc: loadAnnc, audit: loadAudit, settings: loadSettings })[t]();
  }
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) tab(b.dataset.tab); });
  const fail = (error) => { toast(error.message || 'Failed'); if (/admin only/i.test(error.message || '')) signOut('Session lost admin rights. Sign in again.'); };

  async function stats() {
    const { data, error } = await sb.rpc('admin_stats'); if (error) return fail(error);
    const k = [['Total users', data.total], ['New today', data.today], ['New 7 days', data.d7], ['New 30 days', data.d30], ['Active 7 days', data.active7], ['Email verified', data.confirmed],
      ['Phones saved', data.phones], ['Phones verified', data.phones_verified], ['Suspended', data.suspended], ['Delete requests', data.delete_requests], ['Coins in play', data.coins_total]];
    $('#kpis').innerHTML = k.map(([l, v]) => `<div class="kpi"><div class="l">${esc(l)}</div><div class="v">${nf(v)}</div></div>`).join('');
    const days = data.by_day || []; const max = Math.max(1, ...days.map(d => d.n)); const ch = $('#chart'); ch.innerHTML = '';
    if (!days.length) { ch.textContent = 'No sign-ups yet.'; return; }
    days.forEach(d => { const i = document.createElement('i'); i.style.height = Math.max(4, d.n / max * 100) + '%'; i.title = d.d + ': ' + d.n; ch.appendChild(i); });
  }
  async function loadUsers() {
    const q = $('#q').value.trim().slice(0, 80);
    const { data, error } = await sb.rpc('admin_list_users', { p_q: q, p_limit: PAGE, p_offset: page * PAGE }); if (error) return fail(error);
    $('#page').textContent = 'Page ' + (page + 1) + (data.length < PAGE ? ' · end' : '');
    $('#users').innerHTML = data.map(u => `<tr data-id="${esc(u.id)}" data-email="${esc(u.email)}" data-coins="${esc(u.coins)}">
      <td><b>${esc(u.display_name || '—')}</b>${u.is_admin ? ' <span class="ok">admin</span>' : ''}<small>${esc(u.email)} ${u.email_confirmed ? '<span class="ok">✓</span>' : '<span class="bad">unverified</span>'}</small></td>
      <td>${esc(u.phone || '—')}<small>${u.phone ? (u.phone_verified ? '<span class="ok">verified</span>' : 'unverified') : ''}</small></td>
      <td class="${u.status === 'active' ? 'ok' : 'bad'}">${esc(u.status)}${u.delete_requested ? '<small class="bad">delete requested</small>' : ''}</td>
      <td>${nf(u.coins)}</td><td>${esc(u.level)}</td><td>${ist(u.created_at)}</td><td>${ist(u.last_seen)}</td>
      <td><div class="acts">${u.is_admin ? '' : `<button class="sm" data-act="${u.status === 'active' ? 'suspend' : 'activate'}">${u.status === 'active' ? 'Suspend' : 'Unsuspend'}</button>`}
        <button class="sm" data-act="coins">Coins</button>${u.phone ? `<button class="sm" data-act="phone">${u.phone_verified ? 'Unverify phone' : 'Mark phone verified'}</button>` : ''}
        ${u.is_admin ? '' : '<button class="sm danger" data-act="delete">Delete</button>'}</div></td></tr>`).join('') || '<tr><td colspan="8" class="mu">No users found.</td></tr>';
  }
  $('#f-search').addEventListener('submit', (e) => { e.preventDefault(); page = 0; loadUsers(); });
  $('#prev').addEventListener('click', () => { if (page > 0) { page--; loadUsers(); } });
  $('#next').addEventListener('click', () => { page++; loadUsers(); });
  $('#users').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return; const tr = b.closest('tr'); const id = tr.dataset.id, email = tr.dataset.email; let r;
    if (b.dataset.act === 'suspend' || b.dataset.act === 'activate') {
      if (!confirm((b.dataset.act === 'suspend' ? 'Suspend ' : 'Unsuspend ') + email + '?')) return;
      r = await sb.rpc('admin_set_status', { p_user: id, p_status: b.dataset.act === 'suspend' ? 'suspended' : 'active' });
    } else if (b.dataset.act === 'coins') {
      const v = prompt('Set Sobo Coins balance for ' + email + ' (play money, 0–100,000,000):', tr.dataset.coins); if (v == null) return;
      const n = Number(String(v).replace(/[, ]/g, '')); if (!Number.isInteger(n) || n < 0 || n > 1e8) { toast('Enter a whole number 0–100,000,000'); return; }
      const why = prompt('Reason (for the audit log):', 'support') || '';
      r = await sb.rpc('admin_set_coins', { p_user: id, p_coins: n, p_reason: why.slice(0, 120) });
    } else if (b.dataset.act === 'phone') {
      r = await sb.rpc('admin_set_phone_verified', { p_user: id, p_verified: /Mark/.test(b.textContent) });
    } else if (b.dataset.act === 'delete') {
      const c = prompt('This permanently deletes the account and its data.\nType the user email to confirm:'); if (!c) return;
      r = await sb.rpc('admin_delete_user', { p_user: id, p_confirm: c.trim() });
    }
    if (r && r.error) return fail(r.error); toast('Done.'); loadUsers();
  });
  async function loadAnnc() {
    const { data, error } = await sb.from('announcements').select('id,title,body,active,created_at').order('created_at', { ascending: false }).limit(50); if (error) return fail(error);
    $('#anncs').innerHTML = data.map(a => `<div class="an" data-id="${esc(a.id)}"><div><b>${esc(a.title)}</b><p>${esc(a.body)}</p><small class="mu">${ist(a.created_at)} · ${a.active ? '<span class="ok">live</span>' : 'hidden'}</small></div>
      <button class="sm" data-toggle="${a.active ? '0' : '1'}">${a.active ? 'Hide' : 'Show'}</button></div>`).join('') || '<p class="sub">No announcements yet.</p>';
  }
  $('#f-annc').addEventListener('submit', async (e) => {
    e.preventDefault(); const t = $('#an-title').value.trim(), b = $('#an-body').value.trim();
    if (t.length < 2 || t.length > 80 || b.length < 2 || b.length > 600) { toast('Title 2–80 and message 2–600 characters.'); return; }
    const { error } = await sb.rpc('admin_post_announcement', { p_title: t, p_body: b }); if (error) return fail(error);
    $('#an-title').value = ''; $('#an-body').value = ''; toast('Posted.'); loadAnnc();
  });
  $('#anncs').addEventListener('click', async (e) => { const b = e.target.closest('[data-toggle]'); if (!b) return;
    const { error } = await sb.rpc('admin_toggle_announcement', { p_id: Number(b.closest('.an').dataset.id), p_active: b.dataset.toggle === '1' }); if (error) return fail(error); loadAnnc(); });
  async function loadAudit() {
    const { data, error } = await sb.from('audit_log').select('at,action,actor,target,detail').order('at', { ascending: false }).limit(200); if (error) return fail(error);
    const short = (x) => x ? String(x).slice(0, 8) : '—';
    $('#audit').innerHTML = data.map(a => `<tr><td>${ist(a.at)}</td><td>${esc(a.action)}</td><td class="mu">${esc(short(a.actor))}</td><td class="mu">${esc(short(a.target))}</td><td class="mu">${esc(JSON.stringify(a.detail || {})).slice(0, 160)}</td></tr>`).join('') || '<tr><td colspan="5" class="mu">Empty.</td></tr>';
  }
  async function loadSettings() {
    const { data, error } = await sb.rpc('admin_settings'); if (error) return fail(error);
    $('#keystate').innerHTML = data.member_key_set ? '<span class="ok">A member key is set.</span> Last change ' + ist(data.updated_at) : '<span class="bad">No member key yet</span> — signed-in users get the free preview only.';
    $('#s-free').checked = !!data.free_launch; $('#s-open').checked = !!data.signups_open;
  }
  $('#f-key').addEventListener('submit', async (e) => { e.preventDefault(); const k = $('#mkey').value.trim();
    if (k.length < 8) { toast('That key looks too short.'); return; }
    const { error } = await sb.rpc('admin_update_settings', { p_member_key: k, p_free_launch: null, p_signups_open: null }); $('#mkey').value = ''; if (error) return fail(error); toast('Member key saved.'); loadSettings(); });
  $('#clearkey').addEventListener('click', async () => { if (!confirm('Remove the member key? Signed-in users fall back to the preview.')) return;
    const { error } = await sb.rpc('admin_update_settings', { p_member_key: '', p_free_launch: null, p_signups_open: null }); if (error) return fail(error); toast('Removed.'); loadSettings(); });
  $('#savesw').addEventListener('click', async () => {
    const { error } = await sb.rpc('admin_update_settings', { p_member_key: null, p_free_launch: $('#s-free').checked, p_signups_open: $('#s-open').checked }); if (error) return fail(error); toast('Saved.'); loadSettings(); });

  sb.auth.getSession().then(({ data }) => { if (data.session) afterPassword(); });
})();
