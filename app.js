// 自作PCノート — data.json を読んで、構成ごとの合計とパーツの値動きを表示する。
const KEY = 'jisaku-pc-v1';
let data = null;
let view = 'builds';
const open = new Set(); // 候補リストを開いている "build:slot"
const store = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
store.pick = store.pick || {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };

const yen = (n) => '¥' + Math.round(n).toLocaleString('ja-JP');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const url = (p) => `https://kakaku.com/item/${p.k}/`;
const link = (p, text) => `<a href="${esc(url(p))}" target="_blank" rel="noopener">${text}</a>`;
const md = (s) => { const [, m, d] = s.split('-').map(Number); return `${m}/${d}`; };
const P = (id) => data.parts[id];

// 値動き：直前の記録との差、記録中の最安・最高
function move(p) {
  const h = p.history || [];
  const prev = h.length > 1 ? h[h.length - 2].p : null;
  const lo = h.length ? Math.min(...h.map((x) => x.p)) : p.price;
  const hi = h.length ? Math.max(...h.map((x) => x.p)) : p.price;
  const first = h.length ? h[0] : null;
  return { diff: prev == null ? 0 : p.price - prev, lo, hi, first, isLow: h.length > 1 && p.price <= lo };
}
const diffTag = (d) => (d === 0 ? '' : `<span class="mv ${d < 0 ? 'down' : 'up'}">${d < 0 ? '▼' : '▲'}${yen(Math.abs(d))}</span>`);

function spark(h) {
  if (!h || h.length < 2) return '';
  const ps = h.map((x) => x.p), lo = Math.min(...ps), hi = Math.max(...ps), W = 110, H = 28, pad = 3;
  const y = (v) => (hi === lo ? H / 2 : H - pad - ((v - lo) / (hi - lo)) * (H - pad * 2));
  const x = (i) => pad + (i / (h.length - 1)) * (W - pad * 2);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="値段の推移"><path d="${h.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.p).toFixed(1)}`).join(' ')}"/></svg>`;
}

const chosen = (b, s) => store.pick[b.id]?.[s.slot] || s.pick;
const total = (b, rec = false) => b.slots.reduce((t, s) => t + (P(rec ? s.pick : chosen(b, s))?.price || 0), 0);
// 構成の合計の推移（おすすめのパーツで、日付ごとに合計）
function buildHistory(b) {
  const days = [...new Set(b.slots.flatMap((s) => (P(s.pick).history || []).map((x) => x.d)))].sort();
  return days.map((d) => ({ d, p: b.slots.reduce((t, s) => { const h = P(s.pick).history || []; const hit = [...h].reverse().find((x) => x.d <= d) || h[0]; return t + (hit ? hit.p : P(s.pick).price); }, 0) }));
}

function buildCard(b) {
  const sum = total(b), rec = total(b, true), changed = sum !== rec;
  const bh = buildHistory(b), bdiff = bh.length > 1 ? bh[bh.length - 1].p - bh[bh.length - 2].p : 0;
  const rows = b.slots.map((s) => {
    const id = chosen(b, s), p = P(id), m = move(p), key = `${b.id}:${s.slot}`;
    const cands = [s.pick, ...s.alts].filter((x) => x !== id);
    const alts = open.has(key) ? `<ul class="alts">${cands.map((a) => { const q = P(a), d = q.price - p.price; return `<li><button class="alt" data-b="${esc(b.id)}" data-s="${esc(s.slot)}" data-p="${esc(a)}"><span>${esc(q.name)}${a === s.pick ? '<small class="rec">おすすめ</small>' : ''}<small>${esc(q.spec)}</small></span><span class="n">${yen(q.price)}<small class="${d < 0 ? 'down' : 'up'}">${d < 0 ? '−' : '+'}${yen(Math.abs(d))}</small></span></button></li>`; }).join('')}</ul>` : '';
    return `<div class="slot${id !== s.pick ? ' swapped' : ''}">
      <div class="sl">${esc(s.slot)}</div>
      <div class="sp">${link(p, esc(p.name))}<div class="spec">${esc(p.spec)}${s.why && id === s.pick ? `・${esc(s.why)}` : ''}</div></div>
      <div class="sv"><b>${yen(p.price)}</b>${diffTag(m.diff)}${m.isLow ? '<span class="low">最安</span>' : ''}</div>
      ${cands.length ? `<button class="more" data-open="${esc(key)}" aria-expanded="${open.has(key)}">${open.has(key) ? '閉じる' : `他の候補 ${cands.length}`}</button>` : '<span></span>'}
      ${alts}
    </div>`;
  }).join('');
  return `<article class="card build">
    <div class="head"><div><div class="name">${esc(b.name)}</div><div class="spec">${esc(b.tag)}</div></div>
      <div class="tot"><b>${yen(sum)}</b>${changed ? `<small>おすすめ構成 ${yen(rec)}</small>` : diffTag(bdiff)}</div></div>
    <p class="purpose">${esc(b.purpose)}</p>
    <div class="slots">${rows}</div>
    <div class="meta"><div>${esc(b.note)}</div></div>
    <div class="row">${spark(bh)}${changed ? `<button class="reset" data-reset="${esc(b.id)}">おすすめに戻す</button>` : ''}</div>
  </article>`;
}

function partCard(id) {
  const p = P(id), m = move(p);
  const uses = data.builds.filter((b) => b.slots.some((s) => s.pick === id)).map((b) => b.name);
  return `<div class="prow">
    <div class="sp">${link(p, esc(p.name))}<div class="spec">${esc(p.spec)}${uses.length ? `・おすすめ：${esc(uses.join('／'))}` : ''}</div>
      <div class="spec">${m.first && p.history.length > 1 ? `記録中の最安 ${yen(m.lo)}・最高 ${yen(m.hi)}（${md(m.first.d)}から）` : `${md(p.history?.[0]?.d || data.updated)}から記録中`}</div></div>
    <div class="sv"><b>${yen(p.price)}</b>${diffTag(m.diff)}${m.isLow ? '<span class="low">最安</span>' : ''}${spark(p.history)}</div>
  </div>`;
}

function render() {
  const main = document.getElementById('main');
  const ids = Object.keys(data.parts);
  const moved = ids.filter((id) => move(P(id)).diff !== 0);
  document.getElementById('cMoves').textContent = moved.length || '';
  let h = data.notice ? `<div class="notice">${esc(data.notice)}</div>` : '';
  if (view === 'builds') {
    h += data.builds.map(buildCard).join('');
  } else if (view === 'parts') {
    const cats = [...new Set(ids.map((id) => P(id).cat))];
    h += cats.map((c) => `<h2>${esc(c)}</h2><div class="card list">${ids.filter((id) => P(id).cat === c).sort((a, b) => P(a).price - P(b).price).map(partCard).join('')}</div>`).join('');
  } else {
    const down = moved.filter((id) => move(P(id)).diff < 0), up = moved.filter((id) => move(P(id)).diff > 0);
    const lows = ids.filter((id) => move(P(id)).isLow && !moved.includes(id));
    h += `<h2>前回より下がった</h2>` + (down.length ? `<div class="card list">${down.map(partCard).join('')}</div>` : '<div class="empty">ありません</div>');
    h += `<h2>前回より上がった</h2>` + (up.length ? `<div class="card list">${up.map(partCard).join('')}</div>` : '<div class="empty">ありません</div>');
    if (lows.length) h += `<h2>記録中の最安のまま</h2><div class="card list">${lows.map(partCard).join('')}</div>`;
  }
  main.innerHTML = h;
}

document.querySelector('.views').addEventListener('click', (e) => {
  const b = e.target.closest('.view'); if (!b) return;
  view = b.dataset.v;
  document.querySelectorAll('.view').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  render(); window.scrollTo({ top: 0 });
});
document.getElementById('main').addEventListener('click', (e) => {
  const o = e.target.closest('[data-open]');
  if (o) { const k = o.dataset.open; open.has(k) ? open.delete(k) : open.add(k); render(); return; }
  const a = e.target.closest('.alt');
  if (a) {
    const b = data.builds.find((x) => x.id === a.dataset.b), s = b.slots.find((x) => x.slot === a.dataset.s);
    store.pick[b.id] = store.pick[b.id] || {};
    if (a.dataset.p === s.pick) delete store.pick[b.id][s.slot]; else store.pick[b.id][s.slot] = a.dataset.p;
    open.delete(`${b.id}:${s.slot}`); save(); render(); return;
  }
  const r = e.target.closest('[data-reset]');
  if (r) { delete store.pick[r.dataset.reset]; save(); render(); }
});

fetch('data.json', { cache: 'no-cache' }).then((r) => r.json()).then((d) => {
  data = d;
  // データから消えたパーツを選んでいたら、おすすめに戻す
  for (const [bid, m] of Object.entries(store.pick)) for (const [s, id] of Object.entries(m)) if (!data.parts[id]) delete m[s];
  document.getElementById('updated').textContent = `価格の更新日：${d.updated}（${d.source}）`;
  render();
}).catch(() => { document.getElementById('main').innerHTML = '<div class="empty">データを読み込めませんでした</div>'; });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
