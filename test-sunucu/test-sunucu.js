/*
 * PlanFlow TEST SUNUCUSU (sahte arka uç)
 * ------------------------------------------------------------
 * Gerçek sunucuya (64.226.85.170) HİÇBİR bağlantı yapmaz.
 * - 5000 portunda socket.io + REST API taklidi yapar
 * - 8080 portunda PlanFlow arayüzünü sunar
 * - Tüm veriler bu klasördeki test-veri.json dosyasında tutulur
 *
 * Giriş: herhangi bir e-posta + herhangi bir şifre (admin yetkili)
 * Verileri sıfırlamak için test-veri.json dosyasını silin.
 */
const path = require('path');
const fs = require('fs');
const http = require('http');
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { Server } = require('socket.io');

// Portlar / veri dosyası ortam değişkeniyle değiştirilebilir (ör. ikinci bir deneme örneği için); varsayılanlar aynı
const API_PORT = Number(process.env.API_PORT) || 5000;
const WEB_PORT = Number(process.env.WEB_PORT) || 8080;
const DB_FILE = process.env.TEST_VERI || path.join(__dirname, 'test-veri.json');
const WEB_DIR = path.join(__dirname, '..', 'planflow-web');

// ---------------- veri deposu ----------------
let db = {};
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { db = {}; }
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)), 200);
}
const now = () => new Date().toISOString();
const newId = () => Date.now().toString(16) + Math.random().toString(16).slice(2, 12).padEnd(10, '0');
const col = (name) => (db[name] ||= []);

const ADMIN_ROLE = { _id: 'role_admin', id: 'role_admin', name: 'admin', permissions: [{ module: '*', actions: ['*'] }] };
function ensureSeed() {
  const roles = col('role');
  if (!roles.find((r) => r._id === ADMIN_ROLE._id)) roles.push({ ...ADMIN_ROLE, created_at: now() });
  const users = col('user');
  if (!users.find((u) => u._id === 'user_admin')) {
    users.push({
      _id: 'user_admin', id: 'user_admin', name: 'Test Admin', full_name: 'Test Admin',
      first_name: 'Test', last_name: 'Admin', email: 'admin@test.local', username: 'admin',
      is_admin: true, is_active: true, role: ADMIN_ROLE, created_at: now(),
    });
  }
  save();
}
ensureSeed();

// JWT biçiminde (imzasız) test token'ı — arayüz süresini okuyor
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
function makeToken(user, type = 'access') {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + (type === 'access' ? 30 * 24 * 3600 : 90 * 24 * 3600);
  return [b64u({ alg: 'HS256', typ: 'JWT' }), b64u({ sub: user._id, user_id: user._id, id: user._id, email: user.email, type, iat, exp }), 'test-imza'].join('.');
}
function userFromToken(tok) {
  try {
    const p = JSON.parse(Buffer.from(String(tok).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());
    return col('user').find((u) => u._id === p.sub || u.id === p.sub) || null;
  } catch { return null; }
}

// Test ortamında herkes admin olarak girer (kayıtlı rolü değiştirmeden)
const asTestUser = (u) => (u ? { ...u, id: u.id || u._id, is_admin: true, is_active: true, role: ADMIN_ROLE } : u);

function makeUser(email) {
  const users = col('user');
  let u = users.find((x) => x.email && email && x.email.toLowerCase() === String(email).toLowerCase());
  if (u) return asTestUser(u);
  if (!u) {
    const name = String(email || 'test').split('@')[0];
    u = { _id: newId(), name, full_name: name, email, username: name, is_admin: true, is_active: true, role: ADMIN_ROLE, created_at: now() };
    u.id = u._id; users.push(u); save();
  }
  return u;
}

// ---------------- isim yardımcıları ----------------
const plural = (w) =>
  /(s|x|z|ch|sh)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's';
const camel = (s) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
function listKeys(res) {
  const last = res.split('_').pop();
  const ks = new Set([plural(res), plural(last), camel(plural(res)), res, 'data', 'items', 'list', 'results', 'records', 'rows']);
  return [...ks];
}
function oneKeys(res) {
  const last = res.split('_').pop();
  return [...new Set([res, last, camel(res), 'data', 'item', 'record'])];
}
function listPayload(res, arr) {
  const o = { success: true, total: arr.length, count: arr.length,
    pagination: { page: 1, limit: arr.length || 50, total: arr.length, totalPages: 1, pages: 1 } };
  for (const k of listKeys(res)) o[k] = arr;
  return o;
}
function onePayload(res, item) {
  const o = { success: true, message: 'Tamam' };
  for (const k of oneKeys(res)) o[k] = item;
  return o;
}
function pickId(res, p) {
  if (p == null) return null;
  if (typeof p !== 'object') return String(p);
  const last = res.split('_').pop();
  return p.id || p._id || p[`${res}_id`] || p[`${camel(res)}Id`] || p[`${last}_id`] || p[`${last}Id`] ||
    p[res]?._id || p[res]?.id || p.data?._id || p.data?.id || null;
}
function pickBody(res, p) {
  if (!p || typeof p !== 'object') return {};
  const last = res.split('_').pop();
  const b = p[res] || p[last] || p.data || p.updates || p.payload || p;
  const c = { ...b };
  delete c.token;
  return c;
}

// Arayüz kodundan çıkarılmış: hangi cevap hangi alan adlarını bekliyor
let FIELDS = {};
try { FIELDS = JSON.parse(fs.readFileSync(path.join(__dirname, 'cevap-alanlari.json'), 'utf8')); } catch {}
function splitEvent(event) {
  const parts = event.split(':');
  const action = parts.length > 1 ? parts.pop() : '';
  return [parts.join('_'), action];
}
function fitFields(event, out) {
  const spec = FIELDS[event + '_response'];
  if (!spec || !out || out.success === false) return out;
  const [res] = splitEvent(event);
  const list = col(res);
  // cevaptaki mevcut liste / kayıt
  const arr = Object.values(out).find(Array.isArray) || list;
  const one = out[res] !== undefined && !Array.isArray(out[res]) ? out[res] : (out.data && !Array.isArray(out.data) ? out.data : null);
  for (const [k, typ] of Object.entries(spec)) {
    if (out[k] !== undefined && !(Array.isArray(out[k]) !== (typ === 'arr') && typ)) {
      // tip uyumsuzsa aşağıda düzelt
    }
    if (['access_token', 'refresh_token', 'user'].includes(k) && out[k] !== undefined) continue;
    if (k === 'current_path') { out[k] = out[k] ?? '/'; continue; }
    if (k === 'tree') { out[k] = arr; continue; }
    const looksList = typ === 'arr' || (typ !== 'obj' && /s$/.test(k) && !/(status|stats|address|details|settings|access)$/.test(k));
    if (looksList) out[k] = Array.isArray(out[k]) ? out[k] : arr;
    else if (typ === 'obj' || /stats|summary|statistics|metrics/.test(k)) out[k] = (out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) ? out[k] : {};
    else out[k] = (out[k] !== undefined && !Array.isArray(out[k])) ? out[k] : one;
  }
  return out;
}

// ---------------- iş emri: gerçek sunucunun kayıtta yaptıkları (test taklidi) ----------------
// Numara (WO-YYYY-N, alt: WO-YYYY-N-k), tip (MAIN/SUB), is_deleted, product_code ve sipariş kalemindeki planlanan adet.
function ilerlemeEkle(arr) {
  const kartlar = new Map();
  for (const c of col('board_card')) {
    if (!c || c.is_fire || c.kalite_karti || c.status === 'kapali') continue;
    if (!kartlar.has(c.work_order_id)) kartlar.set(c.work_order_id, []);
    kartlar.get(c.work_order_id).push(c);
  }
  const cocuk = new Map();
  for (const w of arr) {
    if (!w.parent_work_order_id) continue;
    if (!cocuk.has(w.parent_work_order_id)) cocuk.set(w.parent_work_order_id, []);
    cocuk.get(w.parent_work_order_id).push(w);
  }
  const kendi = new Map(), uretilen = new Map();
  for (const w of arr) {
    const adimlar = (w.steps || []).map((s) => +s.sequence || 0).sort((a, b) => a - b);
    const n = adimlar.length, son = n ? adimlar[n - 1] : 0;
    const hedef = +(w.target_quantity || w.planned_quantity || w.quantity) || 0;
    let is = 0, ur = 0;
    for (const c of kartlar.get(w._id) || []) {
      const q = +c.quantity || 0, i = adimlar.indexOf(+c.step_sequence) + 1;
      if (!n || i < 1) continue;
      const pay = c.status === 'hazir' ? i : c.status === 'devam_ediyor' ? i - 0.5 : i - 1;
      is += q * (pay / n);
      if (c.status === 'hazir' && +c.step_sequence === son) ur += q;
    }
    uretilen.set(w._id, ur);
    let o = hedef > 0 ? is / hedef : 0;
    if (w.status === 'Tamamlandı' || (hedef > 0 && Math.max(+w.completed_quantity || 0, ur) >= hedef)) o = 1;
    kendi.set(w._id, Math.max(0, Math.min(1, o)));
  }
  const genel = new Map();
  const hesap = (w, yol) => {
    if (genel.has(w._id)) return genel.get(w._id);
    if (yol.has(w._id)) return kendi.get(w._id) || 0;   // döngü koruması
    yol.add(w._id);
    const alt = cocuk.get(w._id) || [];
    const g = (kendi.get(w._id) + alt.reduce((t, c) => t + hesap(c, yol), 0)) / (1 + alt.length);
    yol.delete(w._id);
    genel.set(w._id, g);
    return g;
  };
  return arr.map((w) => ({ ...w, pf_uretilen: uretilen.get(w._id), pf_ilerleme: kendi.get(w._id), pf_genel: hesap(w, new Set()) }));
}

// Akış Tahtası: yeni iş emrinin HEDEF adedi kadar ilk kart, ilk adımda "üretime hazır" (bekliyor) — kullanıcı isteği 2026-12-03.
function hedefKarti(w) {
  const q = +(w.planned_quantity ?? w.quantity ?? 0) || 0;
  const ilk = (w.steps || []).slice().sort((a, b) => (+a.sequence || 0) - (+b.sequence || 0))[0];
  if (!q || !ilk) return;
  const kartlar = col('board_card');
  if (kartlar.some((c) => c.work_order_id === w._id)) return;
  const _id = newId();
  kartlar.push({
    _id, id: _id, work_order_id: w._id, work_order_no: w.work_order_no, step_sequence: +ilk.sequence || 1, quantity: q,
    status: 'bekliyor', category: 'uretim', order: Date.now(), machine_id: null, machine_code: null, operator_id: null, operator_name: null,
    notes: '', created_at: now(), updated_at: now(), created_by: null, created_by_name: 'Sistem', created_source: 'sistem_hedef',
    source_card_id: null, source_step_sequence: null, diverged: false, divergence_type: null, divergence_explanation: null,
    is_fire: false, is_link: false, parti_ids: [],
  });
}

function isEmriSunucuIsleri(wo, liste) {
  const yil = new Date().getFullYear();
  const enBuyuk = liste.reduce((m, w) => {
    const r = /^WO-(\d{4})-(\d+)$/.exec(w.work_order_no || '');
    return r && +r[1] === yil ? Math.max(m, +r[2]) : m;
  }, 0);
  const ekle = (w, no, tip, ust) => {
    Object.assign(w, {
      work_order_no: no, wo_type: tip, is_deleted: false, deleted_at: null,
      product_code: w.product_code || w.part_code || '', line_number: w.line_number ?? (w.order_item_id != null ? +w.order_item_id : null),
      completed_quantity: 0, scrap_quantity: 0, current_step_sequence: 1,
      parent_work_order_id: ust ? ust._id : null, parent_work_order_no: ust ? ust.work_order_no : null,
    });
    w.id = w._id;
    liste.push(w);
    // sipariş kalemi: planlanan adet
    const sip = (db.order || []).find((o) => o._id === w.order_id);
    const kalem = sip && (sip.items || []).find((k) => String(k.line_number) === String(w.order_item_id));
    if (kalem) {
      const q = +(w.planned_quantity ?? w.quantity ?? 0) || 0;
      kalem.planned_quantity = (+kalem.planned_quantity || 0) + q;
      kalem.work_order_quantity = (+kalem.work_order_quantity || 0) + q;
    }
    hedefKarti(w);
  };
  const anaNo = `WO-${yil}-${enBuyuk + 1}`;
  const altlar = Array.isArray(wo.sub_work_orders) ? wo.sub_work_orders : [];
  delete wo.sub_work_orders;
  ekle(wo, wo.work_order_no || anaNo, wo.parent_work_order_id ? 'SUB' : 'MAIN', null);
  altlar.forEach((a, i) => {
    const alt = { is_active: true, order_id: wo.order_id, ...a, _id: newId(), created_at: now(), updated_at: now() };
    if (!alt.order_id) alt.order_id = wo.order_id;
    ekle(alt, `${wo.work_order_no}-${i + 1}`, 'SUB', wo);
  });
}

// ---------------- genel olay işleyici ----------------
function handle(event, payload, socket) {
  const [res, action] = splitEvent(event);
  const items = col(res);
  const id = pickId(res, payload);
  const find = () => items.find((x) => x._id === id || x.id === id);

  if (/^(get_all|list|get_list|search|get_by_|get_pending|get_all_with_stats|list_)/.test(action) || action.endsWith('_list')) {
    let arr = items.filter((x) => !(x && x.is_deleted === true)); // gerçek sunucu gibi: silinmiş kayıtlar listelenmez
    // İş emri listesi: ilerleme alanları (kayda yazılmaz, yalnızca yanıtta) — kullanıcı isteği 2026-12-03:
    //  pf_uretilen : Akış Tahtası ile aynı "üretilen" (son adımda hazır kartlar)
    //  pf_ilerleme : iş emrinin KENDİ ilerlemesi, bütün partiler dahil — kart, rotadaki adımına göre katkı yapar:
    //                hazır = adım bitti, devam ediyor = yarım adım, bekliyor = adımın başı. Tamamlandı / completed_quantity ≥ hedef = 1.
    //  pf_genel    : kendi + altındaki bütün alt iş emirleri (özyinelemeli), her iş emri eşit ağırlık.
    if (res === 'workorder') arr = ilerlemeEkle(arr);
    const q = payload && (payload.query || payload.search || payload.q);
    if (q && typeof q === 'string') {
      const s = q.toLowerCase();
      arr = arr.filter((x) => JSON.stringify(x).toLowerCase().includes(s));
    }
    return listPayload(res, arr);
  }
  if (/^(get|get_by_id|get_one|detail|details)$/.test(action)) return onePayload(res, find() || null);
  if (/^(create|add)$/.test(action) || action.endsWith('_create') || action.endsWith('_add')) {
    const item = { is_active: true, ...pickBody(res, payload), _id: newId(), created_at: now(), updated_at: now() };
    item.id = item._id;
    if (res === 'workorder') { isEmriSunucuIsleri(item, items); save(); socket.broadcast.except('uzak').emit('workorder:created', item); return onePayload(res, item); }
    items.push(item); save();
    socket.broadcast.except('uzak').emit(`${res}:created`, item); // uzak (dar mod) bağlantıya gitmez
    return onePayload(res, item);
  }
  if (/^(update|edit|patch|set)/.test(action) || action.endsWith('_edit') || action.endsWith('_update')) {
    const item = find();
    if (item) { Object.assign(item, pickBody(res, payload), { _id: item._id, id: item.id, updated_at: now() }); save(); }
    if (item) socket.broadcast.except('uzak').emit(`${res}:updated`, item); // uzak (dar mod) bağlantıya gitmez
    return onePayload(res, item || null);
  }
  if (/^(delete|remove)/.test(action) || action.endsWith('_delete')) {
    const i = items.findIndex((x) => x._id === id || x.id === id);
    if (i >= 0) { items.splice(i, 1); save(); }
    return { success: true, message: 'Silindi', deleted_id: id, id };
  }
  if (res === 'dashboard') {
    const d = (db.dashboard_ayar ||= { widgets: [], widget_sizes: {} });
    if (/update|reset/.test(action)) {
      if (payload?.widgets) d.widgets = payload.widgets;
      if (payload?.widget_id) d.widget_sizes[payload.widget_id] = { width: payload.width, height: payload.height };
      if (action.startsWith('reset')) { d.widgets = []; d.widget_sizes = {}; }
      save();
    }
    return { success: true, data: { ...d, all_sizes: d.widget_sizes, catalog: [], stats: {}, summary: {} },
      widget_sizes: d.widget_sizes, widgets: d.widgets, all_sizes: d.widget_sizes };
  }
  if (/stat|summary|metrics|counts/.test(action)) {
    return { success: true, stats: {}, statistics: {}, summary: {}, data: {}, total: items.length };
  }
  return { success: true, data: [], items: [], message: 'Test sunucusu: işlem kabul edildi' };
}

// ---------------- REST API ----------------
const api = express();
api.use(cors());
api.use(express.json({ limit: '50mb' }));
const upload = multer({ dest: path.join(__dirname, 'yuklemeler') });
// Bazı REST adresleri özel biçim bekliyor
const REST_SHAPES = {
  '/api/planlama/veri': () => ({ isler: [], makinalar: [], islemler: [], operatorler: [], tatiller: [] }),
};
api.all('/api/*', upload.any(), (req, res, next) => {
  // indirilmiş fotoğraf/dosyalar aşağıdaki /api/files/download/* adresinden sunulur
  if (req.method === 'GET' && req.path.startsWith('/api/files/download/')) return next();
  console.log('[REST]', req.method, req.originalUrl);
  const snap = req.method === 'GET' && db.__rest && db.__rest[req.path];
  if (snap) return res.json(snap); // gerçek sistemden aktarılmış veri
  const shape = REST_SHAPES[req.path];
  if (shape) return res.json(shape(req));
  res.json({ success: true, data: [], items: [], sessions: [], analyses: [], materials: [], stats: {}, message: 'Test sunucusu' });
});
api.get('/', (_, res) => res.json({ ok: true, server: 'PlanFlow TEST sunucusu' }));
api.get('/health', (_, res) => res.json({ ok: true }));

// ---------------- "Veri Çek" (arayüzdeki kenar çubuğu butonu) ----------------
// Gerçek sunucudan SADECE OKUMA ile veri çeker (veri-aktar.js'teki güvenlik filtresiyle).
// Şifre saklanmaz, günlüğe yazılmaz. Eski veri yedeklenir; Akış Tahtası test kayıtları korunur.
const { aktar: veriAktar, GERCEK_SUNUCU, DOSYA_DIR, SECENEKLER, OKUMA_LISTESI } = require('./veri-aktar');
let veriCek = { calisiyor: false, log: [], hata: null, bitti: null, ozet: null };
let veriCekDur = false;
api.post('/test/veri-cek/durdur', (_, res) => { veriCekDur = true; res.json({ success: true }); });

// Fotoğraflar / dosyalar: "Veri Çek" ile test-sunucu/dosyalar/ altına indirilenler buradan sunulur
api.get('/api/files/download/*', (req, res) => {
  let rel = '';
  try { rel = decodeURIComponent(req.params[0] || ''); } catch { rel = req.params[0] || ''; }
  const p = path.resolve(DOSYA_DIR, rel.replace(/\\/g, '/').replace(/^\/+/, ''));
  if (!p.startsWith(path.resolve(DOSYA_DIR) + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile()) {
    return res.status(404).json({ success: false, error: 'Dosya test ortamında yok (Veri Çek ile indirilmemiş)' });
  }
  res.sendFile(p);
});
api.get('/test/veri-cek/durum', (_, res) => {
  const a = db.__aktarim || null;
  res.json({ success: true, ...veriCek, kaynak: GERCEK_SUNUCU, son_aktarim: a ? { tarih: a.tarih, kaynak: a.kaynak } : null });
});
// "Veri Çek" ekranındaki onay kutuları
api.get('/test/veri-cek/secenekler', (_, res) => res.json({ success: true, secenekler: SECENEKLER }));
api.post('/test/veri-cek', async (req, res) => {
  if (veriCek.calisiyor) return res.status(409).json({ success: false, error: 'Veri çekme zaten sürüyor' });
  const email = String(req.body?.email || '').trim();
  const sifre = String(req.body?.sifre || '');
  if (!email || !sifre) return res.status(400).json({ success: false, error: 'E-posta ve şifre gerekli' });
  // secim: çekilecek seçeneklerin anahtarları. Gönderilmezse hepsi çekilir (eski davranış).
  const gecerli = new Set(SECENEKLER.map((x) => x.anahtar));
  const secim = Array.isArray(req.body?.secim) ? req.body.secim.filter((k) => gecerli.has(k)) : [...gecerli];
  if (!secim.length) return res.status(400).json({ success: false, error: 'En az bir veri seçin' });
  const secili = new Set(secim);
  veriCek = { calisiyor: true, log: [], hata: null, bitti: null, ozet: null, baslangic: now() };
  veriCekDur = false;
  res.json({ success: true, message: 'Başladı' });
  const log = (s) => { veriCek.log.push(String(s)); if (veriCek.log.length > 400) veriCek.log.shift(); };
  try {
    log('Kaynak: ' + GERCEK_SUNUCU + ' (sadece okuma)');
    const adlar = SECENEKLER.filter((x) => secili.has(x.anahtar)).map((x) => x.ad);
    log(`Seçilen (${adlar.length}/${SECENEKLER.length}): ${adlar.join(', ')}`);
    const { db: cekilen, ozet } = await veriAktar({
      email, sifre, log, durduruldu: () => veriCekDur,
      listeler: OKUMA_LISTESI.filter((e) => secili.has(e)),
      kartlar: secili.has('board'), dosyalar: secili.has('dosyalar'), rest: secili.has('rest'), mevcut: db,
    });
    // Yalnızca çekilen koleksiyonlar değişir; seçilmeyenler (ve okunamayanlar) olduğu gibi kalır.
    const yeni = { ...db, ...cekilen };
    // Akış Tahtası: gerçek sistemden durumu okunan iş emirlerinde gerçek kartlar geçerli (test kartları silinir);
    // okunamayan iş emirlerinde test kayıtları korunur.
    const alinan = new Set(cekilen.__board_alinan || []);
    if (cekilen.__board_alinan) {
      for (const k of ['board_card', 'board_event', 'board_quality_approval', 'board_message', 'board_plan_date']) {
        const yerel = (db[k] || []).filter((x) => !alinan.has(x.work_order_id));
        yeni[k] = [...(cekilen[k] || []), ...yerel];
      }
    }
    // Kalite ekranına "Kaliteye gönder" ile test ortamında eklenen görevler korunur
    if (cekilen.inspection) {
      const yerelMuayene = (db.inspection || []).filter((i) => i.kaynak === 'akis_tahtasi_kaliteye_gonder' && !alinan.has(i.work_order_id));
      if (yerelMuayene.length) yeni.inspection = [...yerelMuayene, ...cekilen.inspection];
    }
    // eski veriyi yedekle, sonra bellekteki veriyi yerinde değiştir (yeniden başlatma gerekmez)
    clearTimeout(saveTimer);
    const yedek = DB_FILE.replace(/\.json$/, `.yedek-${Date.now()}.json`);
    if (fs.existsSync(DB_FILE)) fs.copyFileSync(DB_FILE, yedek);
    log('Eski test verisi yedeklendi: ' + path.basename(yedek));
    for (const k of Object.keys(db)) delete db[k];
    Object.assign(db, yeni);
    ensureSeed();
    clearTimeout(saveTimer);
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
    const wo = (db.workorder || []).length;
    log(`Tamam. ${wo} iş emri yüklendi. Sayfayı yenileyin.`);
    veriCek.ozet = ozet;
    io.emit('test:veri_cekildi', { tarih: now() });
  } catch (e) {
    veriCek.hata = e.message || String(e);
    log('HATA: ' + veriCek.hata + ' (mevcut test verisi değiştirilmedi)');
  } finally {
    veriCek.calisiyor = false;
    veriCek.bitti = now();
  }
});

const server = http.createServer(api);
const io = new Server(server, { cors: { origin: '*' }, maxHttpBufferSize: 1e8 });

// Akış Tahtası (board:*) + kalite görevi durumları (inspection:claim/approve/...) — ayrıntı: akis-tahtasi.js
const akisTahtasi = require('./akis-tahtasi')({ db, col, save, now, newId, io });

// Uzak erişim kapısı (dar mod, şifresiz; 127.0.0.1:8090 -> tünel): ayrıntı uzak-kapi.js, UZAK-ERISIM.bat
const uzak = require('./uzak-kapi')({ API_PORT, WEB_PORT, col, save, now, makeToken, asTestUser, ADMIN_ROLE });
uzak.yayinlariSuz(io); // io.emit: uzak odaya yalnızca test iş emrine ait yayınlar

io.on('connection', (socket) => {
  // kapıdan (tünelden) gelen bağlantı: yalnızca Akış Tahtası (test iş emri) + kalite ekranı
  const darMod = uzak.darMi(socket);
  if (darMod) socket.join(uzak.ODA);
  console.log('[SOCKET] bağlandı', socket.id, darMod ? '(uzak, dar mod)' : '');
  let currentUser = null;
  socket.on('disconnect', () => akisTahtasi.onDisconnect(socket));
  socket.onAny((event, payload, ack) => {
    console.log('[SOCKET]', event, darMod ? '(uzak)' : '');
    let out;
    const engel = darMod ? uzak.engel(event, payload) : null;
    if (engel) {
      out = engel;
    } else if (darMod && event.startsWith('auth:')) {
      // uzak bağlantı her zaman "Uzak Kullanıcı" olarak çalışır
      currentUser = uzak.kullanici();
      out = event === 'auth:me' ? { success: true, user: currentUser }
        : /^auth:(login|register|refresh)$/.test(event) ? { success: true, user: currentUser, access_token: makeToken(currentUser), refresh_token: makeToken(currentUser, 'refresh') }
        : { success: true };
    } else if (event === 'auth:login') {
      currentUser = makeUser(payload?.email || payload?.username || 'admin@test.local');
      out = { success: true, user: currentUser, access_token: makeToken(currentUser), refresh_token: makeToken(currentUser, 'refresh') };
    } else if (event === 'auth:register') {
      currentUser = makeUser(payload?.email);
      out = { success: true, user: currentUser, access_token: makeToken(currentUser), refresh_token: makeToken(currentUser, 'refresh') };
    } else if (event === 'auth:me') {
      currentUser = asTestUser(userFromToken(payload?.token || payload?.access_token) || currentUser || col('user')[0]);
      out = { success: true, user: currentUser };
    } else if (event === 'auth:refresh') {
      currentUser = asTestUser(userFromToken(payload?.refresh_token) || currentUser || col('user')[0]);
      out = { success: true, access_token: makeToken(currentUser), refresh_token: makeToken(currentUser, 'refresh') };
    } else if (event.startsWith('auth:')) {
      out = { success: true };
    } else if (event.endsWith('_response') || !event.includes(':')) {
      return;
    } else if ((out = (() => {
      // özel işleyiciler genel handle()'dan ÖNCE: board:* ve inspection durum olayları
      const u = asTestUser(userFromToken(payload?.token) || currentUser || col('user')[0]);
      // Dosya Yönetimi: "Veri Çek" ile alınan klasör ağacı
      if (event === 'file:list_folders' || event === 'file:list') {
        const agac = db.__dosya_agaci || {};
        const yol = String(payload?.path ?? payload?.folder ?? '').replace(/^\/+|\/+$/g, '').replace(/^root$/, '');
        const k = agac[yol] || { folders: [], files: [], current_path: yol };
        return { success: true, folders: k.folders || [], files: k.files || [], current_path: k.current_path ?? yol };
      }
      try { return akisTahtasi.handle(event, payload, socket, u); } catch (e) { console.error('[BOARD]', event, e); return { success: false, error: String(e) }; }
    })()) !== undefined) {
      // out hazır
    } else {
      try { out = fitFields(event, handle(event, payload, socket)); } catch (e) { out = { success: false, error: String(e) }; }
      // Üretim Holleri: fitFields bu alanlara iş emri listesini koyuyordu -> detay panelinde "machines" yok -> çökme
      if (event === 'workorder:get_by_hall' && out && out.success !== false) {
        out.hall_machines = akisTahtasi.hallMachines();
        out.hall_sets = {};
      }
    }
    if (darMod) out = uzak.suz(event, out); // uzak: e-posta vb. çıkar, iş emri listesini daralt
    socket.emit(event + '_response', out);
    if (typeof ack === 'function') ack(out);
  });
});

server.listen(API_PORT, () => console.log(`Test API: http://localhost:${API_PORT}`));

// ---------------- arayüz ----------------
const web = express();
web.use(express.static(WEB_DIR));
web.get('*', (req, res) => {
  if (path.extname(req.path)) return res.status(404).end(); // eksik dosya (ör. video) -> 404
  res.sendFile(path.join(WEB_DIR, 'index.html'));
});
web.listen(WEB_PORT, () => {
  console.log(`PlanFlow TEST arayüzü: http://localhost:${WEB_PORT}`);
  console.log('Giriş: herhangi bir e-posta ve şifre. Gerçek sunucuya hiçbir şey gitmez.');
});