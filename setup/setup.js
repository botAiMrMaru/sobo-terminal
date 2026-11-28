/* Phone setup page for the SOBO TERMINAL database. No secrets here. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const TOTAL = (window.SETUP && SETUP.total) || 8;
  const SITE = (window.SETUP && SETUP.siteUrl) || 'https://botaimrmaru.github.io/sobo-terminal/';
  const HOW = 'Tap Copy → in Supabase SQL Editor tap New query, clear the box, paste → Run → should say Success → next part';

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(() => true).catch(() => fallback(text));
    }
    return Promise.resolve(fallback(text));
  }
  function fallback(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
    document.body.appendChild(ta);
    ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }
  function flash(btn, ok) {
    const prev = btn.textContent;
    btn.classList.toggle('ok', !!ok);
    btn.textContent = ok ? 'Copied' : 'Copy did not work — long-press the box below and tap Copy';
    setTimeout(() => { btn.classList.remove('ok'); btn.textContent = prev; }, ok ? 2000 : 4000);
  }

  function cardHtml(p) {
    return `<article class="card" data-part="${p.part}" id="part-${p.part}">
      <span class="num">Part ${p.part} of ${TOTAL}</span>
      <span class="status" data-st>—</span>
      <h2>${esc(p.title)}</h2>
      <p class="blurb">${esc(p.blurb)}</p>
      <p class="how">${esc(HOW)}</p>
      <button type="button" class="copy" data-copy="${p.part}">Copy part ${p.part}</button>
      <p class="meta">${p.lines} lines · short enough for your phone</p>
      <textarea class="sql" readonly rows="4" aria-label="Part ${p.part} text">${esc(p.sql)}</textarea>
    </article>`;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  const final = `<article class="card final" id="part-url">
    <span class="num">Last step</span>
    <h2>Tell Supabase the website address</h2>
    <ol class="steps">
      <li>Open the Supabase website (the same project you already made).</li>
      <li>Tap the menu, then <b>Authentication</b>, then <b>URL Configuration</b>.</li>
      <li>In <b>Site URL</b>, put this exact address:</li>
    </ol>
    <div class="urlbox" id="site-url">${esc(SITE)}</div>
    <button type="button" class="copy" data-copy-url>Copy the address</button>
    <ol class="steps" start="4">
      <li>In <b>Redirect URLs</b>, add the same address, then tap Save.</li>
      <li>Open <a href="${esc(SITE)}">${esc(SITE)}</a>, tap Create account, then open your email and tap the confirm link.</li>
      <li>Message Chief and say the 8 parts are done and you have confirmed your email.</li>
    </ol>
  </article>`;

  const main = $('#cards');
  main.innerHTML = (SETUP.parts || []).map(cardHtml).join('') + final;

  main.addEventListener('click', async (e) => {
    const urlBtn = e.target.closest('[data-copy-url]');
    if (urlBtn) { flash(urlBtn, await copyText(SITE)); return; }
    const btn = e.target.closest('[data-copy]');
    if (!btn) return;
    const n = Number(btn.dataset.copy);
    const p = SETUP.parts.find(x => x.part === n);
    if (!p) return;
    flash(btn, await copyText(p.sql));
  });

  function cfg() {
    const s = (window.SOBOT_CFG && SOBOT_CFG.supabase) || {};
    return { url: s.url || '', key: s.anonKey || '' };
  }
  let checking = false;
  async function api(path, { method = 'GET', body } = {}) {
    const { url, key } = cfg();
    if (!url || !key) throw new Error('This page is not connected to the project yet.');
    const r = await fetch(url + path, {
      method, headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12000)
    });
    const text = await r.text();
    let json = null; try { json = text ? JSON.parse(text) : null; } catch (e) {}
    return { status: r.status, json, text, code: json && json.code };
  }
  function present(res) { return res.status !== 404 && res.code !== 'PGRST205' && res.code !== 'PGRST202'; }

  async function check() {
    if (checking) return;
    checking = true;
    const msg = $('#check-msg');
    msg.className = 'wait'; msg.textContent = 'Checking…';
    $$stat().forEach(el => { el.closest('.card').classList.remove('done', 'now', 'wait'); el.textContent = '—'; });
    try {
      let applied = [];
      const prog = await api('/rest/v1/rpc/setup_progress', { method: 'POST', body: {} });
      if (prog.status === 200 && prog.json && Array.isArray(prog.json.applied)) {
        applied = prog.json.applied.map(x => x.part);
      } else {
        const rows = await api('/rest/v1/setup_parts?select=part,name,applied_at&order=part');
        if (rows.status === 200 && Array.isArray(rows.json)) applied = rows.json.map(x => x.part);
        else applied = await infer();
      }
      applied = [...new Set(applied)].sort((a, b) => a - b);
      const missing = [];
      for (let i = 1; i <= TOTAL; i++) {
        const card = document.querySelector('[data-part="' + i + '"]');
        const st = card.querySelector('[data-st]');
        if (applied.includes(i)) { card.classList.add('done'); st.textContent = 'Done'; }
        else { missing.push(i); st.textContent = 'Not yet'; }
      }
      const next = missing[0];
      if (next) {
        const card = document.querySelector('[data-part="' + next + '"]');
        card.classList.add('now'); card.querySelector('[data-st]').textContent = 'Do this next';
        missing.slice(1).forEach(i => document.querySelector('[data-part="' + i + '"]').classList.add('wait'));
        card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      if (applied.length === TOTAL) {
        msg.className = 'ok';
        msg.textContent = 'All 8 parts are in. Now do the last step: set the website address in Supabase (the card at the bottom).';
        $('#part-url').classList.add('now');
        $('#part-url').scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (!applied.length) {
        msg.className = 'bad';
        msg.textContent = 'No parts are in yet. Start with Part 1 of 8.';
      } else {
        msg.className = 'ok';
        msg.textContent = applied.length + ' of ' + TOTAL + ' parts are in. Do Part ' + next + ' next.';
      }
    } catch (e) {
      msg.className = 'bad';
      const m = e.name === 'TimeoutError' || e.name === 'AbortError' ? 'The check timed out. You can still run the parts in order.' : (e.message || 'Could not check right now. You can still run the parts in order.');
      msg.textContent = m;
    } finally { checking = false; }
  }
  function $$stat() { return [...document.querySelectorAll('[data-st]')]; }

  /* Fallback if setup_progress is missing (an older / partial run). */
  async function infer() {
    const found = [];
    const t = await api('/rest/v1/profiles?select=id&limit=1');
    if (present(t)) found.push(1);
    const a = await api('/rest/v1/rpc/is_admin_listed', { method: 'POST', body: {} });
    if (present(a)) found.push(2);
    const p3 = await api('/rest/v1/announcements?select=id&limit=1');
    if (present(p3) && found.includes(2)) found.push(3); // policy alone is hard to see; table already from part 1
    const me = await api('/rest/v1/rpc/me', { method: 'POST', body: {} });
    if (present(me)) found.push(4);
    const ps = await api('/rest/v1/rpc/public_settings', { method: 'POST', body: {} });
    if (present(ps)) found.push(5);
    const st = await api('/rest/v1/rpc/admin_stats', { method: 'POST', body: {} });
    if (present(st)) found.push(6);
    const tg = await api('/rest/v1/rpc/admin_toggle_announcement', { method: 'POST', body: { p_id: 0, p_active: false } });
    if (present(tg)) found.push(7);
    // Part 8 (grants): public_settings returns 200 for the anonymous key only after grants
    if (ps.status === 200) found.push(8);
    return found;
  }

  $('#check').addEventListener('click', check);
  // auto-check once if the project is configured
  if (cfg().url && cfg().key) setTimeout(check, 400);
})();
