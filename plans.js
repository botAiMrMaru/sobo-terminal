/* SOBO TERMINAL plans + account page. Pricing is shown, nothing is charged: free during launch. */
(() => {
  'use strict';
  const CFG = window.SOBOT_CFG || {};
  const PR = CFG.pricing || { freeLaunch: true, monthly: 3333, yearly: 33330 };
  const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');
  const tick = (t) => `<li><i></i>${t}</li>`;
  const PRO = ['Live TV walls: news, war and sports, muted autoplay', 'Indian markets: indices, movers, flows, breakouts, IPO, deals',
    'F&O desk with the expiry-day hero-zero scan', 'Commodities and generic mandi prices', 'World War Ai monitor: brief, war, events, map, calendar, weather',
    'Live crypto with funding and open interest', 'Hindi and English, price alerts, video tutorial', 'Android app + install-to-home-screen web app'];
  const FREE = ['Live crypto prices', 'Live sports scores', 'Sobo Coins casino, daily bonus, spin wheel, missions', 'A look at every Pro screen'];

  function card(u) {
    return u.P(`<div class="pro-card"><div><span class="ribbon">FREE DURING LAUNCH</span><b>SOBO TERMINAL Pro</b>
      <p class="hint"><s>${inr(PR.monthly)} / month</s> · free for everyone who signs up during launch.</p></div>
      <button type="button" class="act gold-act" data-jump="pricing">See plans</button></div>`);
  }
  function render(u, ctx) {
    const acct = ctx && ctx.acct; const preview = ctx && ctx.preview;
    const plan = (name, price, per, note, list, cta, hot) => `<div class="plan${hot ? ' hot' : ''}">
      ${hot ? '<span class="ribbon">FREE DURING LAUNCH</span>' : ''}
      <h3>${name}</h3>
      <div class="price">${price}${per ? `<small>/${per}</small>` : ''}</div>
      ${note ? `<p class="hint">${note}</p>` : ''}
      <ul class="ticks">${list.map(tick).join('')}</ul>
      ${cta}</div>`;
    const join = acct ? `<button type="button" class="act" disabled>You have Pro free</button>`
      : `<button type="button" class="act gold-act" data-acct="signup">Create free account</button>`;
    const plans = `<div class="plans">
      ${plan('Preview', '₹0', '', 'No sign-up needed.', FREE, preview ? '<button type="button" class="act" disabled>You are here</button>' : '<button type="button" class="act" data-acct="preview">Open preview</button>', false)}
      ${plan('Pro · Monthly', PR.freeLaunch ? `<s>${inr(PR.monthly)}</s> ₹0` : inr(PR.monthly), 'month', PR.freeLaunch ? 'Free during launch. You will be told well before any charge starts, and nothing renews by itself.' : '', ['Everything in Preview'].concat(PRO), join, true)}
      ${plan('Pro · Yearly', PR.freeLaunch ? `<s>${inr(PR.yearly)}</s> ₹0` : inr(PR.yearly), 'year', 'Two months free versus monthly (₹2,778 a month).', ['Everything in Pro Monthly', 'Priority for new features'], PR.freeLaunch ? '<button type="button" class="act" disabled>Free during launch</button>' : join, false)}
    </div>`;
    const me = acct ? u.head('Your account', esc(acct.email)) + u.P(`<div class="acct">
        <div class="kpis"><div class="kpi"><div class="lbl">Name</div><div class="v">${esc(acct.display_name || '—')}</div></div>
        <div class="kpi"><div class="lbl">Email</div><div class="v">${acct.email_confirmed ? '<span class="up">verified</span>' : '<span class="dn">not verified</span>'}</div></div>
        <div class="kpi"><div class="lbl">Phone</div><div class="v">${esc(acct.phone || '—')} ${acct.phone ? (acct.phone_verified ? '<span class="up">verified</span>' : '<span class="mu">unverified</span>') : ''}</div></div></div>
        <div class="acct-form"><input id="ac-name" maxlength="24" placeholder="Display name" value="${esc(acct.display_name || '')}">
          <input id="ac-phone" maxlength="18" inputmode="tel" placeholder="Mobile number" value="${esc(acct.phone || '')}">
          <button type="button" class="act" data-acct="save">Save</button></div>
        <div class="row-acts"><button type="button" class="act" data-acct="signout">Sign out</button>
          <button type="button" class="act danger" data-acct="delete">${acct.delete_requested ? 'Deletion requested' : 'Delete my account'}</button></div>
        <p class="hint">Phone numbers are stored for account recovery and are marked unverified until SMS checks are switched on.</p></div>`) : '';
    return `<div class="pricing">${u.head('Plans', 'prices in Indian rupees')}
      <p class="lead center">One terminal for markets, the world, live TV, sports and a play-money casino.</p>
      ${plans}${me}
      ${u.head('Good to know', '')}${u.P(`<ul class="ticks small">
        ${tick('Not investment advice. SOBO TERMINAL is a data and news dashboard, not a broker and not SEBI-registered. Any trading shown is paper trading only.')}
        ${tick('Sobo Coins are play money for fun only. They cannot be bought, cashed out, transferred or exchanged for prizes. 18+.')}
        ${tick('No payment is taken today. When paid plans start, the <a href="refund.html">refund policy</a> applies and you choose first.')}
      </ul><div class="legal-links"><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a><a href="refund.html">Refunds</a><a href="responsible.html">Responsible play</a></div>`)}
    </div>`;
  }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.Plans = Object.freeze({ render, card });
})();
