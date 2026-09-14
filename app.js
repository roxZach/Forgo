import { initializeApp } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-app.js";
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-firestore.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-analytics.js";

const firebaseConfig = {
  apiKey: "AIzaSyBd81HgcAAXcdd39EzLBjyxw76vPsTCRao",
  authDomain: "forgo-cf837.firebaseapp.com",
  projectId: "forgo-cf837",
  storageBucket: "forgo-cf837.firebasestorage.app",
  messagingSenderId: "297565642068",
  appId: "1:297565642068:web:0fcdc970e19589e5a7fcc1",
  measurementId: "G-1FDW1WSDBD"
};

let app, auth, db, provider;
let currentUser = null;

try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  provider = new GoogleAuthProvider();
} catch (error) {
  console.warn("Firebase is not fully configured. We will use local storage for now.", error);
}


// STATE
let subs = JSON.parse(localStorage.getItem('forgo_subs') || '[]');
let settings = JSON.parse(localStorage.getItem('forgo_settings') || '{"currency":"$","browser":true,"trial":true,"renew":true,"price":false}');
let currentFilter = 'all';
let currentSearch = '';
let editingId = null;
let selectedEmoji = '📺';
let selectedColor = '#3dd68c';
let isTrial = false;
let notifications = JSON.parse(localStorage.getItem('forgo_notifs') || '[]');

// No sample data for new users

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }
function addDays(d, n) { let r = new Date(d); r.setDate(r.getDate()+n); return r.toISOString().split('T')[0]; }


async function save() {
  localStorage.setItem('forgo_subs', JSON.stringify(subs));
  localStorage.setItem('forgo_settings', JSON.stringify(settings));
  localStorage.setItem('forgo_notifs', JSON.stringify(notifications));
  if (currentUser && db) {
    try {
      const cleanSubs = JSON.parse(JSON.stringify(subs));
      const cleanSettings = JSON.parse(JSON.stringify(settings));
      const cleanNotifs = JSON.parse(JSON.stringify(notifications));
      
      await setDoc(doc(db, "users", currentUser.uid), {
        subs: cleanSubs,
        settings: cleanSettings,
        notifications: cleanNotifs,
        updatedAt: Date.now()
      });
    } catch (e) {
      console.error("Error saving to Firestore", e);
      if (typeof toast === 'function') toast("Error saving to cloud", "red");
    }
  }
}


function cur() { return settings.currency || '$'; }

// Lightweight tween for stat numbers — skipped entirely when the user prefers reduced motion.
const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const countState = {};
function animateNumber(id, target, prefix = '', decimals = 2) {
  const el = document.getElementById(id);
  if (!el) return;
  if (reduceMotion()) { el.textContent = prefix + target.toFixed(decimals); countState[id] = target; return; }
  const start = countState[id] ?? 0;
  if (start === target) { el.textContent = prefix + target.toFixed(decimals); return; }
  const startTime = performance.now();
  const dur = 450;
  cancelAnimationFrame(el._raf);
  function tick(now) {
    const p = Math.min(1, (now - startTime) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = prefix + (start + (target - start) * eased).toFixed(decimals);
    if (p < 1) { el._raf = requestAnimationFrame(tick); }
    else { el.textContent = prefix + target.toFixed(decimals); countState[id] = target; }
  }
  el._raf = requestAnimationFrame(tick);
}

// NOTIFICATIONS ENGINE
function buildNotifications() {
  notifications = [];
  const today = new Date();
  subs.forEach(s => {
    if (!s.active) return;
    const billing = new Date(s.date);
    const daysUntil = Math.round((billing - today) / 86400000);
    if (s.trial && s.trialDate) {
      const trial = new Date(s.trialDate);
      const td = Math.round((trial - today) / 86400000);
      if (td <= 7 && td >= 0) {
        notifications.push({ id: uid(), type: 'trial', title: `${s.name} trial ends in ${td} days`, sub: `${s.name} will auto-charge ${cur()}${s.amount}/${s.cycle}`, time: 'Just now', color: '#f5a623', read: false, subId: s.id });
      }
    }
    if (!s.trial && daysUntil <= 7 && daysUntil >= 0) {
      notifications.push({ id: uid(), type: 'renew', title: `${s.name} renews in ${daysUntil} days`, sub: `${cur()}${s.amount}/${s.cycle} on ${s.date}`, time: 'Just now', color: '#4fa3e0', read: false, subId: s.id });
    }
  });
  renderNotifList();
  updateNotifDot();
}

function renderNotifList() {
  const el = document.getElementById('notif-list');
  if (!notifications.length) {
    el.innerHTML = '<div class="notif-empty">🎉 You\'re all caught up!</div>';
    return;
  }
  el.innerHTML = notifications.slice(0,8).map(n => `
    <div class="notif-item" onclick="markRead('${n.id}')">
      <div class="notif-dot2" style="background:${n.color}${n.read?';opacity:0.3':''}"></div>
      <div class="notif-content">
        <div class="notif-title" style="${n.read?'color:var(--text3)':''}">${n.title}</div>
        <div class="notif-time">${n.sub}</div>
      </div>
    </div>
  `).join('');
}

function updateNotifDot() {
  const dot = document.getElementById('notif-dot');
  const unread = notifications.filter(n => !n.read).length;
  dot.style.display = unread ? 'block' : 'none';
}

window.markRead = function markRead(id) {
  const n = notifications.find(n => n.id === id);
  if (n) n.read = true;
  save(); renderNotifList(); updateNotifDot();
}

window.markAllRead = function markAllRead() {
  notifications.forEach(n => n.read = true);
  save(); renderNotifList(); updateNotifDot();
}

window.toggleNotif = function toggleNotif() {
  const p = document.getElementById('notif-panel');
  p.classList.toggle('open');
}

document.addEventListener('click', e => {
  const p = document.getElementById('notif-panel');
  const btn = document.getElementById('notif-btn');
  if (!p.contains(e.target) && !btn.contains(e.target)) p.classList.remove('open');
});

// REQUEST BROWSER PERMISSIONS
function requestNotifPerm() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().then(p => {
      if (p === 'granted') sendBrowserNotif('Forgo', 'Notifications enabled! You\'ll be alerted before renewals.');
    });
  }
}

function sendBrowserNotif(title, body) {
  if ('Notification' in window && Notification.permission === 'granted' && settings.browser) {
    new Notification(title, { body, icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="%233dd68c"/><text x="50%" y="60%" text-anchor="middle" font-size="18">St</text></svg>' });
  }
}

// STATS
function updateStats() {
  const active = subs.filter(s => s.active);
  let monthly = 0;
  active.forEach(s => {
    if (s.cycle === 'month') monthly += s.amount;
    else if (s.cycle === 'year') monthly += s.amount / 12;
    else if (s.cycle === 'week') monthly += s.amount * 4.33;
  });
  const yearly = monthly * 12;
  const today = new Date();
  const renewals = subs.filter(s => {
    if (!s.active) return false;
    const d = Math.round((new Date(s.date) - today) / 86400000);
    return d >= 0 && d <= 7;
  }).length;

  animateNumber('stat-monthly', monthly, cur(), 2);
  animateNumber('stat-yearly', yearly, cur(), 2);
  animateNumber('stat-active', active.length, '', 0);
  animateNumber('stat-renewals', renewals, '', 0);

  // analytics
  let biggest = null, biggestAmt = 0;
  active.forEach(s => {
    let m = s.amount;
    if (s.cycle === 'year') m /= 12;
    if (s.cycle === 'week') m *= 4.33;
    if (m > biggestAmt) { biggestAmt = m; biggest = s; }
  });
  const trials = subs.filter(s => s.trial && s.trialDate).length;
  const paused = subs.filter(s => !s.active).length;
  let pausedMonthly = 0;
  subs.filter(s => !s.active).forEach(s => {
    if (s.cycle === 'month') pausedMonthly += s.amount;
    else if (s.cycle === 'year') pausedMonthly += s.amount / 12;
    else if (s.cycle === 'week') pausedMonthly += s.amount * 4.33;
  });
  const bn = document.getElementById('an-biggest');
  const bnm = document.getElementById('an-biggest-name');
  if (bn) { bn.textContent = biggest ? cur() + biggestAmt.toFixed(2)+'/mo' : '—'; if(bnm) bnm.textContent = biggest ? biggest.name : 'none'; }
  if (document.getElementById('an-trials')) document.getElementById('an-trials').textContent = trials;
  if (document.getElementById('an-paused')) document.getElementById('an-paused').textContent = paused;
  if (document.getElementById('an-save')) document.getElementById('an-save').textContent = cur() + pausedMonthly.toFixed(2) + '/mo';

  // chart
  buildSpendChart(monthly);
  buildBreakdown(active);
}

function buildSpendChart(current) {
  const el = document.getElementById('spend-chart');
  if (!el) return;
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const thisM = new Date().getMonth();
  const values = months.map((_, i) => {
    if (i === thisM) return current;
    if (i < thisM) return current * (0.7 + Math.random() * 0.4);
    return 0;
  });
  const max = Math.max(...values);
  el.innerHTML = months.map((m, i) => {
    const h = max > 0 ? Math.round((values[i] / max) * 70) : 0;
    const active = i === thisM;
    return `<div class="chart-col">
      <div class="chart-bar-wrap"><div class="chart-bar ${active?'active':''}" style="height:${h}px"></div></div>
      <div class="chart-label">${m}</div>
    </div>`;
  }).join('');
}

function buildBreakdown(active) {
  const el = document.getElementById('breakdown-list');
  if (!el) return;
  const sorted = [...active].sort((a,b) => {
    const am = a.cycle==='year'?a.amount/12:a.cycle==='week'?a.amount*4.33:a.amount;
    const bm = b.cycle==='year'?b.amount/12:b.cycle==='week'?b.amount*4.33:b.amount;
    return bm - am;
  });
  let totalM = 0;
  sorted.forEach(s => { let m=s.amount; if(s.cycle==='year')m/=12; if(s.cycle==='week')m*=4.33; totalM+=m; });
  el.innerHTML = sorted.slice(0,8).map(s => {
    let m=s.amount; if(s.cycle==='year')m/=12; if(s.cycle==='week')m*=4.33;
    const pct = totalM > 0 ? Math.round((m/totalM)*100) : 0;
    return `<div class="settings-row">
      <div style="display:flex;align-items:center;gap:12px">
        <div style="width:32px;height:32px;border-radius:8px;background:${s.color}22;display:flex;align-items:center;justify-content:center;font-size:16px">${s.icon}</div>
        <div>
          <div style="font-size:14px;font-weight:500">${s.name}</div>
          <div style="font-size:12px;color:var(--text3)">${pct}% of total spend</div>
        </div>
      </div>
      <div style="text-align:right">
        <div style="font-size:14px;font-weight:600">${cur()}${m.toFixed(2)}/mo</div>
        <div style="height:4px;width:80px;background:var(--bg4);border-radius:2px;margin-top:6px">
          <div style="height:100%;width:${pct}%;background:${s.color};border-radius:2px;transition:width 0.5s"></div>
        </div>
      </div>
    </div>`;
  }).join('');
}

// ALERT
function updateAlertBar() {
  const today = new Date();
  let urgent = null, minDays = 999;
  subs.forEach(s => {
    if (!s.active) return;
    const ref = s.trial && s.trialDate ? s.trialDate : s.date;
    const d = Math.round((new Date(ref) - today) / 86400000);
    if (d >= 0 && d <= 3 && d < minDays) { minDays = d; urgent = s; }
  });
  const bar = document.getElementById('alert-bar');
  if (urgent) {
    const isTrial = urgent.trial && urgent.trialDate;
    document.getElementById('alert-title').textContent = isTrial
      ? `⚠ ${urgent.name} free trial ends in ${minDays} day${minDays!==1?'s':''}!`
      : `🔄 ${urgent.name} auto-renews in ${minDays} day${minDays!==1?'s':''}!`;
    document.getElementById('alert-desc').textContent = isTrial
      ? `You'll be charged ${cur()}${urgent.amount}/${urgent.cycle} unless you cancel. Visit ${urgent.url || urgent.name+'.com'} to manage.`
      : `${cur()}${urgent.amount} will be billed on ${urgent.date}. Click to manage this subscription.`;
    bar.style.display = 'flex';
  } else {
    bar.style.display = 'none';
  }
}

// RENDER CARDS
function renderCards() {
  updateStats();
  updateAlertBar();
  buildNotifications();

  const today = new Date();
  let filtered = subs.filter(s => {
    if (currentFilter === 'active' && !s.active) return false;
    if (currentFilter === 'trial' && !s.trial) return false;
    if (currentFilter === 'paused' && s.active) return false;
    if (currentSearch) {
      const q = currentSearch.toLowerCase();
      if (!s.name.toLowerCase().includes(q) && !(s.plan||'').toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const grid = document.getElementById('sub-grid');
  const emptyState = document.getElementById('empty-state');
  if (!filtered.length) {
    grid.innerHTML = '';
    emptyState.style.display = 'block';
    return;
  }
  emptyState.style.display = 'none';

  grid.innerHTML = filtered.map((s, i) => {
    const billing = new Date(s.date);
    const daysUntil = Math.round((billing - today) / 86400000);
    const trialDays = s.trial && s.trialDate ? Math.round((new Date(s.trialDate) - today) / 86400000) : null;

    let dateClass = 'ok', dateLabel = 'Next billing', dateVal = s.date;
    if (s.trial && trialDays !== null) {
      dateLabel = 'Trial ends';
      dateVal = s.trialDate;
      dateClass = trialDays <= 3 ? 'urgent' : trialDays <= 7 ? 'trial' : 'ok';
    } else if (daysUntil <= 3) {
      dateClass = 'urgent';
    } else if (daysUntil <= 7) {
      dateClass = 'trial';
    }

    let badge = s.active ? (s.trial ? `<span class="badge trial">⏱ Trial</span>` : `<span class="badge active">● Active</span>`) : `<span class="badge paused">⏸ Paused</span>`;
    if (daysUntil <= 3 && s.active && !s.trial) badge = `<span class="badge urgent">! Renews soon</span>`;

    const cardClass = daysUntil <= 3 && s.active ? 'urgent' : (s.trial ? 'trial' : '');

    return `<div class="sub-card ${cardClass}" style="--card-accent:${s.color};animation-delay:${i*0.05}s" onclick="openDetail('${s.id}')">
      <div class="card-top">
        <div class="card-icon-name">
          ${s.url ? `<img src="https://logo.clearbit.com/${s.url.replace('https://', '').replace('http://', '').split('/')[0]}" class="real-logo" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">` : ''}
          <div class="app-icon logo-fallback" style="background:${s.color}22;color:${s.color};${s.url ? 'display:none;' : ''}">${s.icon}</div>
          <div>
            <div class="card-name">${s.name}</div>
            <div class="card-plan">${s.plan||'Standard'}</div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
          ${badge}
          <button class="toggle ${s.active?'on':''}" onclick="event.stopPropagation();toggleActive('${s.id}')"></button>
        </div>
      </div>
      <div class="card-bottom">
        <div class="price-block">
          <span class="price-amount">${cur()}${s.amount}</span>
          <span class="price-period">/${s.cycle}</span>
        </div>
        <div class="card-date">
          <div class="date-label">${dateLabel}</div>
          <div class="date-val ${dateClass}">${formatDate(dateVal)}</div>
        </div>
      </div>
    </div>`;
  }).join('');

  // services grid
  const sg = document.getElementById('services-grid');
  if (sg) sg.innerHTML = grid.innerHTML;
}

function formatDate(d) {
  if (!d) return '—';
  const date = new Date(d);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// FILTERS
window.setFilter = function setFilter(f, btn) {
  currentFilter = f;
  document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderCards();
}

window.filterCards = function filterCards() {
  currentSearch = document.getElementById('search-input').value;
  renderCards();
}

// TOGGLE ACTIVE
window.toggleActive = function toggleActive(id) {
  const s = subs.find(s => s.id === id);
  if (s) { s.active = !s.active; save(); renderCards(); toast(s.active ? '✓ Subscription reactivated' : '⏸ Subscription paused', s.active ? 'green' : ''); }
}

// VIEWS
window.switchView = function switchView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-'+name).classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  event.currentTarget.classList.add('active');
  const titles = { dashboard: ['Dashboard', 'Track all your subscriptions'], services: ['Services', 'All tracked services'], analytics: ['Analytics', 'Spending insights'], settings: ['Settings', 'Configure Forgo'] };
  const [t, s] = titles[name] || ['Forgo', ''];
  document.getElementById('view-title').textContent = t;
  document.getElementById('view-sub').textContent = s;
  if (name === 'analytics') updateStats();
}

// ADD / EDIT MODAL
window.openAdd = function openAdd() {
  editingId = null;
  document.getElementById('modal-title').textContent = 'Add Subscription';
  document.getElementById('modal-delete-btn').style.display = 'none';
  clearForm();
  document.getElementById('add-modal').classList.add('open');
}

window.openEdit = function openEdit(id) {
  const s = subs.find(s => s.id === id);
  if (!s) return;
  editingId = id;
  document.getElementById('modal-title').textContent = 'Edit Subscription';
  document.getElementById('modal-delete-btn').style.display = 'block';
  document.getElementById('f-name').value = s.name;
  document.getElementById('f-url').value = s.url || '';
  document.getElementById('f-amount').value = s.amount;
  document.getElementById('f-cycle').value = s.cycle;
  document.getElementById('f-plan').value = s.plan || '';
  document.getElementById('f-date').value = s.date;
  document.getElementById('f-notes').value = s.notes || '';
  selectedEmoji = s.icon;
  selectedColor = s.color;
  document.querySelectorAll('.emoji-opt').forEach(e => e.classList.toggle('selected', e.textContent === s.icon));
  document.querySelectorAll('.color-swatch').forEach(e => e.classList.toggle('selected', e.style.background === s.color));
  isTrial = s.trial;
  const tt = document.getElementById('trial-toggle');
  tt.classList.toggle('on', s.trial);
  document.getElementById('trial-date-wrap').style.display = s.trial ? 'block' : 'none';
  document.getElementById('f-trial-date').value = s.trialDate || '';
  document.getElementById('add-modal').classList.add('open');
}

window.closeAdd = function closeAdd() { document.getElementById('add-modal').classList.remove('open'); }

function clearForm() {
  ['f-name','f-url','f-amount','f-plan','f-date','f-notes','f-trial-date'].forEach(id => { const el = document.getElementById(id); if(el) el.value = ''; });
  document.getElementById('f-cycle').value = settings.defaultCycle || 'month';
  selectedEmoji = '📺'; selectedColor = '#3dd68c'; isTrial = false;
  document.querySelectorAll('.emoji-opt').forEach((e,i) => e.classList.toggle('selected', i===0));
  document.querySelectorAll('.color-swatch').forEach((e,i) => e.classList.toggle('selected', i===0));
  document.getElementById('trial-toggle').classList.remove('on');
  document.getElementById('trial-date-wrap').style.display = 'none';
  // set default date to 1 month from now
  document.getElementById('f-date').value = addDays(new Date(), 30);
}

window.selectEmoji = function selectEmoji(el, emoji) {
  selectedEmoji = emoji;
  document.querySelectorAll('.emoji-opt').forEach(e => e.classList.remove('selected'));
  el.classList.add('selected');
}

window.selectColor = function selectColor(el, color) {
  selectedColor = color;
  document.querySelectorAll('.color-swatch').forEach(e => e.classList.remove('selected'));
  el.classList.add('selected');
}

window.toggleTrial = function toggleTrial() {
  isTrial = !isTrial;
  document.getElementById('trial-toggle').classList.toggle('on', isTrial);
  document.getElementById('trial-date-wrap').style.display = isTrial ? 'block' : 'none';
}

window.saveSub = function saveSub() {
  const name = document.getElementById('f-name').value.trim();
  const amount = parseFloat(document.getElementById('f-amount').value);
  const date = document.getElementById('f-date').value;
  if (!name) { toast('⚠ Service name is required', 'red'); return; }
  if (isNaN(amount) || amount < 0) { toast('⚠ Enter a valid amount', 'red'); return; }
  if (!date) { toast('⚠ Billing date is required', 'red'); return; }

  const data = {
    id: editingId || uid(),
    name,
    url: document.getElementById('f-url').value.trim(),
    amount,
    cycle: document.getElementById('f-cycle').value,
    plan: document.getElementById('f-plan').value.trim(),
    date,
    icon: selectedEmoji,
    color: selectedColor,
    active: true,
    trial: isTrial,
    trialDate: isTrial ? document.getElementById('f-trial-date').value : null,
    notes: document.getElementById('f-notes').value.trim(),
  };

  if (editingId) {
    const idx = subs.findIndex(s => s.id === editingId);
    if (idx !== -1) subs[idx] = { ...subs[idx], ...data };
  } else {
    subs.unshift(data);
  }

  save(); closeAdd(); renderCards();
  toast(editingId ? '✓ Subscription updated' : '✓ Subscription added', 'green');
  if (settings.browser) sendBrowserNotif('Forgo', `${data.name} added — we'll remind you before renewal.`);
}

window.deleteSub = function deleteSub(id) {
  if (!confirm('Remove this subscription?')) return;
  subs = subs.filter(s => s.id !== id);
  save(); renderCards(); toast('Subscription removed', '');
}

window.deleteCurrentSub = function deleteCurrentSub() {
  if (editingId) { deleteSub(editingId); closeAdd(); }
}

// DETAIL MODAL
window.openDetail = function openDetail(id) {
  const s = subs.find(s => s.id === id);
  if (!s) return;
  const today = new Date();
  const daysUntil = Math.round((new Date(s.date) - today) / 86400000);
  const trialDays = s.trial && s.trialDate ? Math.round((new Date(s.trialDate) - today) / 86400000) : null;

  const plans = [
    { name: 'Basic', price: (s.amount * 0.6).toFixed(2) },
    { name: s.plan || 'Standard', price: s.amount.toFixed(2), selected: true },
    { name: 'Pro', price: (s.amount * 1.5).toFixed(2) },
  ];

  document.getElementById('detail-content').innerHTML = `
    <div class="modal-header">
      <button class="modal-close" onclick="closeDetail()" aria-label="Back"><svg class="icon icon-stroke" style="width:16px;height:16px"><use href="#icon-arrow-left"/></svg></button>
      <span style="font-size:15px;font-weight:600">${s.name}</span>
      <button class="modal-close" onclick="openEdit('${s.id}');closeDetail()" aria-label="Edit"><svg class="icon icon-stroke" style="width:16px;height:16px"><use href="#icon-edit"/></svg></button>
    </div>
    <div class="detail-hero">
      ${s.url ? `<img src="https://logo.clearbit.com/${s.url.replace('https://', '').replace('http://', '').split('/')[0]}" class="real-logo" style="width:56px;height:56px;border-radius:14px;" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">` : ''}
      <div class="detail-icon logo-fallback" style="background:${s.color}22;color:${s.color};${s.url ? 'display:none;' : ''}">${s.icon}</div>
      <div>
        <div class="detail-name">${s.name}</div>
        <div class="detail-plan">${s.plan || 'Standard'} Plan</div>
        <div class="detail-price">${cur()}${s.amount} <span>/${s.cycle}</span></div>
      </div>
    </div>
    <div class="info-grid">
      <div class="info-cell">
        <div class="info-cell-label">Next billing</div>
        <div class="info-cell-val ${daysUntil<=3?'red':daysUntil<=7?'amber':'green'}">${formatDate(s.date)}</div>
      </div>
      <div class="info-cell">
        <div class="info-cell-label">Days until renewal</div>
        <div class="info-cell-val ${daysUntil<=3?'red':daysUntil<=7?'amber':''}">${daysUntil >= 0 ? daysUntil + ' days' : 'Overdue'}</div>
      </div>
      ${s.trial && s.trialDate ? `
      <div class="info-cell">
        <div class="info-cell-label">Trial ends</div>
        <div class="info-cell-val amber">${formatDate(s.trialDate)}</div>
      </div>
      <div class="info-cell">
        <div class="info-cell-label">Trial days left</div>
        <div class="info-cell-val amber">${trialDays !== null ? trialDays + ' days' : '—'}</div>
      </div>
      ` : ''}
      <div class="info-cell">
        <div class="info-cell-label">Annual cost</div>
        <div class="info-cell-val">${cur()}${(s.cycle==='year'?s.amount:s.cycle==='week'?s.amount*52:s.amount*12).toFixed(2)}</div>
      </div>
      <div class="info-cell">
        <div class="info-cell-label">Status</div>
        <div class="info-cell-val ${s.active?'green':''}">${s.active?(s.trial?'Free Trial':'Active'):'Paused'}</div>
      </div>
      ${s.notes ? `<div class="info-cell" style="grid-column:1/-1"><div class="info-cell-label">Notes</div><div class="info-cell-val">${s.notes}</div></div>` : ''}
    </div>
    <div style="padding:0 24px 12px;font-size:12px;color:var(--text2);font-weight:600">Upgrade or downgrade plan</div>
    <div class="plan-switcher">
      ${plans.map(p => `<div class="plan-opt ${p.selected?'selected':''}">
        <div class="plan-opt-name">${p.name}</div>
        <div class="plan-opt-price">${cur()}${p.price}</div>
      </div>`).join('')}
    </div>
    <div style="padding:0 24px 12px;font-size:12px;color:var(--text2);font-weight:600">Billing cycle</div>
    <div style="display:flex;gap:8px;padding:0 24px 20px">
      ${['week','month','year'].map(c => `<button onclick="changeCycle('${s.id}','${c}')" style="flex:1;padding:10px;border-radius:10px;border:1px solid ${s.cycle===c?'var(--green)':'var(--border)'};background:${s.cycle===c?'var(--green-dim)':'var(--bg3)'};color:${s.cycle===c?'var(--green)':'var(--text2)'};font-family:var(--font);font-size:13px;cursor:pointer;font-weight:${s.cycle===c?'600':'400'}">${c.charAt(0).toUpperCase()+c.slice(1)}ly</button>`).join('')}
    </div>
    <div class="detail-actions">
      ${s.url ? `<a class="detail-action primary-action" href="${s.url}" target="_blank" rel="noopener">↗ Manage on website</a>` : `<button class="detail-action" disabled style="opacity:0.4">No URL set</button>`}
      ${s.url ? `<a class="detail-action" href="${s.url}" target="_blank" rel="noopener">✕ Cancel subscription</a>` : ''}
      <button class="detail-action" onclick="toggleActive('${s.id}');closeDetail()">${s.active?'⏸ Pause':'▶ Resume'}</button>
    </div>
  `;
  document.getElementById('detail-modal').classList.add('open');
}

window.changeCycle = function changeCycle(id, cycle) {
  const s = subs.find(s => s.id === id);
  if (s) { s.cycle = cycle; save(); openDetail(id); renderCards(); }
}

window.closeDetail = function closeDetail() {
  document.getElementById('detail-modal').classList.remove('open');
}

// SETTINGS
window.toggleSetting = function toggleSetting(btn, key) {
  btn.classList.toggle('on');
  settings[key] = btn.classList.contains('on');
  save();
  if (key === 'browser' && settings.browser) requestNotifPerm();
}

window.changeCurrency = function changeCurrency(val) { settings.currency = val; save(); renderCards(); }

window.exportData = function exportData() {
  const blob = new Blob([JSON.stringify(subs, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'subtrack-export.json';
  a.click();
  toast('✓ Data exported', 'green');
}

window.clearAll = function clearAll() {
  if (confirm('Delete ALL subscriptions? This cannot be undone.')) {
    subs = []; save(); renderCards(); toast('All data cleared', '');
  }
}

// TOAST
function toast(msg, type = '') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast' + (type ? ' ' + type : '') + ' show';
  setTimeout(() => el.classList.remove('show'), 2600);
}

// CLOSE MODALS ON OVERLAY CLICK
document.getElementById('add-modal').addEventListener('click', function(e) {
  if (e.target === this) closeAdd();
});

// CARD SPOTLIGHT — tracks the pointer per-card via delegation so it survives re-renders
['sub-grid', 'services-grid'].forEach(gridId => {
  const grid = document.getElementById(gridId);
  if (!grid) return;
  grid.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const card = e.target.closest('.sub-card');
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
    card.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
  });
});

// INIT
requestNotifPerm();
renderCards();

let unsubscribeSnapshot = null;

window.logoutUser = () => {
  if (auth) {
    signOut(auth).then(() => {
      if (unsubscribeSnapshot) unsubscribeSnapshot();
      subs = [];
      settings = {"currency":"$","browser":true,"trial":true,"renew":true,"price":false};
      notifications = [];
      renderCards();
    }).catch((error) => console.error("Sign out error", error));
  } else {
    alert("Firebase Auth is not configured.");
  }
};

if (auth) {
  onAuthStateChanged(auth, async (user) => {
    if (user) {
      currentUser = user;
      document.getElementById('login-overlay').style.display = 'none';
      
      // Load data from Firestore properly using real-time listener
      try {
        if (unsubscribeSnapshot) unsubscribeSnapshot();
        let isInitialLoad = true;
        unsubscribeSnapshot = onSnapshot(doc(db, "users", user.uid), async (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            subs = data.subs || [];
            settings = data.settings || {"currency":"$","browser":true,"trial":true,"renew":true,"price":false};
            notifications = data.notifications || [];
            
            localStorage.setItem('forgo_subs', JSON.stringify(subs));
            localStorage.setItem('forgo_settings', JSON.stringify(settings));
            localStorage.setItem('forgo_notifs', JSON.stringify(notifications));
            
            renderCards();
          } else {
            if (isInitialLoad) {
              await save(); // Create document on first sign in
            }
          }
          isInitialLoad = false;
        });
      } catch (e) {
        console.error("Error loading from Firestore", e);
      }
    } else {
      currentUser = null;
      document.getElementById('login-overlay').style.display = 'flex';
    }
  });

  const loginBtn = document.getElementById('login-btn');
  if (loginBtn) {
    loginBtn.addEventListener('click', () => {
      signInWithPopup(auth, provider).catch(err => {
        document.getElementById('login-error').textContent = err.message;
      });
    });
  }
} else {
  // If Firebase config is empty, just hide login screen and proceed locally
  document.getElementById('login-overlay').style.display = 'none';
}
