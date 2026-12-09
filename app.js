'use strict';
// Backyard Fair Mini POS — one device, data in this phone's local storage.

// Menu seed: Google Sheet 1T-f5KwNC9d8m0U-xTEHGhb-Zx02e6Ez38NxQ7VS05jA, read 2026-12-09.
// The sheet has no category names: groups are separated by empty rows, names below are ours.
// Drinks have no price in the sheet: 120 THB each, given by the owner in chat 2026-12-09.
// English names = the fair menu poster (~/Documents/Backyard-xmas-fair/menu/menu.json, SPEC §3 name map).
const SEED = [
  ['Drinks', 'Mojito', 120], ['Drinks', 'Raspberry', 120], ['Drinks', 'Lemongrass', 120],
  ['Drinks', 'Dragon fruit', 120], ['Drinks', 'Passion fruit', 120], ['Drinks', 'Water', 120],
  ['Main Dishes', 'Pork hot dog', 150], ['Main Dishes', 'Chicken wings', 150],
  ['Main Dishes', 'Baked potatoes', 70], ['Main Dishes', 'Potato wedges', 70],
  ['Main Dishes', 'Coleslaw', 50], ['Main Dishes', 'Pickled mix', 20],
  ['Main Dishes', 'Nuggets & potato wedges', 150], ['Main Dishes', 'Caesar sandwich', 120],
  ['Main Dishes', 'Brisket sandwich', 150], ['Main Dishes', 'Sausages (portion)', 80],
  ['Other', 'Cake pops', 30], ['Other', 'Banana bread', 50],
  ['Sauces', 'BBQ', 20], ['Sauces', 'Ketchup', 20], ['Sauces', 'Mayo', 20],
  ['Sauces', 'Sweet chili', 20], ['Sauces', 'Caesar', 20], ['Sauces', 'Mustard', 20],
  ['Sauces', 'Jalapeño', 20], ['Sauces', 'Garlic', 20],
].map(([cat, name, price], i) => ({ id: 'm' + (i + 1), cat, name, price }));

const KEY = 'backyard-fair-pos';
let S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) {
  S = null; localStorage.setItem(KEY + '-unreadable-' + Date.now(), localStorage.getItem(KEY));
}
if (!S) S = { menu: SEED, orders: [], nextNo: 1, cart: {}, pin: null, nextId: SEED.length + 1 };
// Phones that opened an earlier build keep their saved menu: rename the old sheet names in place.
const RENAME = { 'Мохито': 'Mojito', 'Распберри': 'Raspberry', 'Лемонграсс': 'Lemongrass', 'Драгон': 'Dragon fruit',
  'Пэйжн': 'Passion fruit', 'Вода': 'Water', 'Хот доги свиной': 'Pork hot dog', 'Куриные крылья': 'Chicken wings',
  'Cole slow': 'Coleslaw', 'Nuggets and potato wedges': 'Nuggets & potato wedges', 'Ceasar sandwich': 'Caesar sandwich',
  'Bbq sauce': 'BBQ', 'Sweet chillie': 'Sweet chili', 'Caesar sauce': 'Caesar', 'Garlic sauce': 'Garlic' };
for (const m of S.menu) if (RENAME[m.name]) m.name = RENAME[m.name];
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { alert('Could not save on this phone: ' + e.message + '\nExport the CSV now.'); }
}
save();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

let tab = 'pos', cat = null;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const thb = n => n.toLocaleString('en-US') + ' THB';
const no = n => '#' + String(n).padStart(3, '0');
const cats = () => [...new Set(S.menu.map(m => m.cat))];
const item = id => S.menu.find(m => m.id === id);
const pad = n => String(n).padStart(2, '0');
const when = t => { const d = new Date(t); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const time = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const live = o => o.items.filter(i => !i.voided);
const total = o => live(o).reduce((s, i) => s + i.price * i.qty, 0);

// ---------- tabs ----------
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });

function render() {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.id === tab));
  document.body.classList.toggle('pos-on', tab === 'pos');
  const act = S.orders.filter(o => o.status === 'PREPARING' || o.status === 'READY').length;
  $('#activeCount').textContent = act || '';
  ({ pos: renderPos, active: renderActive, history: renderHistory, summary: renderSummary })[tab]();
}

// ---------- POS ----------
function renderPos() {
  const cs = cats();
  if (!cs.includes(cat)) cat = cs[0];
  $('#cats').innerHTML = cs.map(c => `<button class="${c === cat ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
  $('#cats').querySelectorAll('button').forEach(b => b.onclick = () => { cat = b.dataset.c; renderPos(); });
  $('#products').innerHTML = S.menu.filter(m => m.cat === cat).map(m => {
    const np = m.price == null;
    const q = np ? 0 : S.cart[m.id];
    return `<button class="prod${np ? ' noprice' : ''}" data-id="${m.id}"><span class="n">${esc(m.name)}</span>
      <span class="p">${np ? 'no price yet' : thb(m.price)}</span>${q ? `<span class="q">${q}</span>` : ''}</button>`;
  }).join('');
  $('#products').querySelectorAll('.prod').forEach(b => b.onclick = () => add(b.dataset.id));
  renderCart();
}
function add(id) {
  const m = item(id);
  if (m.price == null) { alert(`"${m.name}" has no price yet.\nSet it in SUMMARY → Edit menu.`); return; }
  S.cart[id] = (S.cart[id] || 0) + 1; save(); renderPos();
}
function setQty(id, q) { if (q <= 0) delete S.cart[id]; else S.cart[id] = q; save(); renderPos(); }
function cartLines() { return Object.entries(S.cart).map(([id, qty]) => ({ m: item(id), qty })).filter(l => l.m && l.m.price != null); }
function renderCart() {
  const lines = cartLines();
  const sum = lines.reduce((s, l) => s + l.m.price * l.qty, 0);
  $('#cartLines').innerHTML = lines.length ? lines.map(l => `<div class="cl"><span>${esc(l.m.name)}</span>
      <button class="qb" data-id="${l.m.id}" data-d="-1">−</button><span class="qty">${l.qty}</span>
      <button class="qb" data-id="${l.m.id}" data-d="1">+</button>
      <span class="sum">${thb(l.m.price * l.qty)}</span><button class="del" data-id="${l.m.id}">✕</button></div>`).join('')
    : '<div class="empty">Tap items to add them</div>';
  $('#cartLines').querySelectorAll('.qb').forEach(b => b.onclick = () => setQty(b.dataset.id, (S.cart[b.dataset.id] || 0) + +b.dataset.d));
  $('#cartLines').querySelectorAll('.del').forEach(b => b.onclick = () => setQty(b.dataset.id, 0));
  $('#cartTotal').textContent = 'TOTAL: ' + thb(sum);
  $('#createOrder').disabled = !lines.length;
}
$('#clearCart').onclick = () => { if (Object.keys(S.cart).length && confirm('Clear the current order?')) { S.cart = {}; save(); renderPos(); } };
$('#createOrder').onclick = () => {
  const lines = cartLines();
  if (!lines.length) return;
  const o = {
    no: S.nextNo++, created: Date.now(), status: 'PREPARING',
    items: lines.map(l => ({ id: l.m.id, name: l.m.name, cat: l.m.cat, price: l.m.price, qty: l.qty })),
  };
  o.total = total(o);
  S.orders.push(o); S.cart = {}; save(); render();
  openOrder(o.no, true);
};

// ---------- order detail ----------
const ord = n => S.orders.find(o => o.no === n);
function openOrder(n, justCreated) {
  const o = ord(n);
  const activeO = o.status === 'PREPARING' || o.status === 'READY';
  const lines = o.items.map((i, k) => `<div class="ol${i.voided ? ' void' : ''}"><span>${i.qty} × ${esc(i.name)}</span>
     <span>${thb(i.price * i.qty)}</span>${activeO && !i.voided ? `<button class="vb" data-k="${k}">Void</button>` : '<span></span>'}</div>`).join('');
  modal(`<div class="title"><span>ORDER ${no(o.no)}</span><span class="st ${o.status}">${o.status}</span></div>
    <div class="hint">${when(o.created)}${justCreated ? ' · sent to kitchen' : ''}</div>
    ${lines}<div class="ototal">TOTAL: ${thb(o.total)}</div>
    <div class="mbtns">
      ${o.status === 'PREPARING' ? '<button class="big" data-a="ready">MARK AS READY</button>' : ''}
      ${o.status === 'READY' ? '<button class="big" data-a="complete">COMPLETE ORDER</button>' : ''}
      <button class="big ${justCreated ? '' : 'dark'}" data-a="print">${o.printed ? 'REPRINT' : 'PRINT RECEIPT'}</button>
      <button class="big dark" data-a="share">SEND TO PRINTER APP</button>
      ${activeO ? '<button class="big danger" data-a="cancel">CANCEL ORDER</button>' : ''}
      <button class="big dark" data-a="close">${justCreated ? 'NEW ORDER' : 'CLOSE'}</button>
    </div>`);
  $('#modalBox').querySelectorAll('.vb').forEach(b => b.onclick = () => {
    const i = o.items[+b.dataset.k];
    if (!confirm(`Void ${i.qty} × ${i.name} from order ${no(o.no)}?`)) return;
    i.voided = true; i.voidedAt = Date.now(); o.total = total(o); save(); render(); openOrder(n);
  });
  $('#modalBox').querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
    const a = b.dataset.a;
    if (a === 'ready') { o.status = 'READY'; o.readyAt = Date.now(); }
    if (a === 'complete') { o.status = 'COMPLETED'; o.doneAt = Date.now(); }
    if (a === 'cancel') { if (!confirm(`Cancel order ${no(o.no)}? It stays in history as CANCELLED.`)) return; o.status = 'CANCELLED'; o.cancelledAt = Date.now(); }
    if (a === 'print') { o.printed = (o.printed || 0) + 1; save(); printReceipt(o); render(); openOrder(n, justCreated); return; }
    if (a === 'share') { shareReceipt(o); return; }
    save(); closeModal(); render();
  });
}
function modal(html) { $('#modalBox').innerHTML = html; $('#modal').hidden = false; $('#modalBox').scrollTop = 0; }
function closeModal() { $('#modal').hidden = true; }
$('#modal').onclick = e => { if (e.target.id === 'modal') closeModal(); };

// ---------- active / history ----------
function orderCard(o) {
  const items = live(o).map(i => `${i.qty}× ${esc(i.name)}`).join(', ') || 'all items voided';
  return `<button class="card" data-no="${o.no}"><div class="h"><span>ORDER ${no(o.no)}</span><span class="st ${o.status}">${o.status}</span></div>
    <div class="s">${time(o.created)} · ${thb(o.total)} · ${items}</div></button>`;
}
function bindCards(el) { el.querySelectorAll('.card').forEach(c => c.onclick = () => openOrder(+c.dataset.no)); }
function renderActive() {
  const list = S.orders.filter(o => o.status === 'PREPARING' || o.status === 'READY');
  const el = $('#active');
  el.innerHTML = list.length ? list.map(orderCard).join('') : '<p class="hint">No active orders. New orders appear here as PREPARING.</p>';
  bindCards(el);
}
function renderHistory() {
  const list = S.orders.filter(o => o.status === 'COMPLETED' || o.status === 'CANCELLED').reverse();
  const el = $('#history');
  el.innerHTML = list.length ? list.map(orderCard).join('') : '<p class="hint">Completed and cancelled orders appear here.</p>';
  bindCards(el);
}

// ---------- summary ----------
function renderSummary() {
  const sold = S.orders.filter(o => o.status !== 'CANCELLED');
  const byP = {}, byC = {};
  let items = 0;
  for (const o of sold) for (const i of live(o)) {
    const p = byP[i.name] || (byP[i.name] = { cat: i.cat, qty: 0, cook: 0, sum: 0 });
    p.qty += i.qty; p.sum += i.qty * i.price; if (o.status === 'PREPARING') p.cook += i.qty;
    const c = byC[i.cat] || (byC[i.cat] = { qty: 0, sum: 0 });
    c.qty += i.qty; c.sum += i.qty * i.price; items += i.qty;
  }
  const rev = sold.reduce((s, o) => s + o.total, 0);
  const cnt = st => S.orders.filter(o => o.status === st).length;
  const rows = Object.entries(byP).sort((a, b) => b[1].qty - a[1].qty);
  $('#summary').innerHTML = `<div class="tiles">
      <div class="tile"><div class="v">${thb(rev)}</div><div class="k">Total revenue</div></div>
      <div class="tile"><div class="v">${sold.length}</div><div class="k">Total orders</div></div>
      <div class="tile"><div class="v">${items}</div><div class="k">Items sold</div></div>
      <div class="tile"><div class="v">${cnt('PREPARING') + cnt('READY')}</div><div class="k">Active orders</div></div>
      <div class="tile"><div class="v">${cnt('COMPLETED')}</div><div class="k">Completed</div></div>
      <div class="tile"><div class="v">${cnt('CANCELLED')}</div><div class="k">Cancelled (not counted)</div></div>
    </div>
    <h2>SALES BY PRODUCT</h2>
    ${rows.length ? `<table><tr><th>Product</th><th>To cook</th><th>Sold</th><th>THB</th></tr>
      ${rows.map(([n, p]) => `<tr><td>${esc(n)}</td><td>${p.cook || ''}</td><td>${p.qty}</td><td>${p.sum.toLocaleString('en-US')}</td></tr>`).join('')}</table>
      <p class="hint">"To cook" = items in orders still PREPARING. "Sold" includes all orders except cancelled.</p>` : '<p class="hint">No sales yet.</p>'}
    <h2>SALES BY CATEGORY</h2>
    ${Object.keys(byC).length ? `<table><tr><th>Category</th><th>Items</th><th>THB</th></tr>
      ${Object.entries(byC).map(([n, c]) => `<tr><td>${esc(n)}</td><td>${c.qty}</td><td>${c.sum.toLocaleString('en-US')}</td></tr>`).join('')}</table>` : '<p class="hint">No sales yet.</p>'}
    <div class="btnrow">
      <button class="big dark" id="exportCsv">EXPORT ORDERS (CSV)</button>
      <button class="big dark" id="editMenu">EDIT MENU (PIN)</button>
      <button class="big danger" id="resetAll">START NEW FAIR (PIN)</button>
    </div><p class="hint">App version 5 (English menu)</p>`;
  $('#exportCsv').onclick = exportCsv;
  $('#editMenu').onclick = () => askPin(editMenu);
  $('#resetAll').onclick = () => askPin(resetAll);
}

// ---------- PIN (protects menu edits and the reset on this device) ----------
function askPin(then) {
  if (!S.pin) {
    const p = prompt('Set a manager PIN (4+ digits). It protects menu edits and the reset.');
    if (!p) return;
    if (!/^\d{4,}$/.test(p)) { alert('PIN must be at least 4 digits.'); return; }
    if (prompt('Repeat the PIN') !== p) { alert('PINs do not match.'); return; }
    S.pin = p; save(); alert('PIN saved. Tap the button again and enter it.'); return;
  }
  const p = prompt('Manager PIN');
  if (p === null) return;
  if (p === S.pin) then(); else alert('Wrong PIN');
}

function editMenu() {
  const cs = cats();
  const row = m => `<div class="field" data-id="${m.id}">
      <input class="mn" value="${esc(m.name)}"><input class="mp" inputmode="numeric" placeholder="price" value="${m.price ?? ''}">
      <button class="link del" title="Delete">✕</button></div>`;
  modal(`<div class="title"><span>EDIT MENU</span></div>
    <p class="hint">Prices in THB. Changes affect new orders only. Empty price = item cannot be sold yet.</p>
    ${cs.map(c => `<h2>${esc(c)}</h2><div data-cat="${esc(c)}">${S.menu.filter(m => m.cat === c).map(row).join('')}</div>`).join('')}
    <h2>ADD ITEM</h2>
    <div class="field" style="grid-template-columns:1fr 90px"><input id="nn" placeholder="name"><input id="np" inputmode="numeric" placeholder="price"></div>
    <select id="nc">${cs.map(c => `<option>${esc(c)}</option>`).join('')}<option value="__new">+ new category…</option></select>
    <div class="mbtns"><button class="big" id="saveMenu">SAVE MENU</button><button class="big dark" id="cancelMenu">CANCEL</button></div>`);
  const box = $('#modalBox');
  box.querySelectorAll('.del').forEach(b => b.onclick = () => {
    const f = b.closest('.field');
    if (confirm(`Delete "${f.querySelector('.mn').value}" from the menu? Past orders keep it.`)) f.remove();
  });
  $('#cancelMenu').onclick = closeModal;
  $('#saveMenu').onclick = () => {
    const out = [];
    for (const f of box.querySelectorAll('.field[data-id]')) {
      const name = f.querySelector('.mn').value.trim(), pr = f.querySelector('.mp').value.trim();
      if (!name) continue;
      if (pr && !/^\d+$/.test(pr)) { alert(`Price for "${name}" must be a whole number.`); return; }
      out.push({ id: f.dataset.id, cat: f.parentElement.dataset.cat, name, price: pr ? +pr : null });
    }
    const nn = $('#nn').value.trim(), np = $('#np').value.trim();
    if (nn) {
      if (np && !/^\d+$/.test(np)) { alert('New item price must be a whole number.'); return; }
      let c = $('#nc').value;
      if (c === '__new') { c = (prompt('New category name') || '').trim(); if (!c) return; }
      out.push({ id: 'm' + S.nextId++, cat: c, name: nn, price: np ? +np : null });
    }
    S.menu = out;
    for (const id of Object.keys(S.cart)) if (!item(id)) delete S.cart[id];
    save(); closeModal(); render();
  };
}

function resetAll() {
  if (!confirm('Start a new fair?\n\nThis DELETES all orders on this phone and starts numbering from #001. Export the CSV first if you need it.')) return;
  if (prompt('Type DELETE to confirm') !== 'DELETE') return;
  S.orders = []; S.nextNo = 1; S.cart = {}; save(); render();
}

function exportCsv() {
  const q = v => '"' + String(v).replace(/"/g, '""') + '"';
  const lines = [['order', 'created', 'status', 'item', 'category', 'qty', 'price', 'line_total', 'voided'].join(',')];
  for (const o of S.orders) for (const i of o.items)
    lines.push([o.no, when(o.created), o.status, q(i.name), q(i.cat), i.qty, i.price, i.price * i.qty, i.voided ? 'yes' : ''].join(','));
  const file = new File(['﻿' + lines.join('\n')], `backyard-fair-orders-${new Date().toISOString().slice(0, 10)}.csv`, { type: 'text/csv' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); }
}

// ---------- receipts ----------
// Not a fiscal document: a plain order slip for the fair.
function printReceipt(o) {
  const r = $('#receipt');
  r.innerHTML = `<div class="c b">BACKYARD CHALONG</div><div class="c b">ORDER ${no(o.no)}</div><div class="c">${when(o.created)}</div><hr>
    ${live(o).map(i => `<div class="r"><span>${i.qty} × ${esc(i.name)}</span><span>${i.price * i.qty}</span></div>`).join('')}
    <hr><div class="r b"><span>TOTAL</span><span>${thb(o.total)}</span></div><hr><div class="c b">THANK YOU!</div>`;
  window.print();
}

// 384 px = 58 mm at 203 dpi, the usual width of Bluetooth thermal printers.
function receiptImage(o) {
  const W = 384, P = 12, c = document.createElement('canvas'), x = c.getContext('2d');
  const font = (s, b) => `${b ? 'bold ' : ''}${s}px "Courier New", monospace`;
  const rows = [];
  const wrap = (t, s, b, maxW) => { x.font = font(s, b); const out = []; let line = '';
    for (const w of t.split(' ')) { const tr = line ? line + ' ' + w : w; if (x.measureText(tr).width > maxW && line) { out.push(line); line = w; } else line = tr; }
    out.push(line); return out; };
  rows.push(['c', 'BACKYARD CHALONG', 28, 1], ['c', 'ORDER ' + no(o.no), 40, 1], ['c', when(o.created), 22, 0], ['hr']);
  for (const i of live(o)) {
    const right = String(i.price * i.qty);
    const ls = wrap(`${i.qty} × ${i.name}`, 24, 0, W - 2 * P - 70);
    ls.forEach((l, k) => rows.push(['lr', l, k === 0 ? right : '', 24, 0]));
  }
  rows.push(['hr'], ['lr', 'TOTAL', thb(o.total), 30, 1], ['hr'], ['c', 'THANK YOU!', 30, 1]);
  const h = r => r[0] === 'hr' ? 18 : (r[0] === 'c' ? r[2] : r[3]) + 10;
  c.width = W; c.height = rows.reduce((s, r) => s + h(r), 2 * P);
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height); x.fillStyle = '#000'; x.textBaseline = 'top';
  let y = P;
  for (const r of rows) {
    if (r[0] === 'hr') { x.fillRect(P, y + 8, W - 2 * P, 2); }
    else if (r[0] === 'c') { x.font = font(r[2], r[3]); x.textAlign = 'center'; x.fillText(r[1], W / 2, y); }
    else { x.font = font(r[3], r[4]); x.textAlign = 'left'; x.fillText(r[1], P, y); x.textAlign = 'right'; x.fillText(r[2], W - P, y); }
    y += h(r);
  }
  const bin = atob(c.toDataURL('image/png').split(',')[1]), u8 = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
  return new Blob([u8], { type: 'image/png' });
}
async function shareReceipt(o) {
  const blob = receiptImage(o);
  const file = new File([blob], `order-${String(o.no).padStart(3, '0')}.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); o.printed = (o.printed || 0) + 1; save(); } catch (e) { /* user closed the sheet */ }
  } else window.open(URL.createObjectURL(file), '_blank');
}

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
