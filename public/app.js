import { TRANSLATIONS, CATEGORIES, UNITS, formatMoney, formatQty } from './i18n.js';

const state = {
  lang: localStorage.getItem('ombor_lang') || 'uz',
  theme: localStorage.getItem('ombor_theme') || 'dark',
  token: localStorage.getItem('ombor_token') || null,
  user: null,
  authTab: 'login',
  view: 'dashboard',
  mobileMenuOpen: false,

  dashboard: null,
  analyticsDate: getTodayStr(),
  analyticsRange: 7,

  products: [],
  productFilters: {
    search: '',
    category: 'all',
    stock_status: 'all',
    expiry_status: 'all',
    sort: 'updated',
  },

  transactions: [],
  txFilters: {
    type: 'all',
    reason: 'all',
    date_from: '',
    date_to: '',
    search: '',
  },
};

function getTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function t(key, ...args) {
  const dict = TRANSLATIONS[state.lang] || TRANSLATIONS.uz;
  const val = dict[key];
  if (typeof val === 'function') return val(...args);
  return val !== undefined ? val : key;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function applyThemeAndLang() {
  document.documentElement.setAttribute('data-theme', state.theme);
  document.documentElement.setAttribute('lang', state.lang);
}

function setTheme(theme) {
  state.theme = theme;
  localStorage.setItem('ombor_theme', theme);
  applyThemeAndLang();
  render();
}

function setLang(lang) {
  state.lang = lang;
  localStorage.setItem('ombor_lang', lang);
  applyThemeAndLang();
  render();
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'all 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }
  const res = await fetch(path, {
    ...options,
    headers,
    body:
      options.body && typeof options.body === 'object' && !(options.body instanceof FormData)
        ? JSON.stringify(options.body)
        : options.body,
  });

  if (res.status === 401 && state.token) {
    logout(false);
    throw new Error('AUTH_REQUIRED');
  }

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }

  if (!res.ok) {
    const err = new Error(data.error || 'GENERIC');
    err.data = data;
    throw err;
  }
  return data;
}

function translateError(err) {
  const code = err?.message || 'GENERIC';
  const key = `err${code}`;
  if (TRANSLATIONS[state.lang][key]) {
    if (code === 'INSUFFICIENT_STOCK' && err.data?.available !== undefined) {
      return `${TRANSLATIONS[state.lang][key]} (${err.data.available})`;
    }
    return TRANSLATIONS[state.lang][key];
  }
  return t('errGENERIC');
}

/* ==================== ICONS ==================== */
const ICONS = {
  box: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" y1="22" x2="12" y2="12"/></svg>`,
  dashboard: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>`,
  tag: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/></svg>`,
  arrows: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/></svg>`,
  chart: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>`,
  sun: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  moon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
  plus: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  minus: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  search: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
  edit: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`,
  trash: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
  menu: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>`,
  download: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  alert: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  logout: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  key: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>`,
};

/* ==================== DATA LOADING ==================== */
async function loadAllData() {
  if (!state.token) return;
  try {
    const [dash, prodRes, txRes] = await Promise.all([
      api(`/api/analytics/dashboard?date=${encodeURIComponent(state.analyticsDate)}&range=${state.analyticsRange}`),
      api(buildProductsQuery()),
      api(buildTxQuery()),
    ]);
    state.dashboard = dash;
    state.products = prodRes.products || [];
    state.transactions = txRes.transactions || [];
    render();
  } catch (err) {
    if (err.message !== 'AUTH_REQUIRED') {
      showToast(translateError(err), 'error');
    }
  }
}

async function refreshProducts() {
  const res = await api(buildProductsQuery());
  state.products = res.products || [];
}

async function refreshTransactions() {
  const res = await api(buildTxQuery());
  state.transactions = res.transactions || [];
}

async function refreshDashboard() {
  state.dashboard = await api(
    `/api/analytics/dashboard?date=${encodeURIComponent(state.analyticsDate)}&range=${state.analyticsRange}`
  );
}

function buildProductsQuery() {
  const f = state.productFilters;
  const params = new URLSearchParams();
  if (f.search) params.set('search', f.search);
  if (f.category !== 'all') params.set('category', f.category);
  if (f.stock_status !== 'all') params.set('stock_status', f.stock_status);
  if (f.expiry_status !== 'all') params.set('expiry_status', f.expiry_status);
  if (f.sort) params.set('sort', f.sort);
  return `/api/products?${params.toString()}`;
}

function buildTxQuery() {
  const f = state.txFilters;
  const params = new URLSearchParams();
  if (f.type !== 'all') params.set('type', f.type);
  if (f.reason !== 'all') params.set('reason', f.reason);
  if (f.date_from) params.set('date_from', f.date_from);
  if (f.date_to) params.set('date_to', f.date_to);
  if (f.search) params.set('search', f.search);
  return `/api/transactions?${params.toString()}`;
}

function logout(notify = true) {
  state.token = null;
  state.user = null;
  state.dashboard = null;
  state.products = [];
  state.transactions = [];
  localStorage.removeItem('ombor_token');
  closeModal();
  render();
  if (notify) showToast(t('logout'), 'info');
}

/* ==================== SHARED CONTROLS ==================== */
function renderThemeLangControls() {
  return `
    <div class="segmented" role="group" aria-label="Language">
      <button type="button" class="${state.lang === 'uz' ? 'active' : ''}" data-set-lang="uz">UZ</button>
      <button type="button" class="${state.lang === 'ru' ? 'active' : ''}" data-set-lang="ru">RU</button>
    </div>
    <div class="segmented" role="group" aria-label="Theme">
      <button type="button" class="${state.theme === 'light' ? 'active' : ''}" data-set-theme="light">
        ${ICONS.sun} <span>${t('themeLight')}</span>
      </button>
      <button type="button" class="${state.theme === 'dark' ? 'active' : ''}" data-set-theme="dark">
        ${ICONS.moon} <span>${t('themeDark')}</span>
      </button>
    </div>
  `;
}

function formatExpiryBadge(p) {
  if (!p.expiry_date || p.days_left === null) {
    return `<span class="badge badge-muted">${t('expiry_none')}</span>`;
  }
  let cls = 'badge-emerald';
  if (p.expiry_status === 'expired') cls = 'badge-rose';
  else if (p.expiry_status === 'critical') cls = 'badge-rose';
  else if (p.expiry_status === 'warning') cls = 'badge-amber';
  else if (p.expiry_status === 'notice') cls = 'badge-sky';

  let label = '';
  if (p.days_left < 0) label = t('daysLeftExpired', p.days_left);
  else if (p.days_left === 0) label = t('daysLeftToday');
  else label = t('daysLeftFuture', p.days_left);

  return `
    <div>
      <span class="badge ${cls}">${escapeHtml(label)}</span>
      <div class="mono" style="font-size:11.5px;color:var(--text-muted);margin-top:3px;">${escapeHtml(p.expiry_date)}</div>
    </div>
  `;
}

function formatStockCell(p) {
  const ratio = p.min_stock > 0 ? Math.min(100, Math.round((p.quantity / (p.min_stock * 2.5)) * 100)) : 100;
  let barColor = 'var(--emerald)';
  let badgeCls = 'badge-emerald';
  let statusText = t('stock_ok');

  if (p.stock_status === 'out') {
    barColor = 'var(--rose)';
    badgeCls = 'badge-rose';
    statusText = t('stock_out');
  } else if (p.stock_status === 'low') {
    barColor = 'var(--amber)';
    badgeCls = 'badge-amber';
    statusText = t('stock_low');
  }

  return `
    <div>
      <div style="display:flex;align-items:center;gap:8px;">
        <strong class="num">${escapeHtml(formatQty(p.quantity, p.unit, state.lang))}</strong>
        <span class="badge ${badgeCls}">${escapeHtml(statusText)}</span>
      </div>
      <div class="stock-bar-bg">
        <div class="stock-bar-fill" style="width:${p.quantity <= 0 ? 0 : Math.max(8, ratio)}%;background:${barColor};"></div>
      </div>
      <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">${t('minLabel')}: ${escapeHtml(formatQty(p.min_stock, p.unit, state.lang))}</div>
    </div>
  `;
}

/* ==================== AUTH RENDER ==================== */
function renderAuth() {
  const isLogin = state.authTab === 'login';
  return `
    <div class="auth-page">
      <div class="auth-controls">
        ${renderThemeLangControls()}
      </div>
      <div class="auth-card">
        <div class="brand-row">
          <div class="brand-icon">OX</div>
          <div>
            <div class="brand-title">${t('brandName')}</div>
            <div class="brand-sub">${t('brandSub')}</div>
          </div>
        </div>

        <div class="auth-tabs">
          <button type="button" class="auth-tab ${isLogin ? 'active' : ''}" data-auth-tab="login">${t('loginTab')}</button>
          <button type="button" class="auth-tab ${!isLogin ? 'active' : ''}" data-auth-tab="register">${t('registerTab')}</button>
        </div>

        <form id="auth-form" style="display:flex;flex-direction:column;gap:14px;">
          <div class="field">
            <label for="auth-username">${t('username')}</label>
            <input id="auth-username" name="username" class="input" type="text" required autocomplete="username" placeholder="${escapeHtml(t('usernamePlaceholder'))}" />
          </div>
          ${
            !isLogin
              ? `
            <div class="field">
              <label for="auth-fullname">${t('fullName')}</label>
              <input id="auth-fullname" name="full_name" class="input" type="text" required placeholder="${escapeHtml(t('fullNamePlaceholder'))}" />
            </div>
          `
              : ''
          }
          <div class="field">
            <label for="auth-password">${t('password')}</label>
            <input id="auth-password" name="password" class="input" type="password" required autocomplete="${isLogin ? 'current-password' : 'new-password'}" placeholder="${escapeHtml(t('passwordPlaceholder'))}" />
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;padding:11px 16px;margin-top:4px;">
            ${isLogin ? t('loginBtn') : t('registerBtn')}
          </button>
        </form>

        ${
          isLogin
            ? `
          <div class="demo-box">
            <div>
              <div style="font-weight:600;color:var(--text-primary);">${t('demoHint')}</div>
              <div class="mono" style="font-size:12px;">admin / admin123</div>
            </div>
            <button type="button" id="fill-demo-btn" class="btn btn-sm btn-accent-soft">${t('demoFill')}</button>
          </div>
        `
            : ''
        }
      </div>
    </div>
  `;
}

/* ==================== CHARTS ==================== */
function renderInOutChart(series) {
  if (!series || series.length === 0) {
    return `<div class="empty-state">${t('noTransactions')}</div>`;
  }
  const width = 640;
  const height = 210;
  const padL = 36;
  const padR = 12;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxVal = Math.max(
    10,
    ...series.map((d) => Math.max(Number(d.in_units) || 0, Number(d.out_units) || 0))
  );

  const slotW = innerW / series.length;
  const barW = Math.min(18, Math.max(6, (slotW - 10) / 2));

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const y = padT + innerH * (1 - ratio);
      const val = Math.round(maxVal * ratio);
      return `
        <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="var(--border-subtle)" stroke-dasharray="3 3" />
        <text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--text-muted)">${val}</text>
      `;
    })
    .join('');

  const bars = series
    .map((d, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const inH = ((Number(d.in_units) || 0) / maxVal) * innerH;
      const outH = ((Number(d.out_units) || 0) / maxVal) * innerH;
      const inY = padT + innerH - inH;
      const outY = padT + innerH - outH;

      return `
        <g>
          <rect x="${cx - barW - 2}" y="${inY}" width="${barW}" height="${Math.max(inH, 1)}" rx="3" fill="var(--emerald)">
            <title>${d.date} • ${t('chartIn')}: ${d.in_units}</title>
          </rect>
          <rect x="${cx + 2}" y="${outY}" width="${barW}" height="${Math.max(outH, 1)}" rx="3" fill="var(--accent)">
            <title>${d.date} • ${t('chartOut')}: ${d.out_units}</title>
          </rect>
          ${
            series.length <= 14 || idx % 2 === 0
              ? `<text x="${cx}" y="${height - 8}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${escapeHtml(d.label)}</text>`
              : ''
          }
        </g>
      `;
    })
    .join('');

  return `
    <div class="chart-box">
      <svg viewBox="0 0 ${width} ${height}" width="100%" height="210" preserveAspectRatio="xMidYMid meet">
        ${gridLines}
        ${bars}
      </svg>
    </div>
  `;
}

function renderTopSellersList(list) {
  if (!list || list.length === 0) {
    return `<div class="empty-state">${t('noSalesToday')}</div>`;
  }
  const maxUnits = Math.max(1, ...list.map((i) => Number(i.units_sold) || 0));
  return `
    <div class="rank-list">
      ${list
        .map((item, idx) => {
          const pct = Math.round(((Number(item.units_sold) || 0) / maxUnits) * 100);
          const topCls = idx === 0 ? 'top-1' : idx === 1 ? 'top-2' : idx === 2 ? 'top-3' : '';
          return `
            <div class="rank-item">
              <div class="rank-num ${topCls}">${idx + 1}</div>
              <div class="rank-info">
                <div class="rank-name">${escapeHtml(item.name)}</div>
                <div class="rank-sub">${escapeHtml(item.sku)} · ${t(`cat_${item.category}`)}</div>
                <div class="rank-bar-wrap"><div class="rank-bar" style="width:${pct}%"></div></div>
              </div>
              <div class="rank-metrics">
                <div class="num" style="font-weight:700;font-size:13.5px;">${escapeHtml(formatQty(item.units_sold, item.unit, state.lang))}</div>
                <div class="num" style="font-size:11.5px;color:var(--emerald);">${escapeHtml(formatMoney(item.revenue, state.lang))}</div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

/* ==================== VIEWS ==================== */
function renderDashboardView() {
  const d = state.dashboard;
  if (!d) return `<div class="empty-state">Loading...</div>`;
  const k = d.kpis;
  const ds = d.daily_summary;
  const urgentCount = (d.expiry_alerts || []).length;

  return `
    ${
      urgentCount > 0
        ? `
      <div class="alert-banner">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="color:var(--amber);display:grid;place-items:center;">${ICONS.alert}</div>
          <div>
            <div style="font-weight:700;font-size:14px;">${t('bannerExpiryTitle')} (${urgentCount})</div>
            <div style="font-size:12.5px;color:var(--text-secondary);">${t('bannerExpiryDesc')}</div>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm btn-amber" id="dash-apply-all-discounts">${t('applyAllSuggested')}</button>
          <button type="button" class="btn btn-sm" data-nav="expiry">${t('bannerExpiryBtn')}</button>
        </div>
      </div>
    `
        : ''
    }

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">${t('kpiTotalProducts')}</span>
          <div class="kpi-icon" style="background:var(--accent-soft);color:var(--accent);">${ICONS.box}</div>
        </div>
        <div class="kpi-value num">${k.total_products}</div>
        <div class="kpi-meta">${t('kpiTotalUnits')}: <strong class="num" style="color:var(--text-primary);">${k.total_units}</strong></div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">${t('kpiStockValue')}</span>
          <div class="kpi-icon" style="background:var(--emerald-soft);color:var(--emerald);">${ICONS.chart}</div>
        </div>
        <div class="kpi-value num" style="font-size:21px;">${escapeHtml(formatMoney(k.inventory_retail_value, state.lang))}</div>
        <div class="kpi-meta">${t('kpiCostValue')}: <span class="num">${escapeHtml(formatMoney(k.inventory_cost_value, state.lang))}</span></div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">${t('kpiTodaySales')}</span>
          <div class="kpi-icon" style="background:var(--sky-soft);color:var(--sky);">${ICONS.arrows}</div>
        </div>
        <div class="kpi-value num" style="font-size:21px;">${escapeHtml(formatMoney(ds.sales_revenue, state.lang))}</div>
        <div class="kpi-meta">${t('soldUnits')}: <strong class="num" style="color:var(--text-primary);">${ds.sales_units}</strong> (${ds.sales_count} tx)</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">${t('kpiExpiryAlerts')}</span>
          <div class="kpi-icon" style="background:var(--rose-soft);color:var(--rose);">${ICONS.tag}</div>
        </div>
        <div class="kpi-value num">${k.expired_count + k.expiring_soon_count}</div>
        <div class="kpi-meta">
          <span class="badge badge-rose">${k.expired_count} ${t('kpiExpiredSub')}</span>
          <span class="badge badge-amber">${k.expiring_soon_count} ${t('kpiExpiringSub')}</span>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h3 class="panel-title">${t('chartTitle')}</h3>
            <div class="panel-sub">${t('periodDays', state.analyticsRange)}</div>
          </div>
          <div class="chart-legend">
            <span><span class="legend-dot" style="background:var(--emerald);"></span>${t('chartIn')}</span>
            <span><span class="legend-dot" style="background:var(--accent);"></span>${t('chartOut')}</span>
          </div>
        </div>
        ${renderInOutChart(d.daily_series)}
      </div>

      <div class="panel">
        <div class="panel-header">
          <div>
            <h3 class="panel-title">${t('topTodayTitle')}</h3>
            <div class="panel-sub mono">${escapeHtml(ds.date)}</div>
          </div>
          <button type="button" class="btn btn-sm" data-nav="analytics">${t('viewAll')}</button>
        </div>
        ${renderTopSellersList((d.top_selling_today || []).slice(0, 5))}
      </div>
    </div>

    <div class="grid-equal">
      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">${t('navExpiry')}</h3>
          <button type="button" class="btn btn-sm" data-nav="expiry">${t('viewAll')}</button>
        </div>
        ${
          d.expiry_alerts.length === 0
            ? `<div class="empty-state">${t('noExpiryItems')}</div>`
            : `
          <div class="rank-list">
            ${d.expiry_alerts
              .slice(0, 5)
              .map(
                (p) => `
              <div class="rank-item" style="justify-content:space-between;">
                <div style="min-width:0;flex:1;">
                  <div class="rank-name">${escapeHtml(p.name)}</div>
                  <div style="display:flex;align-items:center;gap:8px;margin-top:4px;flex-wrap:wrap;">
                    ${formatExpiryBadge(p)}
                    <span class="badge badge-accent">-${p.suggested_discount}%</span>
                    ${
                      p.discount_percent > 0
                        ? `<span class="badge badge-emerald">${t('activeDiscount')}: -${p.discount_percent}%</span>`
                        : ''
                    }
                  </div>
                </div>
                <button type="button" class="btn btn-sm btn-amber" data-apply-discount="${p.id}" data-discount="${p.suggested_discount}">
                  -${p.suggested_discount}%
                </button>
              </div>
            `
              )
              .join('')}
          </div>
        `
        }
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">${t('lowStockTitle')}</h3>
          <button type="button" class="btn btn-sm" data-nav="products">${t('viewAll')}</button>
        </div>
        ${
          d.low_stock_alerts.length === 0
            ? `<div class="empty-state">${t('allInStockGood')}</div>`
            : `
          <div class="rank-list">
            ${d.low_stock_alerts
              .slice(0, 5)
              .map(
                (p) => `
              <div class="rank-item" style="justify-content:space-between;">
                <div style="min-width:0;flex:1;">
                  <div class="rank-name">${escapeHtml(p.name)}</div>
                  <div class="rank-sub">
                    ${escapeHtml(formatQty(p.quantity, p.unit, state.lang))} / ${t('minLabel')}: ${escapeHtml(formatQty(p.min_stock, p.unit, state.lang))}
                  </div>
                </div>
                <button type="button" class="btn btn-sm btn-emerald-soft" data-open-tx="in" data-product-id="${p.id}">
                  ${ICONS.plus} ${t('quickKirim')}
                </button>
              </div>
            `
              )
              .join('')}
          </div>
        `
        }
      </div>
    </div>
  `;
}

function renderProductsView() {
  const f = state.productFilters;
  return `
    <div class="panel">
      <div class="filters-bar">
        <div class="search-wrap">
          ${ICONS.search}
          <input id="prod-search" class="input" type="text" value="${escapeHtml(f.search)}" placeholder="${escapeHtml(t('searchProducts'))}" />
        </div>
        <select id="prod-cat" class="select" style="width:auto;min-width:165px;">
          <option value="all" ${f.category === 'all' ? 'selected' : ''}>${t('catAll')}</option>
          ${CATEGORIES.map(
            (c) => `<option value="${c}" ${f.category === c ? 'selected' : ''}>${t(`cat_${c}`)}</option>`
          ).join('')}
        </select>
        <select id="prod-stock" class="select" style="width:auto;min-width:155px;">
          <option value="all" ${f.stock_status === 'all' ? 'selected' : ''}>${t('allStock')}</option>
          <option value="ok" ${f.stock_status === 'ok' ? 'selected' : ''}>${t('stock_ok')}</option>
          <option value="low" ${f.stock_status === 'low' ? 'selected' : ''}>${t('stock_low')}</option>
          <option value="out" ${f.stock_status === 'out' ? 'selected' : ''}>${t('stock_out')}</option>
        </select>
        <select id="prod-expiry" class="select" style="width:auto;min-width:165px;">
          <option value="all" ${f.expiry_status === 'all' ? 'selected' : ''}>${t('allExpiry')}</option>
          <option value="expiring" ${f.expiry_status === 'expiring' ? 'selected' : ''}>${t('expiry_expiring')}</option>
          <option value="expired" ${f.expiry_status === 'expired' ? 'selected' : ''}>${t('expiry_expired')}</option>
          <option value="fresh" ${f.expiry_status === 'fresh' ? 'selected' : ''}>${t('expiry_fresh')}</option>
        </select>
        <select id="prod-sort" class="select" style="width:auto;min-width:165px;">
          <option value="updated" ${f.sort === 'updated' ? 'selected' : ''}>${t('sortUpdated')}</option>
          <option value="name" ${f.sort === 'name' ? 'selected' : ''}>${t('sortName')}</option>
          <option value="quantity_asc" ${f.sort === 'quantity_asc' ? 'selected' : ''}>${t('sortQtyAsc')}</option>
          <option value="quantity_desc" ${f.sort === 'quantity_desc' ? 'selected' : ''}>${t('sortQtyDesc')}</option>
          <option value="expiry" ${f.sort === 'expiry' ? 'selected' : ''}>${t('sortExpiry')}</option>
          <option value="price_desc" ${f.sort === 'price_desc' ? 'selected' : ''}>${t('sortPriceDesc')}</option>
        </select>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>${t('colProduct')}</th>
              <th>${t('colCategory')}</th>
              <th>${t('colStock')}</th>
              <th>${t('colPrice')}</th>
              <th>${t('colExpiry')}</th>
              <th style="text-align:right;">${t('colActions')}</th>
            </tr>
          </thead>
          <tbody>
            ${
              state.products.length === 0
                ? `<tr><td colspan="6" class="empty-state">${t('noTransactions')}</td></tr>`
                : state.products
                    .map(
                      (p) => `
              <tr>
                <td>
                  <div style="font-weight:600;">${escapeHtml(p.name)}</div>
                  <div style="display:flex;gap:8px;align-items:center;margin-top:3px;font-size:12px;color:var(--text-muted);">
                    <span class="mono">${escapeHtml(p.sku)}</span>
                    ${p.supplier ? `<span>· ${escapeHtml(p.supplier)}</span>` : ''}
                  </div>
                </td>
                <td><span class="badge badge-muted">${t(`cat_${p.category}`)}</span></td>
                <td>${formatStockCell(p)}</td>
                <td>
                  ${
                    p.discount_percent > 0
                      ? `
                    <div class="price-compare">
                      <span class="price-old num">${escapeHtml(formatMoney(p.selling_price, state.lang))}</span>
                      <span class="badge badge-emerald">-${p.discount_percent}%</span>
                    </div>
                    <div class="num" style="font-weight:700;color:var(--emerald);">${escapeHtml(formatMoney(p.effective_price, state.lang))}</div>
                  `
                      : `<div class="num" style="font-weight:700;">${escapeHtml(formatMoney(p.selling_price, state.lang))}</div>`
                  }
                  <div class="num" style="font-size:11.5px;color:var(--text-muted);">${t('purchaseLabel')}: ${escapeHtml(formatMoney(p.purchase_price, state.lang))}</div>
                </td>
                <td>${formatExpiryBadge(p)}</td>
                <td>
                  <div style="display:flex;gap:6px;justify-content:flex-end;">
                    <button type="button" class="btn btn-sm btn-emerald-soft" title="${t('quickKirim')}" data-open-tx="in" data-product-id="${p.id}">
                      ${ICONS.plus}
                    </button>
                    <button type="button" class="btn btn-sm btn-rose-soft" title="${t('quickChiqim')}" data-open-tx="out" data-product-id="${p.id}">
                      ${ICONS.minus}
                    </button>
                    <button type="button" class="btn btn-sm btn-icon" title="${t('editProduct')}" data-edit-product="${p.id}">
                      ${ICONS.edit}
                    </button>
                    <button type="button" class="btn btn-sm btn-icon btn-rose-soft" title="Delete" data-delete-product="${p.id}">
                      ${ICONS.trash}
                    </button>
                  </div>
                </td>
              </tr>
            `
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderExpiryView() {
  const alerts = (state.dashboard?.expiry_alerts || []).length > 0
    ? state.dashboard.expiry_alerts
    : state.products.filter((p) => ['expired', 'critical', 'warning', 'notice'].includes(p.expiry_status));

  const expiredN = alerts.filter((p) => p.expiry_status === 'expired').length;
  const criticalN = alerts.filter((p) => p.expiry_status === 'critical').length;
  const warningN = alerts.filter((p) => p.expiry_status === 'warning').length;
  const noticeN = alerts.filter((p) => p.expiry_status === 'notice').length;

  return `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">${t('navExpiry')}</h3>
          <div class="panel-sub">${t('expiryPageDesc')}</div>
        </div>
        ${
          alerts.length > 0
            ? `<button type="button" class="btn btn-amber" id="apply-all-discounts-btn">${t('applyAllSuggested')}</button>`
            : ''
        }
      </div>

      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <span class="badge badge-rose">${t('expiry_expired')}: ${expiredN}</span>
        <span class="badge badge-rose">${t('expiry_critical')}: ${criticalN}</span>
        <span class="badge badge-amber">${t('expiry_warning')}: ${warningN}</span>
        <span class="badge badge-sky">${t('expiry_notice')}: ${noticeN}</span>
      </div>
    </div>

    ${
      alerts.length === 0
        ? `<div class="panel"><div class="empty-state">${t('noExpiryItems')}</div></div>`
        : `
      <div class="discount-cards-grid">
        ${alerts
          .map((p) => {
            const suggestedPrice = Math.round(p.selling_price * (1 - p.suggested_discount / 100));
            const cardCls =
              p.expiry_status === 'expired'
                ? 'is-expired'
                : p.expiry_status === 'critical'
                  ? 'is-critical'
                  : '';
            return `
              <div class="discount-card ${cardCls}">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
                  <div>
                    <div style="font-weight:700;font-size:15px;">${escapeHtml(p.name)}</div>
                    <div class="mono" style="font-size:12px;color:var(--text-muted);margin-top:2px;">
                      ${escapeHtml(p.sku)} · ${escapeHtml(formatQty(p.quantity, p.unit, state.lang))}
                    </div>
                  </div>
                  ${formatExpiryBadge(p)}
                </div>

                <div style="padding:10px 12px;border-radius:12px;background:var(--bg-elevated);border:1px solid var(--border-subtle);display:flex;justify-content:space-between;align-items:center;gap:10px;">
                  <div>
                    <div style="font-size:11.5px;color:var(--text-muted);">${t('suggestedDiscount')}</div>
                    <div class="price-compare" style="margin-top:2px;">
                      <span class="price-old num">${escapeHtml(formatMoney(p.selling_price, state.lang))}</span>
                      <span class="price-new num">${escapeHtml(formatMoney(suggestedPrice, state.lang))}</span>
                    </div>
                  </div>
                  <span class="badge badge-amber" style="font-size:13px;">-${p.suggested_discount}%</span>
                </div>

                ${
                  p.discount_percent > 0
                    ? `
                  <div style="display:flex;align-items:center;justify-content:space-between;font-size:12.5px;">
                    <span class="badge badge-emerald">${t('activeDiscount')}: -${p.discount_percent}% (${escapeHtml(formatMoney(p.effective_price, state.lang))})</span>
                    <button type="button" class="btn btn-sm" data-apply-discount="${p.id}" data-discount="0">${t('removeDiscount')}</button>
                  </div>
                `
                    : ''
                }

                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:auto;">
                  <button type="button" class="btn btn-sm btn-emerald" style="flex:1;" data-apply-discount="${p.id}" data-discount="${p.suggested_discount}">
                    ${t('applyDiscount')} (-${p.suggested_discount}%)
                  </button>
                  <div style="display:flex;gap:4px;align-items:center;">
                    <input type="number" min="0" max="95" class="input" style="width:68px;padding:6px 8px;font-size:12px;" placeholder="%" data-custom-discount-input="${p.id}" value="${p.discount_percent || p.suggested_discount}" />
                    <button type="button" class="btn btn-sm" data-apply-custom-discount="${p.id}">OK</button>
                  </div>
                  ${
                    p.expiry_status === 'expired'
                      ? `<button type="button" class="btn btn-sm btn-rose-soft" style="width:100%;" data-open-tx="out" data-reason="write_off" data-product-id="${p.id}">${t('writeOffExpired')}</button>`
                      : ''
                  }
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `
    }
  `;
}

function renderTransactionsView() {
  const f = state.txFilters;
  return `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">${t('navTransactions')}</h3>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm btn-emerald" data-open-tx="in">${ICONS.plus} ${t('quickKirim')}</button>
          <button type="button" class="btn btn-sm btn-rose-soft" data-open-tx="out">${ICONS.minus} ${t('quickChiqim')}</button>
          <button type="button" class="btn btn-sm" id="export-csv-btn">${ICONS.download} ${t('exportCsv')}</button>
        </div>
      </div>

      <div class="filters-bar">
        <div class="search-wrap">
          ${ICONS.search}
          <input id="tx-search" class="input" type="text" value="${escapeHtml(f.search)}" placeholder="${escapeHtml(t('searchTx'))}" />
        </div>
        <select id="tx-type" class="select" style="width:auto;min-width:165px;">
          <option value="all" ${f.type === 'all' ? 'selected' : ''}>${t('txFilterAll')}</option>
          <option value="in" ${f.type === 'in' ? 'selected' : ''}>${t('txTypeIn')}</option>
          <option value="out" ${f.type === 'out' ? 'selected' : ''}>${t('txTypeOut')}</option>
        </select>
        <select id="tx-reason" class="select" style="width:auto;min-width:170px;">
          <option value="all" ${f.reason === 'all' ? 'selected' : ''}>${t('txReasonAll')}</option>
          <option value="purchase" ${f.reason === 'purchase' ? 'selected' : ''}>${t('reason_purchase')}</option>
          <option value="sale" ${f.reason === 'sale' ? 'selected' : ''}>${t('reason_sale')}</option>
          <option value="write_off" ${f.reason === 'write_off' ? 'selected' : ''}>${t('reason_write_off')}</option>
          <option value="return_in" ${f.reason === 'return_in' ? 'selected' : ''}>${t('reason_return_in')}</option>
        </select>
        <input id="tx-date-from" class="input" type="date" style="width:auto;" value="${escapeHtml(f.date_from)}" />
        <input id="tx-date-to" class="input" type="date" style="width:auto;" value="${escapeHtml(f.date_to)}" />
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>${t('colDate')}</th>
              <th>${t('colType')}</th>
              <th>${t('colProduct')}</th>
              <th>${t('colQty')}</th>
              <th>${t('colAmount')}</th>
              <th>${t('colStockAfter')}</th>
              <th>${t('colUser')}</th>
              <th>${t('colNote')}</th>
            </tr>
          </thead>
          <tbody>
            ${
              state.transactions.length === 0
                ? `<tr><td colspan="8" class="empty-state">${t('noTransactions')}</td></tr>`
                : state.transactions
                    .map((tx) => {
                      const isIn = tx.type === 'in';
                      const badgeCls = isIn
                        ? 'badge-emerald'
                        : tx.reason === 'write_off'
                          ? 'badge-amber'
                          : 'badge-rose';
                      return `
                <tr>
                  <td class="mono" style="font-size:12px;white-space:nowrap;">${escapeHtml(tx.transaction_date)}</td>
                  <td>
                    <span class="badge ${badgeCls}">${isIn ? '+ KIRIM' : '- CHIQIM'}</span>
                    <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">${t(`reason_${tx.reason}`)}</div>
                  </td>
                  <td>
                    <div style="font-weight:600;">${escapeHtml(tx.product_name)}</div>
                    <div class="mono" style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(tx.product_sku)}</div>
                  </td>
                  <td class="num" style="font-weight:700;color:${isIn ? 'var(--emerald)' : 'var(--rose)'};">
                    ${isIn ? '+' : '-'}${escapeHtml(formatQty(tx.quantity, tx.product_unit, state.lang))}
                  </td>
                  <td class="num" style="font-weight:600;">${escapeHtml(formatMoney(tx.total_amount, state.lang))}</td>
                  <td class="num">${escapeHtml(formatQty(tx.stock_after, tx.product_unit, state.lang))}</td>
                  <td style="font-size:12.5px;">${escapeHtml(tx.user_name)}</td>
                  <td style="font-size:12.5px;color:var(--text-secondary);max-width:220px;">${escapeHtml(tx.note || '—')}</td>
                </tr>
              `;
                    })
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAnalyticsView() {
  const d = state.dashboard;
  if (!d) return '';
  const ds = d.daily_summary;
  const maxCatVal = Math.max(1, ...d.categories.map((c) => Number(c.stock_value) || 0));

  return `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 class="panel-title">${t('navAnalytics')}</h3>
          <div class="panel-sub">${t('topTodayTitle')}</div>
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <label style="font-size:12.5px;color:var(--text-secondary);font-weight:600;">${t('selectedDate')}:</label>
          <input id="analytics-date" class="input" type="date" style="width:auto;" value="${escapeHtml(state.analyticsDate)}" />
          <div class="segmented">
            ${[7, 14, 30]
              .map(
                (r) =>
                  `<button type="button" class="${state.analyticsRange === r ? 'active' : ''}" data-range="${r}">${r}d</button>`
              )
              .join('')}
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">${t('revenue')} (${escapeHtml(ds.date)})</span>
          <div class="kpi-value num" style="font-size:21px;color:var(--emerald);">${escapeHtml(formatMoney(ds.sales_revenue, state.lang))}</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">${t('soldUnits')}</span>
          <div class="kpi-value num">${ds.sales_units}</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">${t('kirimTotal')}</span>
          <div class="kpi-value num">${ds.kirim_units}</div>
          <div class="kpi-meta num">${escapeHtml(formatMoney(ds.kirim_cost, state.lang))}</div>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">${t('writeOffTotal')}</span>
          <div class="kpi-value num">${ds.write_off_units}</div>
        </div>
      </div>
    </div>

    <div class="grid-equal">
      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">${t('topTodayTitle')} (${escapeHtml(ds.date)})</h3>
        </div>
        ${renderTopSellersList(d.top_selling_today)}
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3 class="panel-title">${t('topPeriodTitle')} (${t('periodDays', state.analyticsRange)})</h3>
        </div>
        ${renderTopSellersList(d.top_selling_period)}
      </div>
    </div>

    <div class="panel">
      <div class="panel-header">
        <h3 class="panel-title">${t('categoryBreakdown')}</h3>
      </div>
      <div class="rank-list">
        ${d.categories
          .map((c) => {
            const pct = Math.round(((Number(c.stock_value) || 0) / maxCatVal) * 100);
            return `
              <div class="rank-item">
                <div class="rank-info">
                  <div style="display:flex;justify-content:space-between;gap:10px;">
                    <strong>${t(`cat_${c.category}`)}</strong>
                    <span class="num" style="font-weight:700;">${escapeHtml(formatMoney(c.stock_value, state.lang))}</span>
                  </div>
                  <div class="rank-sub">${c.product_count} ${t('productsCount')} · ${c.total_units} units</div>
                  <div class="rank-bar-wrap"><div class="rank-bar" style="width:${pct}%"></div></div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

/* ==================== MAIN APP SHELL ==================== */
function renderAppShell() {
  const navItems = [
    { id: 'dashboard', label: t('navDashboard'), icon: ICONS.dashboard },
    { id: 'products', label: t('navProducts'), icon: ICONS.box },
    {
      id: 'expiry',
      label: t('navExpiry'),
      icon: ICONS.tag,
      badge: (state.dashboard?.expiry_alerts || []).length || null,
    },
    { id: 'transactions', label: t('navTransactions'), icon: ICONS.arrows },
    { id: 'analytics', label: t('navAnalytics'), icon: ICONS.chart },
  ];

  const activeNav = navItems.find((n) => n.id === state.view) || navItems[0];
  const initials = (state.user?.full_name || state.user?.username || 'U')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  let mainContent = '';
  if (state.view === 'dashboard') mainContent = renderDashboardView();
  else if (state.view === 'products') mainContent = renderProductsView();
  else if (state.view === 'expiry') mainContent = renderExpiryView();
  else if (state.view === 'transactions') mainContent = renderTransactionsView();
  else if (state.view === 'analytics') mainContent = renderAnalyticsView();

  return `
    <div class="app-shell">
      <div class="sidebar-overlay ${state.mobileMenuOpen ? 'open' : ''}" id="sidebar-overlay"></div>
      <aside class="sidebar ${state.mobileMenuOpen ? 'open' : ''}">
        <div class="brand-row" style="margin-bottom:14px;padding:0 6px;">
          <div class="brand-icon">OX</div>
          <div>
            <div class="brand-title">${t('brandName')}</div>
            <div class="brand-sub">${t('brandSub')}</div>
          </div>
        </div>

        <nav class="sidebar-nav">
          ${navItems
            .map(
              (item) => `
            <button type="button" class="nav-item ${state.view === item.id ? 'active' : ''}" data-nav="${item.id}">
              <span class="nav-item-left">${item.icon}<span>${escapeHtml(item.label)}</span></span>
              ${item.badge ? `<span class="nav-badge">${item.badge}</span>` : ''}
            </button>
          `
            )
            .join('')}
        </nav>

        <div class="sidebar-footer">
          <div class="user-pill">
            <div class="user-avatar">${escapeHtml(initials)}</div>
            <div class="user-meta">
              <div class="user-name">${escapeHtml(state.user?.full_name || state.user?.username)}</div>
              <div class="user-role">${state.user?.role === 'admin' ? t('roleAdmin') : t('roleManager')}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" id="open-pass-modal-btn" class="btn btn-sm" style="flex:1;">
              ${ICONS.key} <span>${t('changePassword')}</span>
            </button>
            <button type="button" id="logout-btn" class="btn btn-sm btn-rose-soft" title="${t('logout')}">
              ${ICONS.logout}
            </button>
          </div>
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <div class="topbar-left">
            <button type="button" class="mobile-menu-btn" id="mobile-menu-btn">${ICONS.menu}</button>
            <div>
              <h1 class="page-title">${escapeHtml(activeNav.label)}</h1>
              <div class="page-subtitle mono">${escapeHtml(getTodayStr())}</div>
            </div>
          </div>

          <div class="topbar-right">
            <button type="button" class="btn btn-sm btn-emerald-soft" data-open-tx="in">
              ${ICONS.plus} <span>${t('quickKirim')}</span>
            </button>
            <button type="button" class="btn btn-sm btn-rose-soft" data-open-tx="out">
              ${ICONS.minus} <span>${t('quickChiqim')}</span>
            </button>
            <button type="button" class="btn btn-sm btn-primary" id="open-add-product-btn">
              ${ICONS.plus} <span>${t('addProduct')}</span>
            </button>
            ${renderThemeLangControls()}
          </div>
        </header>

        <main class="content">
          ${mainContent}
        </main>
      </div>
    </div>
  `;
}

/* ==================== MODALS ==================== */
function closeModal() {
  document.getElementById('modal-root').innerHTML = '';
}

function openProductModal(product = null) {
  const isEdit = Boolean(product);
  const p = product || {
    name: '',
    sku: '',
    category: 'drinks',
    unit: 'dona',
    purchase_price: '',
    selling_price: '',
    discount_percent: 0,
    quantity: '',
    min_stock: 10,
    expiry_date: '',
    supplier: '',
    notes: '',
  };

  document.getElementById('modal-root').innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-card">
        <div class="modal-header">
          <h3 class="modal-title">${isEdit ? t('editProduct') : t('addProduct')}</h3>
          <button type="button" class="btn btn-sm" id="modal-close-btn">✕</button>
        </div>

        <form id="product-form" style="display:flex;flex-direction:column;gap:14px;">
          <div class="form-grid-2">
            <div class="field">
              <label>${t('productName')} *</label>
              <input name="name" class="input" required value="${escapeHtml(p.name)}" />
            </div>
            <div class="field">
              <label>${t('skuCode')}</label>
              <input name="sku" class="input mono" value="${escapeHtml(p.sku)}" placeholder="${escapeHtml(t('skuPlaceholder'))}" />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label>${t('category')}</label>
              <select name="category" class="select">
                ${CATEGORIES.map(
                  (c) => `<option value="${c}" ${p.category === c ? 'selected' : ''}>${t(`cat_${c}`)}</option>`
                ).join('')}
              </select>
            </div>
            <div class="field">
              <label>${t('unit')}</label>
              <select name="unit" class="select">
                ${UNITS.map(
                  (u) => `<option value="${u}" ${p.unit === u ? 'selected' : ''}>${t(`unit_${u}`)}</option>`
                ).join('')}
              </select>
            </div>
          </div>

          <div class="form-grid-3">
            <div class="field">
              <label>${t('purchasePrice')}</label>
              <input name="purchase_price" type="number" min="0" step="100" class="input num" required value="${escapeHtml(p.purchase_price)}" />
            </div>
            <div class="field">
              <label>${t('sellingPrice')}</label>
              <input name="selling_price" type="number" min="0" step="100" class="input num" required value="${escapeHtml(p.selling_price)}" />
            </div>
            <div class="field">
              <label>${t('discountPercent')}</label>
              <input name="discount_percent" type="number" min="0" max="95" class="input num" value="${escapeHtml(p.discount_percent ?? 0)}" />
            </div>
          </div>

          <div class="form-grid-3">
            ${
              !isEdit
                ? `
              <div class="field">
                <label>${t('initialQty')}</label>
                <input name="quantity" type="number" min="0" step="0.1" class="input num" value="${escapeHtml(p.quantity)}" />
              </div>
            `
                : `
              <div class="field">
                <label>${t('colStock')}</label>
                <input class="input num" disabled value="${escapeHtml(formatQty(p.quantity, p.unit, state.lang))}" />
              </div>
            `
            }
            <div class="field">
              <label>${t('minStock')}</label>
              <input name="min_stock" type="number" min="0" step="1" class="input num" value="${escapeHtml(p.min_stock ?? 5)}" />
            </div>
            <div class="field">
              <label>${t('expiryDate')}</label>
              <input name="expiry_date" type="date" class="input" value="${escapeHtml(p.expiry_date || '')}" />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label>${t('supplier')}</label>
              <input name="supplier" class="input" value="${escapeHtml(p.supplier || '')}" />
            </div>
            <div class="field">
              <label>${t('notes')}</label>
              <input name="notes" class="input" value="${escapeHtml(p.notes || '')}" />
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn" id="modal-cancel-btn">${t('cancel')}</button>
            <button type="submit" class="btn btn-primary">${t('save')}</button>
          </div>
        </form>
      </div>
    </div>
  `;

  document.getElementById('modal-close-btn').onclick = closeModal;
  document.getElementById('modal-cancel-btn').onclick = closeModal;
  document.getElementById('modal-backdrop').onclick = (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  };

  document.getElementById('product-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = Object.fromEntries(fd.entries());
    try {
      if (isEdit) {
        await api(`/api/products/${p.id}`, { method: 'PUT', body: payload });
      } else {
        await api('/api/products', { method: 'POST', body: payload });
      }
      closeModal();
      showToast(t('toastSaved'), 'success');
      await loadAllData();
    } catch (err) {
      showToast(translateError(err), 'error');
    }
  };
}

function openTransactionModal(type = 'in', defaultProductId = null, defaultReason = null) {
  if (state.products.length === 0) {
    showToast(t('addProduct'), 'info');
    return;
  }

  const initialProduct =
    state.products.find((p) => p.id === Number(defaultProductId)) || state.products[0];
  const reasons =
    type === 'in'
      ? ['purchase', 'return_in', 'adjustment']
      : ['sale', 'write_off', 'adjustment'];
  const selectedReason = defaultReason && reasons.includes(defaultReason) ? defaultReason : reasons[0];

  const getDefaultPrice = (prod, r) => {
    if (!prod) return 0;
    if (type === 'in' || r === 'write_off') return prod.purchase_price;
    return prod.effective_price;
  };

  document.getElementById('modal-root').innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-card">
        <div class="modal-header">
          <h3 class="modal-title">${type === 'in' ? t('txModalInTitle') : t('txModalOutTitle')}</h3>
          <button type="button" class="btn btn-sm" id="modal-close-btn">✕</button>
        </div>

        <form id="tx-form" style="display:flex;flex-direction:column;gap:14px;">
          <div class="field">
            <label>${t('selectProduct')} *</label>
            <select name="product_id" id="tx-product-select" class="select">
              ${state.products
                .map(
                  (p) =>
                    `<option value="${p.id}" ${p.id === initialProduct.id ? 'selected' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.sku)}) — ${escapeHtml(formatQty(p.quantity, p.unit, state.lang))}</option>`
                )
                .join('')}
            </select>
          </div>

          <div id="tx-stock-hint" style="font-size:12.5px;color:var(--text-secondary);"></div>

          <div class="form-grid-2">
            <div class="field">
              <label>${t('txReason')}</label>
              <select name="reason" id="tx-reason-select" class="select">
                ${reasons
                  .map(
                    (r) =>
                      `<option value="${r}" ${r === selectedReason ? 'selected' : ''}>${t(`reason_${r}`)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label>${t('txQuantity')} *</label>
              <input name="quantity" id="tx-qty-input" type="number" min="0.01" step="0.01" class="input num" required value="1" />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label>${t('txUnitPrice')}</label>
              <input name="unit_price" id="tx-price-input" type="number" min="0" step="100" class="input num" required value="${getDefaultPrice(initialProduct, selectedReason)}" />
            </div>
            <div class="field">
              <label>${t('txTotalAuto')}</label>
              <input id="tx-total-preview" class="input num" disabled value="${escapeHtml(formatMoney(getDefaultPrice(initialProduct, selectedReason), state.lang))}" />
            </div>
          </div>

          ${
            type === 'in'
              ? `
            <div class="field">
              <label>${t('txNewExpiry')}</label>
              <input name="new_expiry_date" type="date" class="input" />
            </div>
          `
              : ''
          }

          <div class="field">
            <label>${t('notes')}</label>
            <input name="note" class="input" placeholder="${escapeHtml(t('txNotePlaceholder'))}" />
          </div>

          <div class="modal-footer">
            <button type="button" class="btn" id="modal-cancel-btn">${t('cancel')}</button>
            <button type="submit" class="btn ${type === 'in' ? 'btn-emerald' : 'btn-primary'}">${t('submitTx')}</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const prodSelect = document.getElementById('tx-product-select');
  const reasonSelect = document.getElementById('tx-reason-select');
  const qtyInput = document.getElementById('tx-qty-input');
  const priceInput = document.getElementById('tx-price-input');
  const totalPreview = document.getElementById('tx-total-preview');
  const stockHint = document.getElementById('tx-stock-hint');

  function syncTotal() {
    const q = Number(qtyInput.value) || 0;
    const pr = Number(priceInput.value) || 0;
    totalPreview.value = formatMoney(Math.round(q * pr), state.lang);
  }

  function syncProductMeta(updatePrice = true) {
    const prod = state.products.find((p) => p.id === Number(prodSelect.value));
    if (!prod) return;
    stockHint.innerHTML = `${t('availableStock')}: <strong class="num">${escapeHtml(formatQty(prod.quantity, prod.unit, state.lang))}</strong>${
      prod.discount_percent > 0
        ? ` · <span class="badge badge-emerald">-${prod.discount_percent}%</span>`
        : ''
    }`;
    if (updatePrice) {
      priceInput.value = getDefaultPrice(prod, reasonSelect.value);
    }
    syncTotal();
  }

  prodSelect.onchange = () => syncProductMeta(true);
  reasonSelect.onchange = () => syncProductMeta(true);
  qtyInput.oninput = syncTotal;
  priceInput.oninput = syncTotal;
  syncProductMeta(false);

  document.getElementById('modal-close-btn').onclick = closeModal;
  document.getElementById('modal-cancel-btn').onclick = closeModal;
  document.getElementById('modal-backdrop').onclick = (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  };

  document.getElementById('tx-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = { ...Object.fromEntries(fd.entries()), type };
    try {
      await api('/api/transactions', { method: 'POST', body: payload });
      closeModal();
      showToast(t('toastTxCreated'), 'success');
      await loadAllData();
    } catch (err) {
      showToast(translateError(err), 'error');
    }
  };
}

function openPasswordModal() {
  document.getElementById('modal-root').innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-card" style="max-width:420px;">
        <div class="modal-header">
          <h3 class="modal-title">${t('changePassword')}</h3>
          <button type="button" class="btn btn-sm" id="modal-close-btn">✕</button>
        </div>
        <form id="pass-form" style="display:flex;flex-direction:column;gap:14px;">
          <div class="field">
            <label>${t('currentPassword')}</label>
            <input name="current_password" type="password" class="input" required />
          </div>
          <div class="field">
            <label>${t('newPassword')}</label>
            <input name="new_password" type="password" class="input" required minlength="4" />
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" id="modal-cancel-btn">${t('cancel')}</button>
            <button type="submit" class="btn btn-primary">${t('save')}</button>
          </div>
        </form>
      </div>
    </div>
  `;
  document.getElementById('modal-close-btn').onclick = closeModal;
  document.getElementById('modal-cancel-btn').onclick = closeModal;
  document.getElementById('modal-backdrop').onclick = (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  };
  document.getElementById('pass-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/auth/change-password', {
        method: 'POST',
        body: Object.fromEntries(fd.entries()),
      });
      closeModal();
      showToast(t('toastPasswordChanged'), 'success');
    } catch (err) {
      showToast(translateError(err), 'error');
    }
  };
}

/* ==================== RENDER & EVENT WIRING ==================== */
let searchTimer = null;

function render() {
  const root = document.getElementById('app');
  if (!state.token || !state.user) {
    root.innerHTML = renderAuth();
    bindAuthEvents();
    return;
  }

  root.innerHTML = renderAppShell();
  bindAppEvents();
}

function bindCommonControls() {
  document.querySelectorAll('[data-set-lang]').forEach((btn) => {
    btn.onclick = () => setLang(btn.getAttribute('data-set-lang'));
  });
  document.querySelectorAll('[data-set-theme]').forEach((btn) => {
    btn.onclick = () => setTheme(btn.getAttribute('data-set-theme'));
  });
}

function bindAuthEvents() {
  bindCommonControls();

  document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.onclick = () => {
      state.authTab = btn.getAttribute('data-auth-tab');
      render();
    };
  });

  const fillBtn = document.getElementById('fill-demo-btn');
  if (fillBtn) {
    fillBtn.onclick = () => {
      document.getElementById('auth-username').value = 'admin';
      document.getElementById('auth-password').value = 'admin123';
    };
  }

  const form = document.getElementById('auth-form');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const body = Object.fromEntries(fd.entries());
      const endpoint = state.authTab === 'login' ? '/api/auth/login' : '/api/auth/register';
      try {
        const res = await api(endpoint, { method: 'POST', body });
        state.token = res.token;
        state.user = res.user;
        localStorage.setItem('ombor_token', res.token);
        await loadAllData();
      } catch (err) {
        showToast(translateError(err), 'error');
      }
    };
  }
}

function bindAppEvents() {
  bindCommonControls();

  // Sidebar & Mobile Menu
  const menuBtn = document.getElementById('mobile-menu-btn');
  if (menuBtn) {
    menuBtn.onclick = () => {
      state.mobileMenuOpen = !state.mobileMenuOpen;
      render();
    };
  }
  const overlay = document.getElementById('sidebar-overlay');
  if (overlay) {
    overlay.onclick = () => {
      state.mobileMenuOpen = false;
      render();
    };
  }

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.onclick = () => {
      state.view = btn.getAttribute('data-nav');
      state.mobileMenuOpen = false;
      render();
    };
  });

  document.getElementById('logout-btn').onclick = () => logout(true);
  document.getElementById('open-pass-modal-btn').onclick = openPasswordModal;
  document.getElementById('open-add-product-btn').onclick = () => openProductModal(null);

  document.querySelectorAll('[data-open-tx]').forEach((btn) => {
    btn.onclick = () => {
      const type = btn.getAttribute('data-open-tx');
      const pid = btn.getAttribute('data-product-id');
      const reason = btn.getAttribute('data-reason');
      openTransactionModal(type, pid, reason);
    };
  });

  // Discount actions
  document.querySelectorAll('[data-apply-discount]').forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.getAttribute('data-apply-discount');
      const discount = Number(btn.getAttribute('data-discount'));
      try {
        await api(`/api/products/${id}/discount`, {
          method: 'PATCH',
          body: { discount_percent: discount },
        });
        showToast(t('toastDiscountApplied'), 'success');
        await loadAllData();
      } catch (err) {
        showToast(translateError(err), 'error');
      }
    };
  });

  document.querySelectorAll('[data-apply-custom-discount]').forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.getAttribute('data-apply-custom-discount');
      const input = document.querySelector(`[data-custom-discount-input="${id}"]`);
      const discount = Math.min(95, Math.max(0, Number(input?.value) || 0));
      try {
        await api(`/api/products/${id}/discount`, {
          method: 'PATCH',
          body: { discount_percent: discount },
        });
        showToast(t('toastDiscountApplied'), 'success');
        await loadAllData();
      } catch (err) {
        showToast(translateError(err), 'error');
      }
    };
  });

  const bulkHandler = async () => {
    try {
      const res = await api('/api/products/apply-suggested-discounts', { method: 'POST' });
      showToast(t('toastBulkDiscount', res.updated_count || 0), 'success');
      await loadAllData();
    } catch (err) {
      showToast(translateError(err), 'error');
    }
  };
  const dashBulk = document.getElementById('dash-apply-all-discounts');
  if (dashBulk) dashBulk.onclick = bulkHandler;
  const expBulk = document.getElementById('apply-all-discounts-btn');
  if (expBulk) expBulk.onclick = bulkHandler;

  // Product table actions
  document.querySelectorAll('[data-edit-product]').forEach((btn) => {
    btn.onclick = () => {
      const id = Number(btn.getAttribute('data-edit-product'));
      const prod = state.products.find((p) => p.id === id);
      if (prod) openProductModal(prod);
    };
  });

  document.querySelectorAll('[data-delete-product]').forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm(t('deleteConfirm'))) return;
      const id = btn.getAttribute('data-delete-product');
      try {
        await api(`/api/products/${id}`, { method: 'DELETE' });
        showToast(t('toastDeleted'), 'success');
        await loadAllData();
      } catch (err) {
        showToast(translateError(err), 'error');
      }
    };
  });

  // Product filters
  const prodSearch = document.getElementById('prod-search');
  if (prodSearch) {
    prodSearch.oninput = (e) => {
      state.productFilters.search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(async () => {
        await refreshProducts();
        render();
        const el = document.getElementById('prod-search');
        if (el) {
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }
      }, 220);
    };
  }
  const bindProdSelect = (id, key) => {
    const el = document.getElementById(id);
    if (el) {
      el.onchange = async (e) => {
        state.productFilters[key] = e.target.value;
        await refreshProducts();
        render();
      };
    }
  };
  bindProdSelect('prod-cat', 'category');
  bindProdSelect('prod-stock', 'stock_status');
  bindProdSelect('prod-expiry', 'expiry_status');
  bindProdSelect('prod-sort', 'sort');

  // Transaction filters
  const txSearch = document.getElementById('tx-search');
  if (txSearch) {
    txSearch.oninput = (e) => {
      state.txFilters.search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(async () => {
        await refreshTransactions();
        render();
        const el = document.getElementById('tx-search');
        if (el) {
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }
      }, 220);
    };
  }
  const bindTxFilter = (id, key) => {
    const el = document.getElementById(id);
    if (el) {
      el.onchange = async (e) => {
        state.txFilters[key] = e.target.value;
        await refreshTransactions();
        render();
      };
    }
  };
  bindTxFilter('tx-type', 'type');
  bindTxFilter('tx-reason', 'reason');
  bindTxFilter('tx-date-from', 'date_from');
  bindTxFilter('tx-date-to', 'date_to');

  const exportCsvBtn = document.getElementById('export-csv-btn');
  if (exportCsvBtn) {
    exportCsvBtn.onclick = async () => {
      try {
        const res = await fetch(buildTxQuery().replace('/api/transactions', '/api/transactions/export'), {
          headers: { Authorization: `Bearer ${state.token}` },
        });
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ombor-kirim-chiqim-${getTodayStr()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      } catch {
        showToast(t('errGENERIC'), 'error');
      }
    };
  }

  // Analytics controls
  const analyticsDate = document.getElementById('analytics-date');
  if (analyticsDate) {
    analyticsDate.onchange = async (e) => {
      state.analyticsDate = e.target.value || getTodayStr();
      await refreshDashboard();
      render();
    };
  }
  document.querySelectorAll('[data-range]').forEach((btn) => {
    btn.onclick = async () => {
      state.analyticsRange = Number(btn.getAttribute('data-range'));
      await refreshDashboard();
      render();
    };
  });
}

/* ==================== BOOTSTRAP ==================== */
async function bootstrap() {
  applyThemeAndLang();
  if (state.token) {
    try {
      const me = await api('/api/auth/me');
      state.user = me.user;
      await loadAllData();
      return;
    } catch {
      state.token = null;
      state.user = null;
      localStorage.removeItem('ombor_token');
    }
  }
  render();
}

bootstrap();
