'use strict';

const $ = s => document.querySelector(s);
const view = $('#view'), sheet = $('#sheet');
const DAY = 864e5;

const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const fmt = (n, d = 2) => n.toLocaleString('tr-TR', { maximumFractionDigits: d, useGrouping: false });
const parseNum = s => { s = String(s).trim().replace(',', '.'); return /^\d*\.?\d+$|^\d+\.$/.test(s) ? Number(s) : NaN; };
const okKg = n => Number.isFinite(n) && n >= 0 && n <= 999;
const okReps = n => Number.isInteger(n) && n >= 1 && n <= 200;
const newId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

// ---------- Telefondaki kayıt (IndexedDB) ----------
let db;
function openDb() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('antrenman-takip', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('sets', { keyPath: 'id' });
      r.result.createObjectStore('kv');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
// İşlem diske yazılana kadar bekler; yazılamazsa hata verir.
function write(fn) {
  return new Promise((ok, no) => {
    const t = db.transaction(['sets', 'kv'], 'readwrite', { durability: 'strict' });
    t.oncomplete = () => ok();
    t.onabort = t.onerror = () => no(t.error);
    fn(t.objectStore('sets'), t.objectStore('kv'));
  });
}
function readAll() {
  return new Promise((ok, no) => {
    const t = db.transaction(['sets', 'kv']);
    const s = t.objectStore('sets').getAll();
    const k = t.objectStore('kv').getAllKeys(), v = t.objectStore('kv').getAll();
    t.oncomplete = () => ok([s.result, Object.fromEntries(k.result.map((key, i) => [key, v.result[i]]))]);
    t.onerror = () => no(t.error);
  });
}

// ---------- Durum ----------
let sets = [];                 // zamana göre sıralı: {id, t, ex, kg, reps, rir}
let kv = { custom: [], over: {}, ex: 'bench', step: 2.5, backupAt: 0 };
let tab = 'train', weekShift = 0, historyDays = 15;
let mapMode = 'week', mapTotal = {};
let draft = { kg: 20, reps: 10, rir: 2 };
let lastSaved = null, savedAt = 0, busy = false;
let persisted = false, installPrompt = null;
let form = null;               // açık penceredeki düzenleme

async function setKv(key, value) {
  await write((_, k) => k.put(value, key));
  kv[key] = value;
}

function getEx(id) {
  const base = BUILTIN.find(e => e.id === id) || kv.custom.find(e => e.id === id);
  if (!base) return { id, name: 'Bilinmeyen hareket', group: 0, shares: {}, evidence: '' };
  return Object.hasOwn(kv.over, id) ? { ...base, shares: kv.over[id], changed: true } : base;
}
const allEx = () => [...BUILTIN, ...kv.custom.filter(e => !e.hidden)].map(e => getEx(e.id));

function evidenceText(e) {
  if (e.custom) return 'Kendi hareketin';
  if (e.changed) return 'Paylarını sen değiştirdin';
  if (e.evidence === '*') return 'Ölçüm';
  if (e.evidence) return 'Ölçüm yalnızca ' + MUSCLES[e.evidence].toLocaleLowerCase('tr') + ', gerisi tahmin';
  return 'Tahmin';
}
function pointsText(shares, reps, rir) {
  return Object.entries(scoreSet(shares, reps, rir)).sort((a, b) => b[1] - a[1])
    .map(([k, v]) => MUSCLES[k] + ' ' + fmt(v)).join(', ');
}
const setText = s => `${s.kg ? fmt(s.kg) + ' kg' : 'Ek ağırlıksız'} × ${s.reps}`;
const rirText = r => (r >= 6 ? '6+' : r) + ' kaldı';

function dayStart(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; }
function weekStart(shift) {
  const d = dayStart(Date.now());
  d.setDate(d.getDate() - (d.getDay() + 6) % 7 + shift * 7);
  return d;
}

// ---------- Ekranlar ----------
function render() {
  document.querySelectorAll('#tabs button').forEach(b => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  view.innerHTML = { train: trainView, week: weekView, history: historyView, settings: settingsView }[tab]();
}

function backupDue() {
  const fresh = sets.filter(s => s.t > kv.backupAt);
  return fresh.length > 0 && Date.now() - Math.max(kv.backupAt, fresh[0].t) > 7 * DAY;
}

function rirButtons(act, value) {
  return `<fieldset class="rir"><legend>Tükenişe kaç tekrar kaldı?</legend><div>${[0, 1, 2, 3, 4, 5, 6].map(n =>
    `<button type="button" data-act="${act}" data-n="${n}" aria-pressed="${n === value}">${n === 6 ? '6+' : n}</button>`).join('')}</div></fieldset>`;
}

function trainView() {
  const e = getEx(kv.ex), today = dayStart(Date.now()).getTime();
  const mine = sets.filter(s => s.ex === e.id);
  const now = mine.filter(s => s.t >= today);
  const before = mine.filter(s => s.t < today);
  let old = [];
  if (before.length) {
    const d = dayStart(before[before.length - 1].t).getTime();
    old = before.filter(s => s.t >= d);
  }
  const last = lastSaved && sets.find(s => s.id === lastSaved);
  const line = s => `<div class="setline num"><span>${setText(s)}</span><span class="dim">${rirText(s.rir)}</span></div>`;
  return `<div class="train">
    <div class="info">
      ${last ? `<div class="banner"><span><b>Kaydedildi</b><br><span class="small">${esc(pointsText(getEx(last.ex).shares, last.reps, last.rir))}</span></span>
        <button data-act="undo">Geri al</button></div>`
      : backupDue() ? `<div class="banner"><span>Bir haftadan uzun süredir yedek almadın.</span><button data-act="backup">Yedek al</button></div>` : ''}
      ${now.length ? `<b>Bugün, ${now.length} set</b>${now.slice().reverse().map(line).join('')}` : ''}
      ${old.length ? `<div class="dim small" style="margin-top:8px">${new Date(old[0].t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}</div>${old.map(line).join('')}` : ''}
      ${!now.length && !old.length ? '<p class="dim">Bu hareket için henüz kayıt yok.</p>' : ''}
    </div>
    <button class="pick" data-act="pick"><span><b>${esc(e.name)}</b><span class="dim small" id="preview"></span></span><span class="go">Değiştir</span></button>
    <div class="step"><button data-step="kg" data-dir="-1" aria-label="Kiloyu azalt">−</button>
      <label><span>Kilo</span><input id="kg" inputmode="decimal" autocomplete="off" value="${fmt(draft.kg)}"></label>
      <button data-step="kg" data-dir="1" aria-label="Kiloyu artır">+</button></div>
    <div class="step"><button data-step="reps" data-dir="-1" aria-label="Tekrarı azalt">−</button>
      <label><span>Tekrar</span><input id="reps" inputmode="numeric" autocomplete="off" value="${draft.reps}"></label>
      <button data-step="reps" data-dir="1" aria-label="Tekrarı artır">+</button></div>
    ${rirButtons('rir', draft.rir)}
    <button class="primary save" data-act="save">Seti kaydet</button>
  </div>`;
}
function updatePreview() {
  const p = $('#preview');
  if (p) p.textContent = okReps(draft.reps) ? pointsText(getEx(kv.ex).shares, draft.reps, draft.rir) : 'Tekrar 1 ile 200 arasında olmalı';
}

// Köşe noktalarından yumuşak kapalı bir şekil çizer; ! ile biten noktalar sivri kalır.
function blob(points) {
  const p = points.split(' ').map(s => ({ x: parseFloat(s), y: parseFloat(s.split(',')[1]), sharp: s.endsWith('!') })), n = p.length;
  const at = i => p[(i + n) % n], r = v => Math.round(v * 10) / 10;
  const bend = (i, dir) => {          // noktanın teğeti yönündeki denetim noktası
    const c = at(i), a = at(i - 1), b = at(i + 1), o = dir > 0 ? b : a;
    if (c.sharp) return `${r(c.x + (o.x - c.x) / 4)},${r(c.y + (o.y - c.y) / 4)}`;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, k = dir * Math.hypot(o.x - c.x, o.y - c.y) / 3 / len;
    return `${r(c.x + (b.x - a.x) * k)},${r(c.y + (b.y - a.y) * k)}`;
  };
  let d = `M${p[0].x},${p[0].y}`;
  for (let i = 0; i < n; i++) d += `C${bend(i, 1)} ${bend(i + 1, -1)} ${at(i + 1).x},${at(i + 1).y}`;
  return d + 'Z';
}
function bodySvg(parts, total, mode, label) {
  const id = label === 'ön' ? 'f' : 'b', skin = blob(OUTLINE), head = blob(HEAD);
  const half = `<path class="skin" d="${skin}"/><path class="skin" d="${head}"/>` + parts.map(([k, pts]) => {
    const d = blob(pts);
    return (k ? `<path class="m h${heatLevel(total[k], mode)}" data-act="muscle" data-k="${k}" d="${d}"/>` : `<path class="part" d="${d}"/>`)
      + `<path class="shade" fill="url(#${id}-light)" d="${d}"/>`;
  }).join('');
  return `<figure><svg viewBox="-198 4 396 902" role="img" aria-label="Vücudun ${label} tarafı, değerler aşağıdaki listede">
    <defs><radialGradient id="${id}-light" cx=".42" cy=".34" r=".72"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient></defs>
    <g>${half}</g><g transform="scale(-1 1)">${half}</g></svg>
    <figcaption>${label[0].toLocaleUpperCase('tr') + label.slice(1)}</figcaption></figure>`;
}

function weekView() {
  const day = mapMode === 'day';
  const at = shift => {
    if (!day) return weekStart(shift);
    const d = dayStart(Date.now()); d.setDate(d.getDate() + shift); return d;
  };
  const a = at(weekShift), b = at(weekShift + 1);
  const list = sets.filter(s => s.t >= a.getTime() && s.t < b.getTime());
  const total = {}, parts = {};
  for (const s of list) {
    const e = getEx(s.ex), pts = scoreSet(e.shares, s.reps, s.rir);
    for (const k in pts) {
      total[k] = (total[k] || 0) + pts[k];
      const p = (parts[k] ??= {})[e.id] ??= { name: e.name, n: 0, pts: 0, rir: 0 };
      p.n++; p.pts += pts[k]; p.rir += s.rir;
    }
  }
  mapTotal = total;
  const end = new Date(b); end.setDate(end.getDate() - 1);
  const d = x => x.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  const dates = day ? a.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }) : d(a) + ' – ' + d(end);
  const title = [day ? 'Bugün' : 'Bu hafta', day ? 'Dün' : 'Geçen hafta'][-weekShift] || dates;
  const [x, y, z] = HEAT[mapMode], max = Math.max(z, ...Object.values(total));
  const keys = Object.keys(MUSCLES).sort((p, q) => (total[q] || 0) - (total[p] || 0));
  const hit = keys.filter(k => total[k]), missed = keys.filter(k => !total[k]);
  const ranges = ['0', `${x}’${x === 2 ? 'nin' : 'ün'} altı`, `${x}+`, `${y}+`, `${z}+`];
  return `<div class="seg two"><button data-act="mode" data-m="day" aria-pressed="${day}">Gün</button><button data-act="mode" data-m="week" aria-pressed="${!day}">Hafta</button></div>
    <div class="weeknav"><button data-act="week" data-n="-1" aria-label="${day ? 'Önceki gün' : 'Önceki hafta'}">‹</button>
      <div><h1>${title}</h1><span class="dim small">${title === dates ? '' : dates + ', '}${list.length} set</span></div>
      <button data-act="week" data-n="1" aria-label="${day ? 'Sonraki gün' : 'Sonraki hafta'}" ${weekShift === 0 ? 'disabled' : ''}>›</button></div>
    <div class="bodies">${bodySvg(FRONT, total, mapMode, 'ön')}${bodySvg(BACK, total, mapMode, 'arka')}</div>
    <div class="legend">${HEAT_NAMES.map((n, i) => `<span><i class="h${i}"></i>${n}<br><span class="dim num">${ranges[i]}</span></span>`).join('')}</div>
    <p id="muscle-info" class="small" aria-live="polite">${list.length ? 'Puanını görmek için bir kasa dokun.' : day ? 'Bu günde kayıtlı set yok.' : 'Bu haftada kayıtlı set yok.'}</p>
    ${hit.map(k => { const l = heatLevel(total[k], mapMode); return `<details class="muscle"><summary><div class="top"><span>${MUSCLES[k]} <span class="dim small">${HEAT_NAMES[l]}</span></span><b class="num">${fmt(total[k], 1)}</b></div>
      <div class="bar"><i class="h${l}" style="width:${(total[k] / max * 100).toFixed(1)}%"></i></div></summary>
      <div class="parts small">${Object.values(parts[k]).sort((p, q) => q.pts - p.pts).map(p =>
        `<div class="setline"><span>${esc(p.name)}, ${p.n} set, ortalama ${fmt(p.rir / p.n, 1)} tekrar kaldı</span><span class="num">${fmt(p.pts, 1)}</span></div>`).join('')}</div></details>`; }).join('')}
    ${hit.length && missed.length ? `<p class="dim small" style="margin-top:14px">Puan almayanlar: ${missed.map(k => MUSCLES[k]).join(', ')}</p>` : ''}
    <p class="dim small" style="margin-top:14px">1 puan, kabaca o kası doğrudan çalıştıran bir zorlu set. ${day
      ? 'Bir günde ilk setler en çok katkıyı verir, her ek setin katkısı azalır; 11 puandan sonra ek fayda belirsiz.'
      : 'Haftada 4 puanın altı, büyüme için ölçülebilen en düşük miktarın altında kalır. Arttıkça fayda sürer ama her ek setin katkısı azalır.'} Renkler tahmindir, yorgunluk ölçümü değildir.</p>`;
}

function historyView() {
  const days = new Map();
  for (let i = sets.length - 1; i >= 0; i--) {
    const k = dayStart(sets[i].t).getTime();
    if (!days.has(k)) { if (days.size === historyDays) { days.more = true; break; } days.set(k, []); }
    days.get(k).push(sets[i]);
  }
  if (!days.size) return '<h1>Geçmiş</h1><div class="empty">Kaydettiğin setler burada görünecek.</div>';
  return '<h1>Geçmiş</h1><p class="dim small">Düzeltmek veya silmek için sete dokun.</p>' + [...days].map(([k, list]) =>
    `<h2>${new Date(k).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>` +
    list.map(s => `<button class="row" data-act="edit-set" data-id="${esc(s.id)}"><span>${esc(getEx(s.ex).name)}</span>
      <span class="right num">${setText(s)}<br><span class="dim small">${rirText(s.rir)}</span></span></button>`).join('')).join('') +
    (days.more ? '<button class="wide" data-act="more">Daha eskileri göster</button>' : '');
}

function settingsView() {
  return `<h1>Ayarlar</h1>
    ${installPrompt ? '<h2>Uygulama</h2><button class="primary wide" data-act="install">Telefona yükle</button>' : ''}
    <h2>Yedek</h2>
    <p class="dim small">${kv.backupAt ? 'Son yedek: ' + new Date(kv.backupAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) + '. ' : 'Henüz yedek almadın. '}Dosya İndirilenler klasörüne iner. Telefonun bozulursa diye Drive gibi bir yere de kopyala.</p>
    <button class="primary wide" data-act="backup">Yedek al</button>
    <button class="wide" data-act="restore">Yedekten geri yükle</button>
    <p class="dim small">${sets.length} set bu telefonda kayıtlı. ${persisted
      ? 'Tarayıcı bu verileri kalıcı olarak işaretledi.'
      : 'Tarayıcı kalıcı saklama izni vermedi; telefonda yer çok azalırsa kayıtlar silinebilir. Uygulamayı ana ekrana yüklemek bu izni almayı kolaylaştırır.'}</p>
    <h2>Kilo tuşu kaçar kaçar değişsin?</h2>
    <div class="seg">${[1, 1.25, 2.5, 5].map(n => `<button data-act="step" data-n="${n}" aria-pressed="${kv.step === n}">${fmt(n)}</button>`).join('')}</div>
    <h2>Hareketler</h2>
    <button class="wide" data-act="new-ex">Yeni hareket ekle</button>
    <button class="wide" data-act="manage">Kas paylarını düzenle</button>
    <h2>Puan nasıl hesaplanıyor?</h2>
    <p>Kas payı × tükenişe yakınlık × tekrar katsayısı.</p>
    <p class="small dim">Kas payı ana kasta 1, yardımcı kasta 0,5.<br>Kalan tekrar 0-2 ise 1; 3 ise 0,9; 4 ise 0,8; 5 ise 0,7; 6 ve üstü ise 0,5.<br>4-30 tekrar 1; 1-3 tekrar 0,7; 30 üstü 0,5.</p>
    <p class="small dim">İnsanlar tükenişe kalan tekrarı ortalama 1 eksik tahmin ediyor: 2 dediğinde aslında 3 kalmış olabilir.</p>
    <p class="small dim">Set sayımı Pelland ve ark. (2025), tükenişe yakınlığın yönü Robinson ve ark. (2024) ile Refalo ve ark. (2024), tekrar aralığı Lopez ve ark. (2021) çalışmalarına dayanır. Haftalık renkler Pelland ve ark. (2025), günlük üst sınır Remmert ve ark. ön baskısından gelir. Katsayıların kesin değerleri ile günlük 2 ve 5 puan sınırları tahmindir. Bu puanlar vücudunda yapılmış bir ölçüm değildir.</p>
    <p class="small dim">Sürüm 3</p>`;
}

// ---------- Alt pencereler ----------
function openSheet(html, short) {
  sheet.className = short ? 'short' : '';
  document.body.append($('#toast'));
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal();
  sheet.focus();   // klavye kendiliğinden açılmasın
}

function pickSheet(mode) {
  openSheet(`<div class="sheet-body" id="ex-list"></div>
    <div class="sheet-foot"><input class="field" id="ex-search" data-mode="${mode}" placeholder="Hareket veya kas ara" aria-label="Hareket veya kas ara" autocomplete="off">
    <button data-act="close" style="flex:none">Kapat</button></div>`);
  fillList('');
}
const fold = s => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function fillList(q) {
  const mode = $('#ex-search').dataset.mode, words = fold(q).split(/\s+/).filter(Boolean);
  const all = allEx();
  const row = e => `<button class="row" data-act="${mode === 'pick' ? 'choose' : 'edit-ex'}" data-id="${esc(e.id)}"><span><b>${esc(e.name)}</b>
    ${e.note ? `<br><span class="small">${esc(e.note)}</span>` : ''}
    <br><span class="dim small">${Object.entries(e.shares).sort((a, b) => b[1] - a[1]).map(([k, v]) => MUSCLES[k] + ' ' + fmt(v)).join(', ')}<br>${evidenceText(e)}</span></span></button>`;
  let html = '';
  if (words.length) {
    const hits = all.filter(e => {
      const hay = fold(e.name + ' ' + (e.note || '') + ' ' + Object.keys(e.shares).map(k => MUSCLES[k]).join(' '));
      return words.every(w => hay.includes(w));
    });
    html = hits.map(row).join('') || '<div class="empty">Eşleşen hareket yok. Ayarlar’dan kendi hareketini ekleyebilirsin.</div>';
  } else {
    if (mode === 'pick') {
      const recent = [];
      for (let i = sets.length - 1; i >= 0 && recent.length < 6; i--) if (!recent.includes(sets[i].ex)) recent.push(sets[i].ex);
      const list = recent.map(id => all.find(e => e.id === id)).filter(Boolean);
      if (list.length) html += '<h2 style="margin-top:0">Son yaptıkların</h2>' + list.map(row).join('');
    }
    GROUPS.forEach((g, i) => { const l = all.filter(e => e.group === i); if (l.length) html += `<h2>${g}</h2>` + l.map(row).join(''); });
  }
  $('#ex-list').innerHTML = html;
  $('#ex-list').scrollTop = 0;
}

function setSheet(id) {
  const s = sets.find(x => x.id === id);
  if (!s) return;
  form = { ...s };
  openSheet(`<div class="sheet-body stack"><h1>${esc(getEx(s.ex).name)}</h1>
    <label>Kilo<input class="field" id="f-kg" inputmode="decimal" autocomplete="off" value="${fmt(s.kg)}"></label>
    <label>Tekrar<input class="field" id="f-reps" inputmode="numeric" autocomplete="off" value="${s.reps}"></label>
    ${rirButtons('f-rir', s.rir)}
    <button class="danger" data-act="delete-set">Bu seti sil</button></div>
    <div class="sheet-foot"><button data-act="close">Vazgeç</button><button class="primary" data-act="update-set">Kaydet</button></div>`, true);
}

function exSheet(id) {
  const e = id ? getEx(id) : { name: '', group: 0, shares: {}, custom: true };
  form = { id, custom: !!e.custom, shares: { ...e.shares } };
  openSheet(`<div class="sheet-body">
    ${e.custom ? `<div class="stack"><label>Hareketin adı<input class="field" id="f-name" maxlength="60" autocomplete="off" value="${esc(e.name)}"></label>
      <label>Bölge<select class="field" id="f-group">${GROUPS.map((g, i) => `<option value="${i}" ${i === e.group ? 'selected' : ''}>${g}</option>`).join('')}</select></label></div>`
      : `<h1>${esc(e.name)}</h1>`}
    <p class="dim small" style="margin-top:12px">Ana kasa 1, yardımcı kasa 0,5 ver.${id ? ' Değişiklik eski setlerin puanını da günceller.' : ''}</p>
    ${Object.keys(MUSCLES).map(k => `<div class="share"><span>${MUSCLES[k]}</span>${[0, 0.5, 1].map(n =>
      `<button data-act="share" data-k="${k}" data-n="${n}" aria-label="${MUSCLES[k]} ${fmt(n)}" aria-pressed="${(e.shares[k] || 0) === n}">${fmt(n)}</button>`).join('')}</div>`).join('')}
    ${e.changed ? '<button class="wide" data-act="reset-ex">Başlangıç paylarına dön</button>' : ''}
    ${id && e.custom ? '<button class="wide danger" data-act="hide-ex">Hareketi listeden kaldır</button>' : ''}
    </div><div class="sheet-foot"><button data-act="close">Vazgeç</button><button class="primary" data-act="save-ex">Kaydet</button></div>`);
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  // Açık pencere sayfanın üstünde durduğu için bildirim onun içine taşınır.
  (sheet.open ? sheet : document.body).append(t);
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 3200);
}
function closeSheet() { document.body.append($('#toast')); if (sheet.open) sheet.close(); form = null; }
sheet.addEventListener('close', () => { document.body.append($('#toast')); form = null; });

// ---------- Yedek ----------
async function backup() {
  const at = Date.now();
  const data = { app: 'antrenman-takip', version: 1, at, sets, custom: kv.custom, over: kv.over };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const d = new Date(at), p = n => String(n).padStart(2, '0');
  const a = document.createElement('a');
  a.href = url; a.download = `antrenman-yedek-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 6e4);
  await setKv('backupAt', at);
  render();
  toast('Yedek dosyası indiriliyor');
}

function cleanShares(o) {
  const out = {};
  for (const k of Object.keys(MUSCLES)) if (o && (o[k] === 0.5 || o[k] === 1)) out[k] = o[k];
  return out;
}
function readBackup(text) {
  const d = JSON.parse(text);
  if (!d || d.app !== 'antrenman-takip' || !Array.isArray(d.sets)) throw new Error('format');
  const okId = x => typeof x === 'string' && x.length > 0 && x.length < 80;
  return {
    sets: d.sets.filter(s => s && okId(s.id) && okId(s.ex) && Number.isFinite(s.t) && s.t > 0 && s.t < 4e12 && okKg(s.kg) && okReps(s.reps)
      && Number.isInteger(s.rir) && s.rir >= 0 && s.rir <= 6).map(({ id, t, ex, kg, reps, rir }) => ({ id, t, ex, kg, reps, rir })),
    total: d.sets.length,
    custom: (Array.isArray(d.custom) ? d.custom : []).filter(e => e && okId(e.id) && !BUILTIN.some(b => b.id === e.id) && typeof e.name === 'string' && Number.isInteger(e.group) && GROUPS[e.group])
      .map(e => ({ id: e.id, name: e.name.slice(0, 60), group: e.group, shares: cleanShares(e.shares), custom: true, hidden: !!e.hidden })),
    over: Object.fromEntries(Object.entries(d.over || {}).filter(([id]) => BUILTIN.some(b => b.id === id)).map(([id, s]) => [id, cleanShares(s)])),
  };
}
async function restore(file) {
  let d;
  try { d = readBackup(await file.text()); } catch { toast('Bu dosya geçerli bir yedek değil'); return; }
  const skipped = d.total - d.sets.length;
  if (!confirm(`Yedekte ${d.sets.length} set var. Telefondaki ${sets.length} setle birleştirilsin mi? Aynı set iki yerde de varsa yedekteki hali kalır.`
    + (skipped ? ` Bozuk olan ${skipped} set atlanacak.` : ''))) return;
  const ids = new Set(d.custom.map(e => e.id));
  const custom = [...kv.custom.filter(e => !ids.has(e.id)), ...d.custom], over = { ...kv.over, ...d.over };
  await write((s, k) => { d.sets.forEach(x => s.put(x)); k.put(custom, 'custom'); k.put(over, 'over'); });
  await load();
  render(); updatePreview();
  toast('Yedek geri yüklendi');
}

// ---------- Eylemler ----------
function choose(id) {
  const last = sets.findLast(s => s.ex === id);
  draft = last ? { kg: last.kg, reps: last.reps, rir: last.rir } : { kg: getEx(id).bw ? 0 : 20, reps: 10, rir: 2 };
}
function bump(field, dir) {
  if (field === 'kg') {
    const n = okKg(draft.kg) ? draft.kg : 0;
    draft.kg = Math.min(999, Math.max(0, Math.round((n + dir * kv.step) * 100) / 100));
    $('#kg').value = fmt(draft.kg);
  } else {
    draft.reps = Math.min(200, Math.max(1, (okReps(draft.reps) ? draft.reps : 1) + dir));
    $('#reps').value = draft.reps;
  }
  updatePreview();
}
function press(btn) {
  const wrap = btn.parentElement;
  wrap.querySelectorAll('[aria-pressed]').forEach(b => { if (b.dataset.k === btn.dataset.k) b.setAttribute('aria-pressed', b === btn); });
}
const goTop = () => { view.scrollTop = 0; };

const actions = {
  tab(b) { tab = b.dataset.tab; weekShift = 0; historyDays = 15; lastSaved = null; render(); updatePreview(); goTop(); },
  pick() { pickSheet('pick'); },
  close: closeSheet,
  async choose(b) { await setKv('ex', b.dataset.id); lastSaved = null; choose(kv.ex); closeSheet(); render(); updatePreview(); goTop(); },
  rir(b) { draft.rir = Number(b.dataset.n); press(b); updatePreview(); },
  async save() {
    if (Date.now() - savedAt < 700) return;   // yanlışlıkla çift dokunma
    if (!okKg(draft.kg)) return toast('Kilo 0 ile 999 arasında olmalı');
    if (!okReps(draft.reps)) return toast('Tekrar 1 ile 200 arasında olmalı');
    const s = { id: newId(), t: Date.now(), ex: kv.ex, ...draft };
    await write(x => x.put(s));
    savedAt = Date.now(); sets.push(s); lastSaved = s.id;
    navigator.vibrate?.(30);
    document.activeElement?.blur();
    render(); updatePreview(); goTop();
    if (!persisted) askPersist();
  },
  async undo() {
    const id = lastSaved;
    await write(x => x.delete(id));
    sets = sets.filter(s => s.id !== id); lastSaved = null;
    render(); updatePreview(); toast('Son set geri alındı');
  },
  mode(b) { mapMode = b.dataset.m; weekShift = 0; render(); },
  muscle(b) {
    const k = b.dataset.k, p = mapTotal[k] || 0;
    view.querySelectorAll('.m').forEach(m => m.classList.toggle('sel', m.dataset.k === k));
    $('#muscle-info').innerHTML = `<b>${MUSCLES[k]}: ${fmt(p, 1)} puan</b>, ${HEAT_NAMES[heatLevel(p, mapMode)].toLocaleLowerCase('tr')}`;
  },
  week(b) { weekShift = Math.min(0, weekShift + Number(b.dataset.n)); render(); goTop(); },
  more() { historyDays += 15; render(); },
  'edit-set'(b) { setSheet(b.dataset.id); },
  'f-rir'(b) { form.rir = Number(b.dataset.n); press(b); },
  async 'update-set'() {
    const kg = parseNum($('#f-kg').value), reps = parseNum($('#f-reps').value);
    if (!okKg(kg)) return toast('Kilo 0 ile 999 arasında olmalı');
    if (!okReps(reps)) return toast('Tekrar 1 ile 200 arasında olmalı');
    const s = { ...form, kg, reps };
    await write(x => x.put(s));
    sets = sets.map(x => x.id === s.id ? s : x);
    closeSheet(); render(); toast('Set güncellendi');
  },
  async 'delete-set'() {
    if (!confirm('Bu set silinsin mi? Geri alınamaz.')) return;
    const id = form.id;
    await write(x => x.delete(id));
    sets = sets.filter(s => s.id !== id);
    closeSheet(); render(); toast('Set silindi');
  },
  backup,
  restore() { $('#restore-file').click(); },
  async step(b) { await setKv('step', Number(b.dataset.n)); press(b); },
  'new-ex'() { exSheet(null); },
  manage() { pickSheet('manage'); },
  'edit-ex'(b) { exSheet(b.dataset.id); },
  share(b) { const n = Number(b.dataset.n); if (n) form.shares[b.dataset.k] = n; else delete form.shares[b.dataset.k]; press(b); },
  async 'save-ex'() {
    if (!Object.keys(form.shares).length) return toast('En az bir kas seç');
    if (form.custom) {
      const name = $('#f-name').value.trim();
      if (!name) return toast('Hareketin adını yaz');
      const e = { id: form.id || 'c-' + newId(), name, group: Number($('#f-group').value), shares: form.shares, custom: true };
      await setKv('custom', [...kv.custom.filter(x => x.id !== e.id), e]);
    } else {
      const base = BUILTIN.find(e => e.id === form.id).shares, over = { ...kv.over };
      const same = Object.keys(MUSCLES).every(k => (base[k] || 0) === (form.shares[k] || 0));
      if (same) delete over[form.id]; else over[form.id] = form.shares;
      await setKv('over', over);
    }
    closeSheet(); render(); toast('Hareket kaydedildi');
  },
  async 'reset-ex'() {
    const over = { ...kv.over }; delete over[form.id];
    await setKv('over', over);
    closeSheet(); render(); toast('Başlangıç paylarına dönüldü');
  },
  async 'hide-ex'() {
    if (!confirm('Hareket listeden kaldırılsın mı? Eski setlerin ve puanları kalır.')) return;
    const id = form.id;
    await setKv('custom', kv.custom.map(e => e.id === id ? { ...e, hidden: true } : e));
    if (kv.ex === id) { await setKv('ex', 'bench'); choose('bench'); }
    closeSheet(); render(); toast('Hareket kaldırıldı');
  },
  async install() { const p = installPrompt; installPrompt = null; p.prompt(); await p.userChoice; render(); },
};

async function run(fn) {
  if (busy) return;
  busy = true;
  try { await fn(); }
  catch (e) { console.error(e); toast('Kaydedilemedi. Telefonda yer kalmamış olabilir, tekrar dene.'); }
  finally { busy = false; }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b) return void run(() => actions[b.dataset.act](b));
  const s = e.target.closest('[data-step]');
  if (s && e.detail === 0) bump(s.dataset.step, Number(s.dataset.dir));  // klavye ve ekran okuyucu
  if (e.target === sheet) closeSheet();
});

// +/− tuşları: bir dokunuş bir adım, basılı tutunca hızlanır
let holdTimer;
const stopHold = () => clearTimeout(holdTimer);
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-step]');
  if (!b || e.button) return;
  stopHold();
  const go = wait => { bump(b.dataset.step, Number(b.dataset.dir)); holdTimer = setTimeout(go, wait, 90); };
  go(450);
});
['pointerup', 'pointercancel', 'blur'].forEach(n => window.addEventListener(n, stopHold));
document.addEventListener('visibilitychange', () => {
  stopHold();
  // Gece yarısından sonra geri dönülürse "Bugün" ve "Bu hafta" tazelenir.
  if (!document.hidden && db && !sheet.open && !view.contains(document.activeElement)) { render(); updatePreview(); }
});
document.addEventListener('contextmenu', e => { if (e.target.closest('button')) e.preventDefault(); });

document.addEventListener('input', e => {
  if (e.target.id === 'kg') draft.kg = parseNum(e.target.value);
  if (e.target.id === 'reps') { draft.reps = parseNum(e.target.value); updatePreview(); }
  if (e.target.id === 'ex-search') fillList(e.target.value);
});
document.addEventListener('focusin', e => { if (e.target.id === 'kg' || e.target.id === 'reps') e.target.select(); });
$('#restore-file').addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = '';
  if (f) run(() => restore(f));
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; if (tab === 'settings') render(); });
window.addEventListener('appinstalled', () => { installPrompt = null; askPersist(); if (tab === 'settings') render(); });

async function askPersist() {
  try { persisted = await navigator.storage.persisted() || await navigator.storage.persist(); } catch { /* desteklenmiyor */ }
}

// ---------- Açılış ----------
async function load() {
  const [s, k] = await readAll();
  sets = s.sort((a, b) => a.t - b.t);
  kv = { ...kv, ...k };
}
(async () => {
  try { db = await openDb(); await load(); }
  catch (e) {
    console.error(e);
    view.innerHTML = '<h1>Kayıtlar açılamadı</h1><p>Uygulamayı kapatıp yeniden aç. Gizli sekmedeysen normal sekmeye geç.</p>';
    $('#tabs').hidden = true;
    return;
  }
  choose(kv.ex);
  render(); updatePreview();
  await askPersist();
  if (tab === 'settings') render();
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
