/* Sobo Coins hub: daily streak ladder, spin wheel, levels, achievements, weekly missions, global board, WhatsApp invites.
   PLAY MONEY ONLY: coins cannot be bought, cashed out, transferred or exchanged for prizes. */
(() => {
  'use strict';
  const LADDER = [100, 150, 200, 300, 400, 600, 1000];
  const WHEEL = [50, 250, 100, 1000, 150, 500, 75, 2500];
  const WEIGHT = [20, 10, 18, 4, 16, 7, 22, 1];
  const ACH = [
    { id: 'first_spin', t: 'Lucky Wheel', d: 'Spin the daily wheel', r: 100 },
    { id: 'streak3', t: 'Regular', d: '3-day bonus streak', r: 200 },
    { id: 'streak7', t: 'Loyal', d: '7-day bonus streak', r: 700 },
    { id: 'lv5', t: 'Rising', d: 'Reach level 5', r: 300 },
    { id: 'lv10', t: 'Pro Player', d: 'Reach level 10', r: 1000 },
    { id: 'c50k', t: '50k Club', d: 'Hold 50,000 coins', r: 500 },
    { id: 'c250k', t: 'High Roller', d: 'Hold 250,000 coins', r: 2000 },
    { id: 'explorer', t: 'Explorer', d: 'Open 5 different tables', r: 300 },
    { id: 'grinder', t: 'Grinder', d: 'Place 100 bets', r: 800 },
    { id: 'inviter', t: 'Connector', d: 'Share an invite', r: 250 }
  ];
  const WEEKLY = [
    { id: 'w_bets', t: 'Place 60 bets', n: 60, k: 'bets', r: 1200 },
    { id: 'w_tables', t: 'Play 15 table sessions', n: 15, k: 'opens', r: 800 },
    { id: 'w_days', t: 'Claim the bonus on 5 days', n: 5, k: 'days', r: 1500 }
  ];
  const BET_ACTS = /^(rv:|slots:spin|crash:bet|plinko:drop|mines:start|dice:|bj:deal|board:roll)/;
  const nf = (n) => Number(n || 0).toLocaleString('en-IN');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  const weekKey = () => { const d = new Date(Date.parse(today())); const dn = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - dn); return d.toISOString().slice(0, 10); };

  let toastFn = () => {}, spinning = false, board = null, boardAt = 0, sessStart = 0, breakShown = 0;
  const key = () => 'sobo-hub-' + (window.Play && Play.sid ? Play.sid() : 'x');
  function hs() {
    let o = null; try { o = JSON.parse(localStorage.getItem(key()) || 'null'); } catch (e) {}
    o = o || { claimDay: '', ladder: 0, spinDay: '', ach: {}, opened: {}, bets: 0, week: '', wk: { bets: 0, opens: 0, days: 0 }, wkGot: {}, shared: 0 };
    if (o.week !== weekKey()) { o.week = weekKey(); o.wk = { bets: 0, opens: 0, days: 0 }; o.wkGot = {}; }
    return o;
  }
  function save(o) { try { localStorage.setItem(key(), JSON.stringify(o)); } catch (e) {} }
  const st = () => (window.Play && Play.state ? Play.state() : null);
  const give = (n, why) => { if (window.Play && Play.grant) Play.grant(n, why); };

  function lvInfo(p) { const lv = p.level || 1, lo = 80 * (lv - 1) ** 2, hi = 80 * lv ** 2; return { lv, frac: Math.max(0, Math.min(1, ((p.xp || 0) - lo) / (hi - lo))), need: Math.max(0, hi - (p.xp || 0)) }; }
  function checkAch(o, quiet) {
    const p = st(); if (!p) return;
    const has = { first_spin: !!o.spinDay, streak3: o.ladder >= 3, streak7: o.ladder >= 7, lv5: p.level >= 5, lv10: p.level >= 10, c50k: p.coins >= 50000, c250k: p.coins >= 250000,
      explorer: Object.keys(o.opened || {}).length >= 5, grinder: o.bets >= 100, inviter: o.shared > 0 };
    ACH.forEach(a => { if (has[a.id] && !o.ach[a.id]) { o.ach[a.id] = today(); give(a.r, 'achievement'); if (!quiet) toastFn('Achievement: ' + a.t + ' · +' + nf(a.r) + ' coins'); } });
    WEEKLY.forEach(w => { if (!o.wkGot[w.id] && (o.wk[w.k] || 0) >= w.n) { o.wkGot[w.id] = 1; give(w.r, 'weekly'); if (!quiet) toastFn('Weekly mission done · +' + nf(w.r)); } });
    save(o);
  }

  function hub() {
    const p = st(); if (!p) return '';
    const o = hs(); checkAch(o, true);
    const L = lvInfo(p);
    const t = today(); const claimed = o.claimDay === t;
    const nextIdx = claimed ? (o.ladder - 1) % 7 : ((o.claimDay && dayDiff(o.claimDay, t) === 1) ? o.ladder % 7 : 0);
    const ladder = LADDER.map((v, i) => `<div class="lad${i < nextIdx || (claimed && i === nextIdx) ? ' got' : ''}${i === nextIdx && !claimed ? ' now' : ''}"><small>Day ${i + 1}</small><b>${nf(v)}</b>${i === 6 ? '<em>chest</em>' : ''}</div>`).join('');
    const spun = o.spinDay === t;
    const seg = 360 / WHEEL.length;
    const labels = WHEEL.map((v, i) => `<span style="--a:${i * seg + seg / 2}deg">${v >= 1000 ? (v / 1000) + 'k' : v}</span>`).join('');
    const ach = ACH.map(a => `<div class="ach${o.ach[a.id] ? ' on' : ''}" title="${esc(a.d)}"><i></i><b>${esc(a.t)}</b><small>${esc(a.d)} · +${nf(a.r)}</small></div>`).join('');
    const wk = WEEKLY.map(w => { const v = Math.min(w.n, o.wk[w.k] || 0); return `<div class="mission${o.wkGot[w.id] ? ' done' : ''}"><b>${esc(w.t)}</b><span class="bar"><i style="width:${(v / w.n * 100).toFixed(0)}%"></i></span><p class="hint">${o.wkGot[w.id] ? 'Collected' : v + ' / ' + w.n + ' · +' + nf(w.r)}</p></div>`; }).join('');
    const gb = board && board.length ? board.slice(0, 10).map((r, i) => `<div class="row"><span class="rk">${i + 1}</span><span>${esc(r.name)}</span><span class="gold ml-auto">${nf(r.coins)}</span><span class="hint">Lv ${r.level}</span></div>`).join('') : '';
    return `<section class="hub">
      <div class="hub-top">
        <div class="lvl"><div class="lvl-ring" style="--f:${(L.frac * 100).toFixed(1)}"><b>${L.lv}</b><small>LEVEL</small></div>
          <div><div class="lbl">Next level in ${nf(L.need)} XP</div><span class="xpbar"><i style="width:${(L.frac * 100).toFixed(1)}%"></i></span>
          <div class="hint">${Object.keys(o.ach).length}/${ACH.length} achievements · ${o.ladder || 0}-day streak</div></div></div>
        <button type="button" class="wa" data-play="hub:invite"><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 0 1-11.8 7L4 20l1.1-4A8 8 0 1 1 20 12z"/><path d="M9 9.5c.3 2 2.2 4.2 5 5l1.2-1.2"/></svg>Invite on WhatsApp</button>
      </div>
      <div class="hub-grid">
        <div class="hub-card"><div class="h"><h2>Daily bonus</h2><small>${claimed ? 'come back tomorrow' : 'ready'}</small></div>
          <div class="ladder">${ladder}</div>
          <button type="button" class="act gold-act" data-play="hub:claim" ${claimed ? 'disabled' : ''}>${claimed ? 'Claimed today' : 'Claim ' + nf(LADDER[nextIdx]) + ' coins'}</button></div>
        <div class="hub-card wheel-card"><div class="h"><h2>Spin wheel</h2><small>${spun ? 'next spin tomorrow' : '1 free spin a day'}</small></div>
          <div class="wheel-wrap"><i class="wheel-pin"></i><div class="wheel" id="wheel">${labels}</div><button type="button" class="wheel-hub" data-play="hub:spin" ${spun ? 'disabled' : ''}>${spun ? 'DONE' : 'SPIN'}</button></div>
          <div class="result" id="wheel-res">${spun ? 'You spun today. See you tomorrow.' : 'Top prize 2,500 coins'}</div></div>
      </div>
      <div class="h"><h2>Weekly missions</h2><small>reset Monday</small></div><div class="missions">${wk}</div>
      <div class="h"><h2>Achievements</h2><small>${Object.keys(o.ach).length} unlocked</small></div><div class="achs">${ach}</div>
      ${gb ? `<div class="h"><h2>Global board</h2><small>signed-in players</small></div><div class="lb">${gb}</div>` : ''}
      <p class="fun big">For fun only · no real money. Sobo Coins cannot be bought, cashed out, transferred or exchanged for prizes. 18+. <a href="responsible.html">Responsible play</a></p>
    </section>`;
  }

  function handle(act) {
    const p = st(); if (!p) return 'keep';
    const o = hs(); const t = today();
    if (act === 'hub:claim') {
      if (o.claimDay === t) return 'keep';
      o.ladder = (o.claimDay && dayDiff(o.claimDay, t) === 1) ? o.ladder + 1 : 1;
      o.claimDay = t; o.wk.days = (o.wk.days || 0) + 1;
      const amt = LADDER[(o.ladder - 1) % 7]; give(amt, 'daily'); save(o);
      toastFn('Day ' + o.ladder + ' bonus · +' + nf(amt) + ' coins'); checkAch(o); return 'rerender';
    }
    if (act === 'hub:spin') {
      if (o.spinDay === t || spinning) return 'keep';
      spinning = true;
      let r = Math.random() * WEIGHT.reduce((a, b) => a + b, 0), idx = 0;
      for (let i = 0; i < WEIGHT.length; i++) { r -= WEIGHT[i]; if (r <= 0) { idx = i; break; } }
      const seg = 360 / WHEEL.length; const deg = 360 * 6 + (360 - (idx * seg + seg / 2));
      const w = document.getElementById('wheel'); const btn = document.querySelector('.wheel-hub'); if (btn) btn.disabled = true;
      if (w) w.style.setProperty('transform', 'rotate(' + deg + 'deg)');
      o.spinDay = t; save(o);
      setTimeout(() => { spinning = false; give(WHEEL[idx], 'spin'); const res = document.getElementById('wheel-res'); if (res) { res.className = 'result win'; res.textContent = '+' + nf(WHEEL[idx]) + ' coins!'; }
        toastFn('Wheel · +' + nf(WHEEL[idx]) + ' coins'); checkAch(hs()); const c = document.querySelector('[data-hud="coins"]'); if (c && st()) c.textContent = nf(st().coins); }, 3600);
      return 'keep';
    }
    if (act === 'hub:invite') {
      const url = (window.SOBOT_CFG || {}).siteUrl || location.href.split('#')[0];
      const code = Play.sid && Play.sid() ? 'SB' + String(Play.sid()).slice(0, 6).toUpperCase() : '';
      const msg = `I'm level ${p.level || 1} with ${nf(p.coins)} Sobo Coins on SOBO TERMINAL 🎰📈 Live markets, world news, live TV, sports and a play-money casino (just for fun, no real money). Free during launch: ${url}${code ? ' · my code ' + code : ''}`;
      o.shared = (o.shared || 0) + 1; save(o); checkAch(o);
      const a = document.createElement('a'); a.href = 'https://wa.me/?text=' + encodeURIComponent(msg); a.target = '_blank'; a.rel = 'noopener noreferrer'; document.body.appendChild(a); a.click(); a.remove();
      return 'keep';
    }
    return 'keep';
  }
  function track(act) {
    if (!/^(open:|rv:|slots:|crash:|plinko:|mines:|dice:|bj:|board:)/.test(act)) return;
    const o = hs();
    if (act.startsWith('open:')) { o.opened[act.slice(5)] = 1; o.wk.opens = (o.wk.opens || 0) + 1; }
    if (BET_ACTS.test(act)) { o.bets = (o.bets || 0) + 1; o.wk.bets = (o.wk.bets || 0) + 1; }
    save(o); checkAch(o);
    // responsible play: gentle break reminder every 30 minutes of play
    const now = Date.now(); if (!sessStart || now - sessStart > 2 * 3600000) { sessStart = now; breakShown = 0; }
    const mins = Math.floor((now - sessStart) / 60000); if (mins >= 30 * (breakShown + 1)) { breakShown++; toastFn('You have played ' + mins + ' minutes. Time for a short break?'); }
  }
  async function refreshBoard() { if (!window.Acct || !Acct.ready || Date.now() - boardAt < 120000) return; boardAt = Date.now(); try { board = await Acct.leaderboard(); } catch (e) {} }

  function install() {
    if (!window.Play || Play.__hub) return;
    const orig = Play.handle;
    Play.handle = function (act, D, toast) { if (toast) toastFn = toast; if (act.startsWith('hub:')) return handle(act); track(act); return orig.call(this, act, D, toast); };
    Play.__hub = true;
  }
  install();
  window.Coins = Object.freeze({ hub, refreshBoard, setToast: (f) => { toastFn = f; } });
})();
