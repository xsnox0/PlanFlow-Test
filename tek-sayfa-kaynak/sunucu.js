/*
 * PlanFlow TEK SAYFA: test sunucusunun (test-sunucu/test-sunucu.js) TARAYICI İÇİ kopyası.
 * ------------------------------------------------------------
 * Node / sunucu gerekmez: tek-sayfa/index.html çift tıklanınca açılır.
 * - socket.io bağlantısı (ws://pf.yerel) sahte WebSocket ile burada karşılanır (Engine.IO v4 / socket.io v5 protokolü)
 * - REST istekleri (http://pf.yerel/api/...) sahte XMLHttpRequest / fetch ile burada karşılanır
 * - Veri: pf-veri.js (test-veri.json'un kopyası). Değişiklikler yalnız bellekte: sayfa yenilenince ilk hale döner.
 * - Gerçek sunucuya HİÇBİR bağlantı yapılmaz. "Veri Çek" bu sürümde kapalıdır.
 *
 * Bu dosya tek-sayfa-kaynak/yap.js tarafından tek-sayfa/pf-sunucu.js içine konur;
 * akis-tahtasi.js (test-sunucu'dan) aynen eklenir (__AKIS_TAHTASI__ yerine).
 */
(function () {
  'use strict';
  window.__pfTekSayfa = true;
  const SAHTE_HOST = 'pf.yerel';
  const bizimMi = (url) => { try { return new URL(String(url), location.href).hostname === SAHTE_HOST; } catch { return false; } };

  // ---------------- adres çubuğu: file:// altında yol (#/siparisler) ----------------
  // Arayüz kendi yönlendiricisinde window.location.pathname/search kullanıyor; yap.js bunları __pfYol()/__pfAra() yapar.
  const hashParca = () => { const h = location.hash.replace(/^#/, ''); const i = h.indexOf('?'); return i < 0 ? [h, ''] : [h.slice(0, i), h.slice(i)]; };
  window.__pfYol = () => hashParca()[0] || '/';
  window.__pfAra = () => hashParca()[1];
  const tabanAdres = () => location.href.split('#')[0];
  const yolCevir = (u) => (typeof u === 'string' && u.startsWith('/') && !u.startsWith('//') ? tabanAdres() + '#' + u : u);
  for (const ad of ['pushState', 'replaceState']) {
    const asil = History.prototype[ad];
    History.prototype[ad] = function (st, t, u) { return asil.call(this, st, t, u == null ? u : yolCevir(u)); };
  }
  window.__pfGit = (u) => location.assign(yolCevir(u));
  const asilAc = window.open;
  window.open = function (u, ...r) { return asilAc.call(window, yolCevir(u), ...r); };

  // ---------------- veri deposu ----------------
  const db = window.__PF_VERI || {};
  delete window.__PF_VERI;
  const FIELDS = window.__PF_ALANLAR || {};
  const save = () => {}; // yalnız bellek
  const now = () => new Date().toISOString();
  const newId = () => Date.now().toString(16) + Math.random().toString(16).slice(2, 12).padEnd(10, '0');
  const col = (name) => (db[name] ||= []);
  window.__pfDb = db; // hata ayıklama için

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
  }
  ensureSeed();

  // JWT biçiminde (imzasız) test token'ı
  const b64u = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  function makeToken(user, type = 'access') {
    const iat = Math.floor(Date.now() / 1000);
    const exp = iat + (type === 'access' ? 30 * 24 * 3600 : 90 * 24 * 3600);
    return [b64u({ alg: 'HS256', typ: 'JWT' }), b64u({ sub: user._id, user_id: user._id, id: user._id, email: user.email, type, iat, exp }), 'test-imza'].join('.');
  }
  function userFromToken(tok) {
    try {
      let s = String(tok).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      const p = JSON.parse(decodeURIComponent(escape(atob(s))));
      return col('user').find((u) => u._id === p.sub || u.id === p.sub) || null;
    } catch { return null; }
  }
  const asTestUser = (u) => (u ? { ...u, id: u.id || u._id, is_admin: true, is_active: true, role: ADMIN_ROLE } : u);
  function makeUser(email) {
    const users = col('user');
    let u = users.find((x) => x.email && email && x.email.toLowerCase() === String(email).toLowerCase());
    if (u) return asTestUser(u);
    const name = String(email || 'test').split('@')[0];
    u = { _id: newId(), name, full_name: name, email, username: name, is_admin: true, is_active: true, role: ADMIN_ROLE, created_at: now() };
    u.id = u._id; users.push(u); save();
    return u;
  }

  // ---------------- isim yardımcıları (test-sunucu.js ile aynı) ----------------
  const plural = (w) => /(s|x|z|ch|sh)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's';
  const camel = (s) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
  function listKeys(res) {
    const last = res.split('_').pop();
    return [...new Set([plural(res), plural(last), camel(plural(res)), res, 'data', 'items', 'list', 'results', 'records', 'rows'])];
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
    const arr = Object.values(out).find(Array.isArray) || list;
    const one = out[res] !== undefined && !Array.isArray(out[res]) ? out[res] : (out.data && !Array.isArray(out.data) ? out.data : null);
    for (const [k, typ] of Object.entries(spec)) {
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

  // ---------------- iş emri ilerlemesi (test-sunucu.js ile aynı) ----------------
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
      if (yol.has(w._id)) return kendi.get(w._id) || 0;
      yol.add(w._id);
      const alt = cocuk.get(w._id) || [];
      const g = (kendi.get(w._id) + alt.reduce((t, c) => t + hesap(c, yol), 0)) / (1 + alt.length);
      yol.delete(w._id);
      genel.set(w._id, g);
      return g;
    };
    return arr.map((w) => ({ ...w, pf_uretilen: uretilen.get(w._id), pf_ilerleme: kendi.get(w._id), pf_genel: hesap(w, new Set()) }));
  }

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

  // ---------------- genel olay işleyici (test-sunucu.js ile aynı) ----------------
  function handle(event, payload, socket) {
    const [res, action] = splitEvent(event);
    const items = col(res);
    const id = pickId(res, payload);
    const find = () => items.find((x) => x._id === id || x.id === id);

    if (/^(get_all|list|get_list|search|get_by_|get_pending|get_all_with_stats|list_)/.test(action) || action.endsWith('_list')) {
      let arr = items.filter((x) => !(x && x.is_deleted === true));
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
      if (res === 'workorder') { isEmriSunucuIsleri(item, items); save(); socket.broadcast.emit('workorder:created', item); return onePayload(res, item); }
      items.push(item); save();
      socket.broadcast.emit(`${res}:created`, item);
      return onePayload(res, item);
    }
    if (/^(update|edit|patch|set)/.test(action) || action.endsWith('_edit') || action.endsWith('_update')) {
      const item = find();
      if (item) { Object.assign(item, pickBody(res, payload), { _id: item._id, id: item.id, updated_at: now() }); save(); }
      if (item) socket.broadcast.emit(`${res}:updated`, item);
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

  // ---------------- REST (http://pf.yerel/...) ----------------
  const REST_SHAPES = {
    '/api/planlama/veri': () => ({ isler: [], makinalar: [], islemler: [], operatorler: [], tatiller: [] }),
  };
  function rest(method, url) {
    const yol = new URL(String(url), location.href).pathname;
    method = String(method || 'GET').toUpperCase();
    if (yol === '/test/veri-cek/durum') {
      const a = db.__aktarim || null;
      return [200, { success: true, calisiyor: false, log: ['Tek sayfa (sunucusuz) sürüm: Veri Çek kapalı.'], hata: null, bitti: null, ozet: null,
        kaynak: '(kapalı)', son_aktarim: a ? { tarih: a.tarih, kaynak: a.kaynak } : null }];
    }
    if (yol === '/test/veri-cek/secenekler') return [200, { success: true, secenekler: [] }];
    if (yol.startsWith('/test/veri-cek')) return [400, { success: false, error: 'Tek sayfa (sunucusuz) sürümde Veri Çek yok. Veri Çek için BASLAT.bat ile açın.' }];
    if (yol.startsWith('/api/files/download/')) return [404, { success: false, error: 'Dosya tek sayfa sürümünde yok' }];
    if (yol === '/' ) return [200, { ok: true, server: 'PlanFlow TEK SAYFA' }];
    if (yol === '/health') return [200, { ok: true }];
    if (yol.startsWith('/api/')) {
      const snap = method === 'GET' && db.__rest && db.__rest[yol];
      if (snap) return [200, snap];
      const shape = REST_SHAPES[yol];
      if (shape) return [200, shape()];
      return [200, { success: true, data: [], items: [], sessions: [], analyses: [], materials: [], stats: {}, message: 'Test sunucusu' }];
    }
    return [404, { success: false, error: 'Yok' }];
  }

  const AsilXHR = window.XMLHttpRequest;
  class PfXHR extends AsilXHR {
    open(method, url, ...r) {
      this.__pf = bizimMi(url) ? { method, url: new URL(String(url), location.href).href, basliklar: {} } : null;
      if (!this.__pf) return super.open(method, url, ...r);
      this.__durum(1);
    }
    setRequestHeader(k, v) { if (this.__pf) this.__pf.basliklar[k] = v; else super.setRequestHeader(k, v); }
    __durum(rs, ekstra) {
      Object.defineProperty(this, 'readyState', { value: rs, configurable: true });
      if (ekstra) for (const [k, v] of Object.entries(ekstra)) Object.defineProperty(this, k, { value: v, configurable: true });
      this.dispatchEvent(new Event('readystatechange'));
    }
    send(body) {
      if (!this.__pf) return super.send(body);
      const pf = this.__pf;
      setTimeout(() => {
        if (pf.iptal) return;
        let durum, veri;
        try { [durum, veri] = rest(pf.method, pf.url); } catch (e) { [durum, veri] = [500, { success: false, error: String(e) }]; }
        const metin = JSON.stringify(veri);
        const tip = this.responseType;
        const cevap = tip === 'json' ? veri : tip === 'blob' ? new Blob([metin], { type: 'application/json' }) : tip === 'arraybuffer' ? new TextEncoder().encode(metin).buffer : metin;
        const ek = { status: durum, statusText: durum === 200 ? 'OK' : 'Hata', response: cevap, responseURL: pf.url };
        if (!tip || tip === 'text') ek.responseText = metin;
        this.__durum(2, ek);
        this.__durum(3);
        this.__durum(4);
        this.dispatchEvent(new ProgressEvent('load'));
        this.dispatchEvent(new ProgressEvent('loadend'));
      }, 0);
    }
    abort() { if (this.__pf) { this.__pf.iptal = true; this.dispatchEvent(new ProgressEvent('abort')); this.dispatchEvent(new ProgressEvent('loadend')); } else super.abort(); }
    getAllResponseHeaders() { return this.__pf ? 'content-type: application/json; charset=utf-8\r\n' : super.getAllResponseHeaders(); }
    getResponseHeader(k) { return this.__pf ? (/^content-type$/i.test(k) ? 'application/json; charset=utf-8' : null) : super.getResponseHeader(k); }
  }
  window.XMLHttpRequest = PfXHR;

  const asilFetch = window.fetch.bind(window);
  window.fetch = function (girdi, ayar) {
    const url = typeof girdi === 'string' || girdi instanceof URL ? String(girdi) : girdi && girdi.url;
    if (!bizimMi(url)) return asilFetch(girdi, ayar);
    const method = (ayar && ayar.method) || (girdi && girdi.method) || 'GET';
    let durum, veri;
    try { [durum, veri] = rest(method, url); } catch (e) { [durum, veri] = [500, { success: false, error: String(e) }]; }
    return Promise.resolve(new Response(JSON.stringify(veri), { status: durum, headers: { 'content-type': 'application/json; charset=utf-8' } }));
  };
  // Fetch'i yamalar (orta-tus-yeni-sekme) kendi sarmalıyor olabilir; asıl fetch'e değil bizimkine sarsınlar diye önce kuruldu.

  // ---------------- socket.io sunucusu (ws://pf.yerel) ----------------
  const istemciler = new Set();
  function istemciyeGonder(ist, ev, veri) { ist.paketGonder('42' + JSON.stringify([ev, veri])); }
  const io = {
    emit(ev, veri) { for (const i of istemciler) istemciyeGonder(i, ev, veri); },
    to(oda) {
      const odalar = [oda];
      const h = {
        to(o) { odalar.push(o); return h; },
        emit(ev, veri) { for (const i of istemciler) if (odalar.some((o) => i.socket.rooms.has(o))) istemciyeGonder(i, ev, veri); },
      };
      return h;
    },
  };
  io.in = io.to;
  // __AKIS_TAHTASI__ yerine yap.js akis-tahtasi.js'i koyar; burada module.exports'u döner
  const akisTahtasiKur = (function () { const module = { exports: {} }; const exports = module.exports; /*__AKIS_TAHTASI__*/ return module.exports; })();
  const akisTahtasi = akisTahtasiKur({ db, col, save, now, newId, io });

  function olay(baglanti, event, payload) {
    const socket = baglanti.socket;
    let out;
    if (event === 'auth:login') {
      baglanti.kullanici = makeUser(payload?.email || payload?.username || 'admin@test.local');
      out = { success: true, user: baglanti.kullanici, access_token: makeToken(baglanti.kullanici), refresh_token: makeToken(baglanti.kullanici, 'refresh') };
    } else if (event === 'auth:register') {
      baglanti.kullanici = makeUser(payload?.email);
      out = { success: true, user: baglanti.kullanici, access_token: makeToken(baglanti.kullanici), refresh_token: makeToken(baglanti.kullanici, 'refresh') };
    } else if (event === 'auth:me') {
      baglanti.kullanici = asTestUser(userFromToken(payload?.token || payload?.access_token) || baglanti.kullanici || col('user')[0]);
      out = { success: true, user: baglanti.kullanici };
    } else if (event === 'auth:refresh') {
      baglanti.kullanici = asTestUser(userFromToken(payload?.refresh_token) || baglanti.kullanici || col('user')[0]);
      out = { success: true, access_token: makeToken(baglanti.kullanici), refresh_token: makeToken(baglanti.kullanici, 'refresh') };
    } else if (event.startsWith('auth:')) {
      out = { success: true };
    } else if (event.endsWith('_response') || !event.includes(':')) {
      return undefined;
    } else if ((out = (() => {
      const u = asTestUser(userFromToken(payload?.token) || baglanti.kullanici || col('user')[0]);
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
      try { out = fitFields(event, handle(event, payload, socket)); } catch (e) { console.error('[OLAY]', event, e); out = { success: false, error: String(e) }; }
      if (event === 'workorder:get_by_hall' && out && out.success !== false) {
        out.hall_machines = akisTahtasi.hallMachines();
        out.hall_sets = {};
      }
    }
    return out;
  }

  let sayac = 0;
  const AsilWS = window.WebSocket;
  class PfWebSocket {
    constructor(url, protokoller) {
      if (!bizimMi(String(url).replace(/^ws/, 'http'))) return new AsilWS(url, protokoller);
      this.url = String(url); this.protocol = ''; this.extensions = ''; this.binaryType = 'blob'; this.bufferedAmount = 0;
      this.readyState = 0; this.__dinleyici = {};
      const sid = 'pf' + (++sayac) + Date.now().toString(36);
      const ist = { sid, kullanici: null, paketGonder: (p) => this.__al(p) };
      ist.socket = {
        id: sid, rooms: new Set([sid]), data: {},
        join(o) { this.rooms.add(o); }, leave(o) { this.rooms.delete(o); },
        emit: (ev, veri) => istemciyeGonder(ist, ev, veri),
        to: (o) => io.to(o), in: (o) => io.to(o),
        broadcast: { emit() {}, to() { return { emit() {} }; }, except() { return { emit() {} }; } },
      };
      this.__ist = ist;
      setTimeout(() => {
        if (this.readyState !== 0) return;
        this.readyState = 1;
        this.__tetikle('open', new Event('open'));
        this.__al('0' + JSON.stringify({ sid, upgrades: [], pingInterval: 25000, pingTimeout: 60000, maxPayload: 1e8 }));
        this.__ping = setInterval(() => this.__al('2'), 25000);
      }, 0);
    }
    __tetikle(tur, e) {
      try { this['on' + tur] && this['on' + tur](e); } catch (h) { console.error(h); }
      for (const f of this.__dinleyici[tur] || []) { try { f.call(this, e); } catch (h) { console.error(h); } }
    }
    __al(veri) {
      if (this.readyState !== 1) return;
      setTimeout(() => { if (this.readyState === 1) this.__tetikle('message', new MessageEvent('message', { data: veri })); }, 0);
    }
    addEventListener(t, f) { (this.__dinleyici[t] ||= []).push(f); }
    removeEventListener(t, f) { this.__dinleyici[t] = (this.__dinleyici[t] || []).filter((x) => x !== f); }
    send(veri) {
      if (this.readyState !== 1) return;
      setTimeout(() => this.__isle(String(veri)), 0);
    }
    __isle(p) {
      const ist = this.__ist;
      if (p === '3' || p === '2') { if (p === '2') this.__al('3'); return; } // pong / ping
      if (p === '1') { this.close(); return; }
      if (!p.startsWith('4')) return; // yalnız "message" paketleri
      const s = p.slice(1);
      const tip = s[0];
      let govde = s.slice(1);
      if (govde.startsWith('/')) { const v = govde.indexOf(','); govde = v < 0 ? '' : govde.slice(v + 1); } // ad alanı (yalnız "/")
      if (tip === '0') { // CONNECT
        istemciler.add(ist);
        this.__al('40' + JSON.stringify({ sid: ist.sid }));
        return;
      }
      if (tip === '1') { this.__kapat(); return; } // DISCONNECT
      if (tip !== '2') return; // EVENT dışındakiler (ACK, binary) yok sayılır
      const m = /^(\d*)([\s\S]*)$/.exec(govde);
      const ackId = m[1];
      let dizi;
      try { dizi = JSON.parse(m[2]); } catch { return; }
      const [event, payload] = dizi;
      let out;
      try { out = olay(ist, event, payload); } catch (e) { console.error('[PF]', event, e); out = { success: false, error: String(e) }; }
      if (out === undefined) return;
      istemciyeGonder(ist, event + '_response', out);
      if (ackId !== '') this.__al('43' + ackId + JSON.stringify([out]));
    }
    __kapat() {
      if (istemciler.delete(this.__ist)) { try { akisTahtasi.onDisconnect(this.__ist.socket); } catch (e) { console.error(e); } }
      clearInterval(this.__ping);
    }
    close(kod = 1000, neden = '') {
      if (this.readyState >= 2) return;
      this.readyState = 3;
      this.__kapat();
      setTimeout(() => this.__tetikle('close', new CloseEvent('close', { code: kod, reason: neden, wasClean: true })), 0);
    }
  }
  PfWebSocket.CONNECTING = 0; PfWebSocket.OPEN = 1; PfWebSocket.CLOSING = 2; PfWebSocket.CLOSED = 3;
  window.WebSocket = PfWebSocket;

  console.log('[PlanFlow tek sayfa] sunucusuz mod hazır.', Object.keys(db).length, 'koleksiyon,', (db.workorder || []).length, 'iş emri');
})();
