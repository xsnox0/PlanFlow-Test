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
  const akisTahtasiKur = (function () { const module = { exports: {} }; const exports = module.exports; 
/*
 * PlanFlow TEST SUNUCUSU: Akış Tahtası (board:*) ve kalite görevi (inspection:*) işleyicileri
 * ---------------------------------------------------------------------------
 * Gerçek arka uç board:get cevabındaki `state` nesnesini iş emrinin adımlarından,
 * kartlardan ve metriklerden hesaplıyor. Test sunucusunda bu hesap yoktu; bu dosya ekliyor.
 *
 * Kalıcı veriler (test-veri.json içinde, yeni koleksiyonlar):
 *   board_card            : tahtadaki kartlar (work_order_id ile iş emrine bağlı)
 *   board_event           : kart hareket geçmişi (Hareketler, ticker)
 *   board_quality_approval: kalite onay kayıtları
 *   board_message         : tahta mesajları
 *   board_plan_date       : adım plan tarihleri (iş emrinin steps verisine DOKUNMADAN ayrı tutulur)
 *
 * İş emirlerinin `steps` dizisi hiçbir zaman değiştirilmez; state'teki adımlar kopyadır.
 * "Kaliteye gönder": board:quality_check { source_card_id, kaliteye_gonder: true }
 *   -> kaynak karttan 1 adet ayrılır, aynı sütunun KALİTE bölümüne kalite kartı düşer,
 *      inspection koleksiyonuna kalitecinin göreceği bir muayene görevi eklenir.
 *   Kalite ekranındaki claim / start_review / approve / reject_* sadece kartın durumunu
 *   ve rengini değiştirir; adetlere dokunmaz.
 */

module.exports = function akisTahtasi({ db, col, save, now, newId, io }) {
  // ---------------- yardımcılar ----------------
  const str = (v) => (v == null ? '' : String(v));
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const room = (woId) => `board:${woId}`;
  const userName = (u) => (u && (u.full_name || u.name || u.username || u.email)) || 'Test Kullanıcı';
  // Türkçe büyük/küçük harf ve İ/ı farkını yok sayan karşılaştırma ("TESVİYE", "Tesviye", "TESVIYE")
  const trNorm = (v) => str(v).toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '');

  const findWo = (id) => col('workorder').find((w) => w._id === id || w.id === id) || null;
  const findCard = (id) => col('board_card').find((c) => c._id === id) || null;
  const woCards = (woId) => col('board_card').filter((c) => c.work_order_id === woId);
  const findMachine = (id) => (id ? col('machine').find((m) => m._id === id || m.id === id) : null);
  const findUser = (id) => (id ? col('user').find((u) => u._id === id || u.id === id) : null);
  const opById = (id) => (id ? col('operation').find((o) => o._id === id) : null);

  function stepName(s) {
    if (!s) return '';
    const ad = s.operation_name || s.name || opById(s.operation_type_id)?.name || '';
    if (ad) return ad;
    // adı olmayan kalite adımı: paketteki stepDisplayName ile aynı ad (2026-12-01)
    const t = str(s.type).toLowerCase(), q = str(s.qc_type).toLowerCase();
    if (t === 'quality' || t === 'kalite' || q) {
      if (q === 'final' || q === 'son_kontrol' || t === 'final') return 'Son Kontrol';
      if (q === 'input' || q === 'giris' || q === 'giriş') return 'Giriş Kalite';
      if (q === 'process' || q === 'in_process' || q === 'ara') return 'Ara Kalite';
      return `Kalite ${num(s.sequence)}`;
    }
    return '';
  }
  // iş emri adımlarının KOPYASI: operation_name ve plan tarihi eklenir, asıl veri değişmez
  function stepsOf(wo) {
    const plan = col('board_plan_date').filter((p) => p.work_order_id === wo._id);
    return (wo.steps || [])
      .slice()
      .sort((a, b) => num(a.sequence) - num(b.sequence))
      .map((s) => {
        const c = { ...s };
        const n = stepName(s);
        if (n) c.operation_name = n;
        // arayüz (tezgahGerekli) Tesviye adımında tezgah alanını bu bayrağa göre gizliyor
        if (n && trNorm(n).includes('tesviye')) c.is_tesviye = true;
        const pd = plan.find((p) => num(p.step_sequence) === num(s.sequence));
        if (pd) c.plan_date = pd.plan_date;
        return c;
      });
  }
  const stepOf = (wo, seq) => stepsOf(wo).find((s) => num(s.sequence) === num(seq)) || null;
  const stepLabel = (wo, seq) => stepName(stepOf(wo, seq)) || `Adım ${seq}`;

  // ---------------- "Kaliteye gönder" hedefi: kalite OPERASYONU (2026-12-01) ----------------
  // Ekip kararı: kaliteye gönderilen parça, iş emrindeki kalite operasyonuna (ör. "Ara Kalite") gider; kaynak
  // operasyonun KALİTE bölümünde yalnızca referans (yer tutucu) görünür. Onaylanınca "Teslim al" ile geri döner.
  // Ara kalite adımı: paketteki KALITE_STEP_TYPES ile aynı tipler; Giriş (input) / Son (final) kontrol değil.
  // Arayüz Tesviye'den önceki kalite adımlarını gizlediği için onlar hedef olamaz.
  const KALITE_TIPLERI = new Set(['kalite', 'inspection', 'process', 'in_process', 'final', 'quality']);
  function araKaliteMi(s) {
    if (!s) return false;
    const qc = str(s.qc_type).toLowerCase();
    if (qc === 'final' || qc === 'input' || str(s.type).toLowerCase() === 'final') return false;
    return KALITE_TIPLERI.has(str(s.type || s.qc_type).toLowerCase()) || /kalite|ara kontrol/.test(trNorm(stepName(s)));
  }
  function kaliteHedefleri(wo) {
    const st = stepsOf(wo);
    const tes = st.findIndex((s) => s.is_tesviye);
    return st.filter((s, i) => araKaliteMi(s) && (tes < 0 || i > tes));
  }
  // istenen adım geçerliyse o; yoksa kaynaktan sonraki ilk görünür ara kalite; yoksa ilk; hiç yoksa null (eski davranış)
  function kaliteHedefi(wo, kaynakSeq, istenen) {
    const h = kaliteHedefleri(wo);
    if (istenen != null) { const s = h.find((x) => num(x.sequence) === num(istenen)); if (s) return s; }
    return h.find((x) => num(x.sequence) > num(kaynakSeq)) || h[0] || null;
  }
  const kaynakAdimi = (card) => num(card.source_step_sequence ?? card.step_sequence, num(card.step_sequence));

  // ---------------- kalite kartı durumu ----------------
  const KALITE_DURUM = {
    bekliyor: { tone: 'yellow', label: 'İnceleme Bekliyor' },
    inceleniyor: { tone: 'blue', label: 'İnceleniyor' },
    onaylandi: { tone: 'green', label: 'Onaylandı' },
    reddedildi: { tone: 'red', label: 'Reddedildi' },
  };
  function kaliteDurumOf(ins) {
    if (!ins) return 'bekliyor';
    const s = str(ins.status).toLowerCase();
    if (s === 'approved' || s === 'partial_approved') return 'onaylandi';
    if (['scrap', 'rework', 'rejected', 'reject'].includes(s)) return 'reddedildi';
    if (s === 'in_review' || ins.claimed_by) return 'inceleniyor';
    return 'bekliyor';
  }
  function applyKaliteDurum(card, durum, wo) {
    const d = KALITE_DURUM[durum] || KALITE_DURUM.bekliyor;
    card.kalite_durum = durum;
    card.qc_inspection = {
      tone: d.tone,
      label: d.label,
      step_name: wo && card.kalite_karti && num(card.step_sequence) !== kaynakAdimi(card) ? stepLabel(wo, card.step_sequence) : 'Kalite',
      // parçanın geldiği (üretildiği) operasyon
      prev_step_name: wo ? stepLabel(wo, card.kalite_karti ? kaynakAdimi(card) : card.step_sequence) : undefined,
      inspection_id: card.inspection_id || null,
    };
  }
  // state okunurken kalite kartlarını bağlı muayene kaydıyla eşitle (her yoldan gelen değişikliği yakalar)
  function syncKaliteCards(wo, cards) {
    for (const c of cards) {
      if (!c.kalite_karti) continue;
      const ins = c.inspection_id ? col('inspection').find((i) => i._id === c.inspection_id) : null;
      const d = kaliteDurumOf(ins);
      // yazı (label) değişmişse de yenile (ör. "Bekliyor" -> "İnceleme Bekliyor")
      const yazi = (KALITE_DURUM[d] || KALITE_DURUM.bekliyor).label;
      if (c.kalite_durum !== d || !c.qc_inspection || c.qc_inspection.label !== yazi) applyKaliteDurum(c, d, wo);
    }
  }

  // ---------------- olaylar ----------------
  function mkEvent(wo, user, type, card, payload = {}, extra = {}) {
    const ev = {
      _id: newId(),
      work_order_id: wo._id,
      card_id: card ? card._id : null,
      step_sequence: card ? card.step_sequence : extra.step_sequence ?? null,
      event_type: type,
      user_id: user?._id || null,
      user_name: userName(user),
      occurred_at: now(),
      payload,
      diverged: !!extra.diverged,
    };
    const evs = col('board_event');
    evs.push(ev); // sınır yok: hareket geçmişi silinmez (kullanıcı kararı, 2026-11-27)
    return ev;
  }
  const recentEvents = (woId) =>
    col('board_event')
      .filter((e) => e.work_order_id === woId)
      .sort((a, b) => str(b.occurred_at).localeCompare(str(a.occurred_at)))
      .slice(0, 300);
  const tickerOf = (ev) =>
    ev ? { event_type: ev.event_type, user_name: ev.user_name, occurred_at: ev.occurred_at, payload: ev.payload, diverged: ev.diverged } : null;

  // ---------------- kart ----------------
  function newCard(wo, user, f) {
    const m = findMachine(f.machine_id);
    const op = findUser(f.operator_id);
    const c = {
      _id: newId(),
      work_order_id: wo._id,
      work_order_no: wo.work_order_no,
      step_sequence: num(f.step_sequence),
      quantity: num(f.quantity),
      status: f.status || 'bekliyor',
      category: f.category || 'uretim',
      order: num(f.order, Date.now()),
      machine_id: m ? m._id : f.machine_id || null,
      machine_code: m ? m.code || m.name : f.machine_code || null,
      operator_id: op ? op._id : null,
      operator_name: op ? userName(op) : null,
      notes: f.notes || '',
      created_at: now(),
      updated_at: now(),
      created_by: user?._id || null,
      created_by_name: userName(user),
      created_source: f.created_source || 'kullanici',
      source_card_id: f.source_card_id || null,
      source_step_sequence: f.source_step_sequence ?? null,
      diverged: !!f.divergence_explanation,
      divergence_type: f.divergence_type || (f.divergence_explanation ? 'mixed' : null),
      divergence_explanation: f.divergence_explanation || null,
      is_fire: !!f.is_fire,
      is_link: false,
      parti_ids: Array.isArray(f.parti_ids) ? f.parti_ids : [],
    };
    c.id = c._id;
    if (f.kalite_karti) {
      c.kalite_karti = true;
      c.inspection_id = f.inspection_id || null;
      applyKaliteDurum(c, 'bekliyor', wo);
    }
    col('board_card').push(c);
    return c;
  }
  function touch(card) {
    card.updated_at = now();
    return card;
  }
  function removeCard(id) {
    const arr = col('board_card');
    const i = arr.findIndex((c) => c._id === id);
    if (i >= 0) arr.splice(i, 1);
  }
  function setMachine(card, id) {
    const m = findMachine(id);
    card.machine_id = m ? m._id : id || null;
    card.machine_code = m ? m.code || m.name : null;
  }
  function setOperator(card, id) {
    const u = findUser(id);
    card.operator_id = u ? u._id : null;
    card.operator_name = u ? userName(u) : null;
  }
  const isProd = (c) => !c.is_link && !c.is_fire && (c.category || 'uretim') !== 'hazirlik';

  // ---------------- metrikler / state ----------------
  // Gerçek sistemden alınmış metrikler varsa (tahmini bitiş, darboğaz, projeksiyon ...) onları temel al;
  // kart işlemleriyle değişen adetleri (işlemde, fire, üretilen) kartlardan anlık hesapla.
  function metricsOf(wo, cards) {
    const m = metricsHesap(wo, cards);
    const real = db.board_snapshot && db.board_snapshot[wo._id] && db.board_snapshot[wo._id].metrics;
    if (!real) return m;
    return {
      ...m,
      ...real,
      in_progress: m.in_progress,
      scrap: m.scrap,
      produced: Math.max(num(real.produced), m.produced),
      is_paused: m.is_paused,
    };
  }
  function metricsHesap(wo, cards) {
    const steps = stepsOf(wo);
    const target = num(wo.target_quantity) || num(wo.planned_quantity);
    const lastSeq = steps.length ? num(steps[steps.length - 1].sequence) : 0;
    const live = cards.filter((c) => c.status !== 'kapali');
    const prod = live.filter(isProd);
    const producedCards = prod.filter((c) => num(c.step_sequence) === lastSeq && c.status === 'hazir' && !c.kalite_karti);
    const produced = Math.max(num(wo.completed_quantity), producedCards.reduce((s, c) => s + num(c.quantity), 0));
    const inProgress = prod.filter((c) => !producedCards.includes(c)).reduce((s, c) => s + num(c.quantity), 0);
    const scrap = live.filter((c) => c.is_fire).reduce((s, c) => s + num(c.quantity), 0);
    const remaining = Math.max(0, target - produced);
    let makespan = 0;
    for (const s of steps) {
      const t = str(s.type).toLowerCase();
      if (t !== 'operation' && t !== 'uretim') continue;
      const perPiece = num(s.cycle_min) || num(s.planned_duration_min) / Math.max(1, num(s.step_quantity) || target || 1);
      makespan += perPiece * remaining + (remaining > 0 ? num(s.setup_min) : 0);
    }
    makespan = Math.round(makespan);
    const est = remaining > 0 && makespan > 0 ? new Date(Date.now() + makespan * 60000).toISOString() : null;
    return {
      target,
      raw_material: target,
      in_progress: inProgress,
      produced,
      scrap,
      progress_pct: target > 0 ? Math.min(100, Math.round((produced / target) * 100)) : null,
      throughput_per_hour: null,
      eta_delivery_risk: null,
      bottleneck_step_sequence: null,
      bottleneck_silent_minutes: null,
      makespan_dk: makespan,
      makespan_beklemeli_dk: makespan,
      estimated_finish: est,
      estimated_finish_beklemeli: est,
      projection_steps: [],
      projection_eksik: 0,
      is_paused: !!wo.is_paused,
    };
  }

  // ---------------- canlı katılım (presence) ----------------
  const presence = new Map(); // woId -> Map(socketId -> {user_id,user_name,joined_at})
  const presenceOf = (woId) => [...(presence.get(woId)?.values() || [])];
  function presenceJoin(woId, socket, user) {
    if (!presence.has(woId)) presence.set(woId, new Map());
    presence.get(woId).set(socket.id, { user_id: user?._id || socket.id, user_name: userName(user), joined_at: now() });
  }
  function presenceLeave(woId, socket) {
    presence.get(woId)?.delete(socket.id);
  }
  function presenceTick(woId) {
    io.to(room(woId)).emit('board:presence_tick', { work_order_id: woId, presence: presenceOf(woId), server_time: now() });
  }

  function hallData() {
    const halls = col('hall').map((h) => ({ _id: h._id, id: h._id, name: h.name, is_tesviye: !!h.is_tesviye, special_op_code: h.special_op_code || null }));
    const hall_machines = col('hall').map((h) => ({
      hall_id: h._id,
      hall_name: h.name,
      machines: (h.machine_ids || [])
        .map((id) => findMachine(id))
        .filter(Boolean)
        .map((m) => ({ machine_id: m._id, code: m.code, name: m.name })),
    }));
    return { halls, hall_machines };
  }

  function buildState(wo) {
    const cards = woCards(wo._id);
    syncKaliteCards(wo, cards);
    const events = recentEvents(wo._id);
    const { halls, hall_machines } = hallData();
    const steps = stepsOf(wo);
    const msgs = col('board_message').filter((m) => m.work_order_id === wo._id);
    // "Veri Çek" ile gerçek sistemden alınan, test sunucusunun kendisi hesaplamadığı alanlar
    const snap = (db.board_snapshot && db.board_snapshot[wo._id]) || {};
    return {
      work_order: { ...wo, steps },
      raw_material_meta: snap.raw_material_meta ?? wo.raw_material_meta ?? null,
      raw_material_state: snap.raw_material_state ?? null,
      cards,
      cards_total: cards.length,
      cards_filtered_out: 0,
      links_open: snap.links_open || [],
      divergences_open: snap.divergences_open || [],
      messages: msgs.slice().reverse(),
      unread_message_count: 0,
      note_count: snap.note_count ?? (Array.isArray(wo.notes) ? wo.notes.length : 0),
      recent_events: events,
      // gerçek sistemin metrikleri (tahmin, darboğaz ...) + kartlardan anlık hesaplanan adetler
      metrics: metricsOf(wo, cards),
      presence: presenceOf(wo._id),
      ticker: tickerOf(events[0]),
      server_time: now(),
      role_category: 'all',
      role_key: null,
      hammadde_partileri: snap.hammadde_partileri || [],
      kart_kotasi: snap.kart_kotasi ?? null,
      kalite_onaylari: col('board_quality_approval').filter((a) => a.work_order_id === wo._id),
      tezgah_durus: snap.tezgah_durus || [],
      plan_status_by_step: snap.plan_status_by_step || {},
      halls,
      hall_machines,
      beklenti_disi: snap.beklenti_disi || [],
    };
  }

  // Kart değişikliğini aynı iş emri odasındaki herkese yay (gönderen dahil; reducer upsert yaptığı için çift gelmesi zararsız)
  // Kişi etiketi (operator_*): kartın kimin hesabından en son işlem gördüğünü gösterir (kullanıcı isteği 2026-11-29).
  // handle() işlemi yapanı islemYapan'a koyar; broadcast() oluşan/değişen kartlara yazar.
  // Böylece kalite kartında "Kaliteye gönder"en kişi görünür. Sıralama (card_reorder) ve elle kişi seçimi bunu yapmaz.
  let islemYapan = null;
  function sonIslemYapan(kartlar) {
    if (!islemYapan || !islemYapan._id) return;
    for (const c of kartlar) {
      if (!c || typeof c !== 'object' || c.is_link) continue;
      c.operator_id = islemYapan._id;
      c.operator_name = userName(islemYapan);
    }
  }
  function broadcast(socket, wo, { created = [], updated = [], deleted = [], events = [], extra = {} } = {}) {
    sonIslemYapan([...created, ...updated]);
    const patch = {
      work_order_id: wo._id,
      cards: { created, updated, deleted },
      events,
      metrics: metricsOf(wo, woCards(wo._id)),
      ...extra,
    };
    io.to(room(wo._id)).emit('board:state_patch', patch);
    if (!socket.rooms.has(room(wo._id))) socket.emit('board:state_patch', patch);
  }

  const fail = (error, extra = {}) => ({ success: false, error, ...extra });
  function cardCtx(id) {
    const card = findCard(id);
    if (!card) return { err: fail('Kart bulunamadı (test sunucusu)') };
    const wo = findWo(card.work_order_id);
    if (!wo) return { err: fail('Kartın iş emri bulunamadı') };
    return { card, wo };
  }

  // ---------------- kalite görevi (inspection) ----------------
  // sebep: "Kaliteye gönder"de kullanıcının yazdığı isteğe bağlı sebep (yoksa null)
  // opts.ayar: "Evet, tezgah bekliyor" (ayar kontrolü) — kalite ekranı bunu en üstte, yanıp sönerek gösterir
  function createInspection(wo, card, user, sebep = null, opts = {}) {
    const kaynak = kaynakAdimi(card);
    const step = stepOf(wo, kaynak);
    const hedefStep = num(card.step_sequence) !== kaynak ? stepOf(wo, card.step_sequence) : null;
    const ins = {
      _id: newId(),
      inspection_no: `INS-${now().slice(0, 10).replace(/-/g, '')}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      inspection_type: 'in_process',
      inspection_type_label: 'Ara Kontrol',
      work_order_id: wo._id,
      work_order_no: wo.work_order_no,
      step_sequence: card.step_sequence,
      step_name: hedefStep ? stepName(hedefStep) || 'Kalite Kontrol' : 'Kalite Kontrol',
      prev_step_sequence: kaynak,
      prev_step_name: stepName(step) || `Adım ${kaynak}`,
      machine_id: card.machine_id || null,
      machine_name: findMachine(card.machine_id)?.name || null,
      machine_code: card.machine_code || null,
      product_code: wo.product_code || '',
      product_name: wo.product_name || '',
      requested_by: user?._id || null,
      requested_by_name: userName(user),
      requested_at: now(),
      quantity: num(card.quantity, 1) || 1,
      status: 'pending',
      claimed_by: null,
      claimed_at: null,
      inspector_id: null,
      inspected_at: null,
      issue_type: 'routine',
      issue_description: `Akış tahtasından "Kaliteye gönder" (${num(card.quantity, 1) || 1} adet)` + (sebep ? ` · Sebep: ${sebep}` : ''),
      sebep: sebep || null,
      decision_notes: null,
      scrap_quantity: 0,
      approved_quantity: 0,
      rework_quantity: 0,
      measurements: [],
      attachments: [],
      attachment_deletions: [],
      logs: [{ action: 'request', user_id: user?._id || null, timestamp: now(), notes: `${num(card.quantity, 1) || 1} adet için muayene talebi oluşturuldu (Akış Tahtası · Kaliteye gönder)` + (sebep ? ` · Sebep: ${sebep}` : '') }],
      tools_inspection: [],
      materials_inspection: [],
      card_id: card._id,
      kaynak: 'akis_tahtasi_kaliteye_gonder',
      ayar_kontrolu: !!opts.ayar,
      created_at: now(),
      updated_at: now(),
      is_deleted: false,
      deleted_at: null,
    };
    ins.id = ins._id;
    col('inspection').unshift(ins);
    io.emit('inspection:new_request', { inspection: ins });
    return ins;
  }

  // Kalite ekranındaki durum değişikliği -> muayene kaydı güncellenir, bağlı kalite kartının rengi değişir
  const INSPECTION_ACTIONS = new Set(['claim', 'release_claim', 'start_review', 'approve', 'reject_scrap', 'reject_rework', 'revert_approval']);
  // Kartı (ya da adet kadarını) kalite operasyonuna gönderir (2026-12-01).
  //   hedef: kalite operasyonu adımı (kaliteHedefi). null ise eski davranış: aynı sütunun KALİTE bölümü.
  //   Kalite kartı hedef sütunda durur; source_step_sequence = üretildiği operasyon (orada referans görünür).
  //   ayar: "Evet, tezgah bekliyor" -> muayene ve kart ayar_kontrolu.
  function kaliteyeGonder(wo, card, user, socket, { adet = 1, hedef = null, sebep = null, ayar = false } = {}) {
    const kaynak = num(card.step_sequence);
    const hedefSeq = hedef ? num(hedef.sequence) : kaynak;
    adet = Math.max(1, Math.min(num(adet, 1), num(card.quantity)));
    let kaliteKart;
    const created = [], updated = [];
    if (adet >= num(card.quantity)) {
      // kartın tamamı gider
      kaliteKart = card;
      Object.assign(card, { kalite_karti: true, kalite_gonderen_status: card.status, status: 'bekliyor', kalite_sebep: sebep,
        source_step_sequence: kaynak, step_sequence: hedefSeq, order: Date.now() });
      touch(card);
      updated.push(card);
    } else {
      kaliteKart = newCard(wo, user, {
        step_sequence: hedefSeq, quantity: adet, status: 'bekliyor', kalite_karti: true,
        machine_id: card.machine_id, operator_id: card.operator_id,
        created_source: 'kaliteye_gonder', source_card_id: card._id, source_step_sequence: kaynak,
        notes: `Kaliteye gönderildi (${adet} adet)` + (sebep ? ` · Sebep: ${sebep}` : ''),
      });
      kaliteKart.kalite_sebep = sebep;
      kaliteKart.kalite_gonderen_status = card.status;
      card.quantity -= adet;
      touch(card);
      created.push(kaliteKart);
      updated.push(card);
    }
    if (ayar) kaliteKart.ayar_kontrolu = true;
    const ins = createInspection(wo, kaliteKart, user, sebep, { ayar });
    kaliteKart.inspection_id = ins._id;
    applyKaliteDurum(kaliteKart, 'bekliyor', wo);
    const yuk = { adet, kaliteye_gonder: true, muayene_no: ins.inspection_no, sebep, ayar_kontrolu: !!ayar, kaynak_step: kaynak, hedef_step: hedefSeq };
    const ev = created.length
      ? mkEvent(wo, user, 'kart_bol', card, { ...yuk, kaynak_kalan: card.quantity, bolunen_adet: adet, kalan: card.quantity, ayrik: 1 })
      : mkEvent(wo, user, hedefSeq !== kaynak ? 'kart_tasi' : 'kart_duzenle', card, yuk);
    broadcast(socket, wo, { created, updated, events: [ev] });
    save();
    return { success: true, created_cards: [kaliteKart], source_card_id: created.length ? card._id : null,
      source_remaining: created.length ? card.quantity : null, event: ev, inspection_id: ins._id,
      hedef_step: hedefSeq, metrics: metricsOf(wo, woCards(wo._id)) };
  }

  function handleInspection(action, p, socket, user) {
    const id = p?.inspection_id || p?.id || p?._id;
    const ins = col('inspection').find((i) => i._id === id || i.id === id);
    if (!ins) return fail('Muayene kaydı bulunamadı');
    const t = now();
    const log = (a, notes) => (ins.logs ||= []).push({ action: a, user_id: user?._id || null, timestamp: t, notes: notes || '' });
    switch (action) {
      case 'claim':
        ins.claimed_by = user?._id || 'test';
        ins.claimed_by_name = userName(user);
        ins.claimed_at = t;
        log('claim', 'Görev üzerine alındı');
        break;
      case 'release_claim':
        ins.claimed_by = null;
        ins.claimed_by_name = null;
        ins.claimed_at = null;
        if (ins.status === 'in_review') ins.status = 'pending';
        log('release_claim', 'Görev bırakıldı');
        break;
      case 'start_review':
        if (!ins.claimed_by) {
          ins.claimed_by = user?._id || 'test';
          ins.claimed_by_name = userName(user);
          ins.claimed_at = t;
        }
        ins.status = 'in_review';
        log('start_review', 'İnceleme başladı');
        break;
      case 'approve':
      case 'reject_scrap':
      case 'reject_rework': {
        const alan = { approve: 'approved_quantity', reject_scrap: 'scrap_quantity', reject_rework: 'rework_quantity' }[action];
        const toplam = Math.max(1, num(ins.quantity, 1));
        const q = Math.min(toplam, Math.max(1, num(p[alan], toplam)));
        // Kısmi karar: kalan adet ayrı bir muayene talebi olarak incelemede kalır (kalite ekranındaki açıklamayla aynı)
        if (q < toplam) {
          const kalan = { ...ins, _id: newId(), quantity: toplam - q, status: 'in_review', approved_quantity: 0, scrap_quantity: 0, rework_quantity: 0,
            inspected_at: null, decision_notes: null, created_at: t, updated_at: t,
            logs: [{ action: 'split', user_id: user?._id || null, timestamp: t, notes: `${ins.inspection_no} kararından kalan ${toplam - q} adet` }] };
          kalan.id = kalan._id;
          kalan.inspection_no = `${ins.inspection_no}-K`;
          col('inspection').unshift(kalan);
          ins.quantity = q;
          ins.__kalan_id = kalan._id;
          io.emit('inspection:new_request', { inspection: kalan });
        }
        ins.status = { approve: 'approved', reject_scrap: 'scrap', reject_rework: 'rework' }[action];
        ins[alan] = q;
        ins.inspector_id = user?._id || null;
        ins.inspector_name = userName(user);
        ins.inspected_at = t;
        ins.decided_at = t;
        ins.decision_notes = p.decision_notes ?? ins.decision_notes;
        if (action === 'reject_rework' && p.rework_target_work_order_id) {
          const hedef = findWo(p.rework_target_work_order_id);
          ins.rework_target_wo_id = hedef ? hedef._id : null;
          ins.rework_target_wo_no = hedef ? hedef.work_order_no : null;
        }
        log(action, `${q} adet · ${action === 'approve' ? 'onay' : action === 'reject_scrap' ? 'hurda' : 'yeniden işleme'}${p.decision_notes ? ' · ' + p.decision_notes : ''}`);
        break;
      }
      case 'revert_approval':
        ins.status = ins.claimed_by ? 'in_review' : 'pending';
        ins.approved_quantity = 0;
        ins.inspected_at = null;
        log('revert_approval', 'Karar geri alındı');
        break;
    }
    ins.updated_at = t;
    io.emit('inspection:updated', { inspection: ins });
    if (['approve', 'reject_scrap', 'reject_rework'].includes(action)) io.emit('inspection:decision_made', { inspection: ins });

    // ---- tahtadaki kart ----
    const card = ins.card_id ? col('board_card').find((c) => c._id === ins.card_id) : null;
    const wo = card ? findWo(card.work_order_id) : null;
    if (card && wo) {
      const created = [], updated = [], deleted = [], events = [];
      // kısmi kararda kart da bölünür: karar verilen adet bu kartta kalır, kalan yeni karta (kalan muayeneye bağlı) geçer
      if (ins.__kalan_id && num(card.quantity) > num(ins.quantity)) {
        const kalanKart = { ...card, _id: newId(), quantity: num(card.quantity) - num(ins.quantity), created_at: now(), updated_at: now(),
          source_card_id: card._id, created_source: 'kalite' };
        kalanKart.id = kalanKart._id;
        if (card.kalite_karti) { kalanKart.inspection_id = ins.__kalan_id; applyKaliteDurum(kalanKart, 'inceleniyor', wo); }
        const kalanIns = col('inspection').find((i) => i._id === ins.__kalan_id);
        if (kalanIns) kalanIns.card_id = kalanKart._id;
        col('board_card').push(kalanKart);
        card.quantity = num(ins.quantity);
        created.push(kalanKart);
        events.push(mkEvent(wo, user, 'kart_bol', card, { kaynak_kalan: card.quantity, bolunen_adet: kalanKart.quantity, muayene_no: ins.inspection_no }));
      }
      delete ins.__kalan_id;
      const q = num(card.quantity);

      if (action === 'reject_scrap') {
        // HURDA: kart üretildiği operasyonun FİRE (HURDA) bölümüne geçer (kalite operasyonundaysa kaynağa döner);
        // aynı adımdaki kalite hurdaları tek kartta toplanır
        wo.scrap_quantity = num(wo.scrap_quantity) + q;
        if (card.kalite_karti && kaynakAdimi(card) !== num(card.step_sequence)) {
          const kalitedeki = num(card.step_sequence);
          card.step_sequence = kaynakAdimi(card);
          card.source_step_sequence = kalitedeki;
        }
        const mevcut = col('board_card').find((c) => c._id !== card._id && c.work_order_id === wo._id && c.is_fire && c.kalite_hurda &&
          num(c.step_sequence) === num(card.step_sequence) && c.status !== 'kapali');
        events.push(mkEvent(wo, user, 'kalite_fire', card, { adet: q, muayene_no: ins.inspection_no }));
        if (mevcut) {
          mevcut.quantity = num(mevcut.quantity) + q;
          touch(mevcut);
          removeCard(card._id);
          updated.push(mevcut); deleted.push(card._id);
        } else {
          Object.assign(card, { is_fire: true, kalite_hurda: true, kalite_karti: false, status: 'hazir', qc_inspection: undefined, kalite_durum: 'reddedildi',
            notes: `Kalite reddi (hurda) · ${ins.inspection_no}${ins.decision_notes ? ' · ' + ins.decision_notes : ''}` });
          delete card.qc_inspection;
          touch(card);
          updated.push(card);
        }
      } else if (action === 'reject_rework') {
        // YENİDEN İŞLEM: kart kaliteden çıkar, parçanın geldiği operasyon adımına "üretime hazır" olarak döner
        const hedefWo = ins.rework_target_wo_id ? findWo(ins.rework_target_wo_id) : null;
        // kalite kartı üretildiği operasyona döner (kalite operasyonuna gönderilmişse kaynak adım)
        const geriAdim = card.kalite_karti ? kaynakAdimi(card) : num(ins.prev_step_sequence) || num(card.step_sequence);
        wo.rework_quantity = num(wo.rework_quantity) + q;
        const eskiAdim = num(card.step_sequence);
        Object.assign(card, { kalite_karti: false, kalite_durum: undefined, yeniden_islem: true, status: 'bekliyor', order: Date.now(),
          source_step_sequence: eskiAdim, created_source: 'kalite',
          notes: `Yeniden işlem · ${ins.inspection_no}${ins.decision_notes ? ' · ' + ins.decision_notes : ''}` });
        delete card.kalite_durum;
        if (hedefWo && hedefWo._id !== wo._id) {
          // seçilen hedef iş emrine aktar: hedefin ilk üretim adımına
          const ilk = stepsOf(hedefWo).find((s) => ['operation', 'uretim'].includes(str(s.type).toLowerCase())) || stepsOf(hedefWo)[0];
          hedefWo.rework_in_quantity = num(hedefWo.rework_in_quantity) + q;
          card.work_order_id = hedefWo._id;
          card.work_order_no = hedefWo.work_order_no;
          card.step_sequence = ilk ? num(ilk.sequence) : geriAdim;
          card.qc_inspection = { tone: 'orange', label: 'Yeniden işlem', step_name: wo.work_order_no, prev_step_name: stepLabel(wo, eskiAdim) };
          touch(card);
          events.push(mkEvent(wo, user, 'kalite_ret', null, { adet: q, muayene_no: ins.inspection_no, hedef_is_emri: hedefWo.work_order_no }, { step_sequence: eskiAdim }));
          const evH = mkEvent(hedefWo, user, 'kart_olustur', card, { adet: q, yeniden_islem: true, kaynak_is_emri: wo.work_order_no });
          deleted.push(card._id);
          broadcast(socket, hedefWo, { created: [card], events: [evH] });
        } else {
          card.step_sequence = geriAdim;
          card.qc_inspection = { tone: 'orange', label: 'Yeniden işlem', step_name: 'Kalite', prev_step_name: stepLabel(wo, eskiAdim) };
          touch(card);
          updated.push(card);
          events.push(mkEvent(wo, user, 'kalite_ret', card, { adet: q, muayene_no: ins.inspection_no, yeniden_islem: true }));
        }
      } else if (card.kalite_karti) {
        // onay / üzerine alma / geri alma: kart yerinde kalır, yalnızca durum + renk değişir
        const d = kaliteDurumOf(ins);
        if (card.kalite_durum !== d || created.length) {
          applyKaliteDurum(card, d, wo);
          touch(card);
          updated.push(card);
          const type = d === 'onaylandi' ? 'kalite_onay' : d === 'reddedildi' ? 'kalite_ret' : 'kart_duzenle';
          events.push(mkEvent(wo, user, type, card, { adet: card.quantity, kalite_durum: d, muayene_no: ins.inspection_no }));
        }
      } else if (created.length) {
        touch(card);
        updated.push(card);
      }
      if (created.length || updated.length || deleted.length || events.length) broadcast(socket, wo, { created, updated, deleted, events });
    }
    delete ins.__kalan_id;
    save();
    const out = { success: true, inspection: ins, message: 'Tamam' };
    if (action === 'approve') out.sonraki_adim = null;
    return out;
  }

  // ---------------- board:* ----------------
  function handleBoard(action, p, socket, user) {
    p = p || {};
    const woIdIn = p.work_order_id || p.wo_id || null;

    switch (action) {
      case 'join': {
        if (!woIdIn) return fail('work_order_id eksik');
        socket.join(room(woIdIn));
        (socket.data.boards ||= new Set()).add(woIdIn);
        presenceJoin(woIdIn, socket, user);
        setTimeout(() => presenceTick(woIdIn), 10);
        return { success: true, work_order_id: woIdIn };
      }
      case 'leave': {
        if (woIdIn) {
          socket.leave(room(woIdIn));
          socket.data.boards?.delete(woIdIn);
          presenceLeave(woIdIn, socket);
          presenceTick(woIdIn);
        }
        return { success: true, work_order_id: woIdIn };
      }
      case 'get': {
        const wo = findWo(woIdIn);
        if (!wo) return fail('İş emri bulunamadı (test verisinde yok)', { state: { work_order: { _id: woIdIn } } });
        return { success: true, state: buildState(wo) };
      }
      case 'metrics_refresh': {
        const wo = findWo(woIdIn);
        if (!wo) return fail('İş emri bulunamadı');
        const ev = recentEvents(wo._id)[0];
        return { success: true, work_order_id: wo._id, metrics: metricsOf(wo, woCards(wo._id)), presence: presenceOf(wo._id), ticker: tickerOf(ev), server_time: now() };
      }

      case 'card_create': {
        const wo = findWo(woIdIn);
        if (!wo) return fail('İş emri bulunamadı');
        const qty = num(p.quantity);
        if (!(qty > 0)) return fail('Adet 0\'dan büyük olmalı');
        if (!stepOf(wo, p.step_sequence)) return fail('Adım bulunamadı');
        const card = newCard(wo, user, { ...p, quantity: qty, status: 'bekliyor' });
        const ev = mkEvent(wo, user, 'kart_olustur', card, { adet: qty }, { diverged: card.diverged });
        save();
        broadcast(socket, wo, { created: [card], events: [ev] });
        return { success: true, card, event: ev };
      }

      case 'card_move': {
        const { card, wo, err } = cardCtx(p.card_id);
        if (err) return err;
        const from = num(card.step_sequence);
        const to = num(p.target_step_sequence);
        if (!stepOf(wo, to)) return fail('Hedef adım bulunamadı');
        // Ara kalite operasyonuna sürüklenen üretim kartı = kaliteye gönderme (tamamı; muayene + kaynakta referans)
        if (!card.kalite_karti && !card.is_fire && !card.is_link && araKaliteMi(stepOf(wo, to)) && !araKaliteMi(stepOf(wo, from))) {
          return kaliteyeGonder(wo, card, user, socket, { adet: card.quantity, hedef: stepOf(wo, to), ayar: !!p.ayar_kontrolu });
        }
        const div = to > from + 1 ? 'adim_atlama' : to < from ? 'geri_donus' : null;
        card.source_step_sequence = from;
        card.step_sequence = to;
        card.status = 'bekliyor';
        card.order = Date.now();
        if (div) {
          card.diverged = true;
          card.divergence_type = div;
          card.divergence_explanation = p.divergence_explanation || card.divergence_explanation || null;
        }
        if (p.ayar_kontrolu) card.ayar_kontrolu = true;
        touch(card);
        const ev = mkEvent(wo, user, 'kart_tasi', card, { kaynak_step: from, hedef_step: to, adet: card.quantity, aciklama: p.divergence_explanation || null }, { diverged: !!div });
        save();
        broadcast(socket, wo, { updated: [card], events: [ev] });
        return { success: true, card, event: ev, metrics: metricsOf(wo, woCards(wo._id)) };
      }

      case 'card_reorder': {
        const { card, wo, err } = cardCtx(p.card_id);
        if (err) return err;
        const statusMap = { hazir: 'hazir', devam: 'devam_ediyor', devam_ediyor: 'devam_ediyor', bekliyor: 'bekliyor' };
        const eskiStep = num(card.step_sequence);
        const eskiDurum = card.status;
        const toStep = p.target_step_sequence != null ? num(p.target_step_sequence) : eskiStep;
        const toStatus = statusMap[p.target_section] || card.status;
        card.step_sequence = toStep;
        card.status = toStatus;
        // aynı (adım, durum) grubunda sıra
        const group = woCards(wo._id)
          .filter((c) => c._id !== card._id && num(c.step_sequence) === toStep && c.status === toStatus && isProd(c) && !c.kalite_karti)
          .sort((a, b) => num(a.order) - num(b.order) || str(a.created_at).localeCompare(str(b.created_at)));
        const idx = Math.max(0, Math.min(num(p.insert_index, group.length), group.length));
        group.splice(idx, 0, card);
        group.forEach((c, i) => (c.order = i));
        touch(card);
        const ev = mkEvent(wo, user, 'kart_sirala', card, { eski_step: eskiStep, yeni_step: toStep, eski: eskiDurum, yeni: toStatus, adet: card.quantity });
        save();
        broadcast(socket, wo, { updated: group, events: [ev] });
        return { success: true, card, event: ev, metrics: metricsOf(wo, woCards(wo._id)) };
      }

      case 'card_status_toggle': {
        const { card, wo, err } = cardCtx(p.card_id);
        if (err) return err;
        const yeni = p.status || (card.status === 'hazir' ? 'devam_ediyor' : 'hazir');
        const eski = card.status;
        card.status = yeni;
        touch(card);
        const ev = mkEvent(wo, user, 'kart_durum_degis', card, { eski, yeni, adet: card.quantity });
        save();
        broadcast(socket, wo, { updated: [card], events: [ev] });
        return { success: true, card, card_id: card._id, requested_status: yeni, machine_code: card.machine_code || null, conflicts: [], event: ev };
      }

      case 'card_edit': {
        const { card, wo, err } = cardCtx(p.card_id);
        if (err) return err;
        const degisen = {};
        if (p.quantity != null) {
          const q = num(p.quantity);
          if (!(q > 0)) return fail('Adet 0\'dan büyük olmalı');
          if (q !== card.quantity) degisen.adet = { eski: card.quantity, yeni: q };
          card.quantity = q;
        }
        if (p.notes !== undefined) card.notes = p.notes || '';
        // Kalite kartında tezgah değiştirilmez (tezgah, parçanın geldiği karttan gelir)
        if (p.machine_id !== undefined && !card.kalite_karti) { setMachine(card, p.machine_id); degisen.tezgah = card.machine_code; }
        if (p.operator_id !== undefined) { setOperator(card, p.operator_id); degisen.kisi = card.operator_name; }
        if (p.kota_gerekce) { card.kota_asimi = true; card.kota_asimi_gerekce = p.kota_gerekce; }
        touch(card);
        const ev = mkEvent(wo, user, 'kart_duzenle', card, { ...degisen, adet: card.quantity });
        save();
        broadcast(socket, wo, { updated: [card], events: [ev] });
        return { success: true, card, event: ev };
      }

      case 'card_delete': {
        const { card, wo, err } = cardCtx(p.card_id);
        if (err) return err;
        removeCard(card._id);
        // bekleyen kalite görevi kart silinince iptal edilir
        if (card.kalite_karti && card.inspection_id) {
          const ins = col('inspection').find((i) => i._id === card.inspection_id);
          if (ins && ins.status === 'pending') {
            ins.status = 'cancelled';
            ins.updated_at = now();
            (ins.logs ||= []).push({ action: 'cancel', user_id: user?._id || null, timestamp: now(), notes: 'Akış tahtasında kalite kartı silindi' });
            io.emit('inspection:request_cancelled', { inspection: ins, inspection_id: ins._id });
          }
        }
        const ev = mkEvent(wo, user, 'kart_sil', card, { adet: card.quantity });
        save();
        broadcast(socket, wo, { deleted: [card._id], events: [ev] });
        return { success: true, card_id: card._id, event: ev };
      }

      case 'fire_add': {
        const { card, wo, err } = cardCtx(p.card_id);
        if (err) return err;
        const fq = num(p.fire_qty);
        if (!(fq > 0) || fq > card.quantity) return fail('Fire adedi geçersiz');
        const fire = newCard(wo, user, {
          step_sequence: card.step_sequence, quantity: fq, status: 'hazir', is_fire: true, notes: p.notes || '',
          machine_id: card.machine_id, operator_id: card.operator_id, created_source: 'kullanici', source_card_id: card._id, source_step_sequence: card.step_sequence,
        });
        card.quantity -= fq;
        const ev = mkEvent(wo, user, 'fire_ekle', card, { adet: fq, notlar: p.notes || '' });
        let out;
        if (card.quantity <= 0) {
          removeCard(card._id);
          broadcast(socket, wo, { created: [fire], deleted: [card._id], events: [ev] });
          out = { success: true, card: null, card_id: card._id, event: ev };
        } else {
          touch(card);
          broadcast(socket, wo, { created: [fire], updated: [card], events: [ev] });
          out = { success: true, card, card_id: card._id, event: ev };
        }
        save();
        return out;
      }

      case 'card_partial_complete': {
        const { card, wo, err } = cardCtx(p.source_card_id || p.card_id);
        if (err) return err;
        const done = num(p.qty_done);
        const fq = num(p.qty_fire);
        if (!(done > 0) || done + fq > card.quantity) return fail('Tamamlanan adet geçersiz');
        const tamKart = done + fq === card.quantity;
        const yeni = newCard(wo, user, {
          step_sequence: card.step_sequence, quantity: done, status: 'hazir',
          machine_id: p.machine_id ?? card.machine_id, operator_id: p.operator_id ?? card.operator_id,
          created_source: 'kismi', source_card_id: card._id, source_step_sequence: card.step_sequence,
          divergence_explanation: card.diverged ? p.divergence_explanation || card.divergence_explanation : null,
        });
        const created = [yeni];
        // fire kartı tezgahı ve kişiyi kaynak karttan alır (fire kartında tezgah görünür)
        if (fq > 0) created.push(newCard(wo, user, { step_sequence: card.step_sequence, quantity: fq, status: 'hazir', is_fire: true, machine_id: card.machine_id, operator_id: card.operator_id, source_card_id: card._id, source_step_sequence: card.step_sequence }));
        card.quantity -= done + fq;
        const ev = mkEvent(wo, user, 'kart_kismi_tamamla', yeni, { bitirilen: done, fire: fq, tamKart, kaynak_kart_id: card._id });
        if (card.quantity <= 0) {
          removeCard(card._id);
          broadcast(socket, wo, { created, deleted: [card._id], events: [ev] });
        } else {
          touch(card);
          broadcast(socket, wo, { created, updated: [card], events: [ev] });
        }
        save();
        return { success: true, card: yeni, source_card_id: card._id, source_remaining: Math.max(0, card.quantity), event: ev };
      }

      case 'card_split': {
        const { card, wo, err } = cardCtx(p.card_id);
        if (err) return err;
        const sq = num(p.split_qty);
        if (!(sq > 0) || sq >= card.quantity) return fail('Bölünecek adet geçersiz');
        const hedef = p.target_step_sequence != null ? num(p.target_step_sequence) : num(card.step_sequence);
        if (!stepOf(wo, hedef)) return fail('Hedef adım bulunamadı');
        const tasi = hedef !== num(card.step_sequence);
        const yeni = newCard(wo, user, {
          step_sequence: hedef, quantity: sq, status: tasi ? 'bekliyor' : card.status,
          machine_id: p.machine_id ?? card.machine_id, operator_id: p.operator_id ?? card.operator_id,
          notes: card.notes, created_source: 'bolme', source_card_id: card._id, source_step_sequence: card.step_sequence,
          divergence_explanation: p.divergence_explanation,
        });
        card.quantity -= sq;
        touch(card);
        const ev = tasi
          ? mkEvent(wo, user, 'kart_bol_tasi', yeni, { kaynak_step: card.step_sequence, hedef_step: hedef, bolunen_adet: sq, ayrik: sq })
          : mkEvent(wo, user, 'kart_bol', card, { kaynak_kalan: card.quantity, bolunen_adet: sq, kalan: card.quantity, ayrik: sq });
        save();
        broadcast(socket, wo, { created: [yeni], updated: [card], events: [ev] });
        return { success: true, new_card: yeni, source_card: card, event: ev };
      }

      case 'card_merge': {
        const { card, wo, err } = cardCtx(p.target_card_id);
        if (err) return err;
        const ids = (p.source_card_ids || []).filter((id) => id !== card._id);
        const kaynaklar = ids.map(findCard).filter((c) => c && c.work_order_id === wo._id && !c.is_link);
        if (!kaynaklar.length) return fail('Birleştirilecek kart seçilmedi');
        const mixed = kaynaklar.some((c) => num(c.step_sequence) !== num(card.step_sequence));
        card.quantity += kaynaklar.reduce((s, c) => s + num(c.quantity), 0);
        kaynaklar.forEach((c) => removeCard(c._id));
        if (p.divergence_explanation) { card.diverged = true; card.divergence_type = 'mixed'; card.divergence_explanation = p.divergence_explanation; }
        touch(card);
        const ev = mkEvent(wo, user, 'kart_birlestir', card, { kaynak_kart_idleri: kaynaklar.map((c) => c._id), yeni_adet: card.quantity, birlesenKartSayisi: kaynaklar.length + 1, mixed }, { diverged: mixed });
        save();
        broadcast(socket, wo, { updated: [card], deleted: kaynaklar.map((c) => c._id), events: [ev] });
        return { success: true, card, source_card_ids: kaynaklar.map((c) => c._id), event: ev };
      }

      case 'quality_check': {
        const { card, wo, err } = cardCtx(p.source_card_id || p.card_id);
        if (err) return err;

        // --- YENİ: Kaliteye gönder (her zaman 1 adet) ---
        if (p.kaliteye_gonder) {
          if (card.kalite_karti) return fail('Bu kart zaten kalitede');
          if (card.is_fire || card.is_link) return fail('Bu kart kaliteye gönderilemez');
          if (!(card.quantity >= 1)) return fail('Kartta adet yok');
          // isteğe bağlı sebep (kart penceresinde yazılır): muayene açıklamasına, karta (kalite_sebep) ve harekete yazılır
          const sebep = String(p.sebep || '').trim().slice(0, 300) || null;
          // hedef: iş emrinin kalite operasyonu (yoksa eski davranış: aynı sütunun KALİTE bölümü)
          const hedef = kaliteHedefi(wo, card.step_sequence, p.hedef_adim);
          return kaliteyeGonder(wo, card, user, socket, { adet: 1, hedef, sebep, ayar: !!p.ayar_kontrolu });
        }

        // --- Teslim al: onaylanan kalite kartı üretildiği operasyondaki yerine döner (2026-12-01) ---
        if (p.kalite_teslim_al) {
          if (!card.kalite_karti) return fail('Bu kart kalitede değil');
          if (card.kalite_durum !== 'onaylandi') return fail('Kart henüz onaylanmadı');
          const eski = num(card.step_sequence);
          const geri = kaynakAdimi(card);
          Object.assign(card, { kalite_karti: false, step_sequence: geri, source_step_sequence: eski,
            status: card.kalite_gonderen_status || 'hazir', kalite_teslim_alindi: now(), kalite_onayli: true, order: Date.now() });
          delete card.kalite_durum; delete card.qc_inspection; delete card.kalite_gonderen_status;
          touch(card);
          const ev = mkEvent(wo, user, 'kart_tasi', card, { kaynak_step: eski, hedef_step: geri, adet: card.quantity, kalite_teslim_al: true });
          broadcast(socket, wo, { updated: [card], events: [ev] });
          save();
          return { success: true, card, created_cards: [], event: ev, metrics: metricsOf(wo, woCards(wo._id)) };
        }

        // --- mevcut akış: kalite adımında sonuç girişi (onay / ret / fire) ---
        const ok = num(p.approved_qty);
        const ret = num(p.rejected_qty);
        const fq = num(p.fire_qty);
        const top = ok + ret + fq;
        if (!(top > 0) || top > card.quantity) return fail('Kalite adetleri geçersiz');
        const created = [];
        const base = { step_sequence: card.step_sequence, machine_id: card.machine_id, operator_id: card.operator_id, source_card_id: card._id, source_step_sequence: card.step_sequence, created_source: 'kalite' };
        if (ok > 0) created.push(newCard(wo, user, { ...base, quantity: ok, status: 'hazir', notes: p.notes || '' }));
        if (ret > 0) created.push(newCard(wo, user, { ...base, quantity: ret, status: 'bekliyor', notes: p.notes || 'Kalite reddi' }));
        if (fq > 0) created.push(newCard(wo, user, { ...base, quantity: fq, status: 'hazir', is_fire: true, notes: p.notes || '' }));
        card.quantity -= top;
        const ev = mkEvent(wo, user, ok > 0 ? 'kalite_onay' : ret > 0 ? 'kalite_ret' : 'kalite_fire', card, { adet: ok || ret || fq, onay: ok, ret, fire: fq });
        if (card.quantity <= 0) {
          removeCard(card._id);
          broadcast(socket, wo, { created, deleted: [card._id], events: [ev] });
        } else {
          touch(card);
          broadcast(socket, wo, { created, updated: [card], events: [ev] });
        }
        save();
        return { success: true, created_cards: created, source_card_id: card._id, source_remaining: Math.max(0, card.quantity), event: ev };
      }

      case 'quality_approval_record': {
        const wo = findWo(woIdIn);
        if (!wo) return fail('İş emri bulunamadı');
        const a = {
          _id: newId(), work_order_id: wo._id, step_sequence: num(p.step_sequence), tip: p.tip || null, sonuc: p.sonuc || 'ok',
          card_id: p.card_id || null, aciklama: p.aciklama || null, user_id: user?._id || null, user_name: userName(user), occurred_at: now(),
        };
        a.id = a._id;
        col('board_quality_approval').push(a);
        const ev = mkEvent(wo, user, a.sonuc === 'ok' ? 'kalite_onayi_ok' : 'kalite_onayi_not_ok', null, { tip: a.tip, aciklama: a.aciklama }, { step_sequence: a.step_sequence });
        save();
        const approvals = col('board_quality_approval').filter((x) => x.work_order_id === wo._id);
        broadcast(socket, wo, { events: [ev], extra: { kalite_onaylari: approvals } });
        return { success: true, approvals, approval: a };
      }
      case 'quality_approval_list': {
        return { success: true, approvals: col('board_quality_approval').filter((x) => x.work_order_id === woIdIn) };
      }

      case 'message_send': {
        const wo = findWo(woIdIn);
        if (!wo) return fail('İş emri bulunamadı');
        const m = { _id: newId(), work_order_id: wo._id, text: str(p.text), in_reply_to: p.in_reply_to || null, user_id: user?._id || null, user_name: userName(user), created_at: now() };
        col('board_message').push(m);
        save();
        io.to(room(wo._id)).emit('board:state_patch', { work_order_id: wo._id, message: m });
        return { success: true, message: m };
      }
      case 'message_list': {
        const msgs = col('board_message').filter((m) => m.work_order_id === woIdIn).slice().reverse().slice(0, num(p.limit, 50));
        return { success: true, work_order_id: woIdIn, messages: msgs, unread_count: 0 };
      }
      case 'message_mark_read':
        return { success: true, work_order_id: woIdIn, unread_count: 0 };

      case 'set_plan_date': {
        const wo = findWo(woIdIn);
        if (!wo) return fail('İş emri bulunamadı');
        const arr = col('board_plan_date');
        const i = arr.findIndex((x) => x.work_order_id === wo._id && num(x.step_sequence) === num(p.step_sequence));
        if (i >= 0) arr.splice(i, 1);
        if (p.plan_date) arr.push({ work_order_id: wo._id, step_sequence: num(p.step_sequence), plan_date: p.plan_date });
        save();
        broadcast(socket, wo, { extra: { work_order_steps: stepsOf(wo) } });
        return { success: true, step_sequence: num(p.step_sequence), plan_date: p.plan_date || null };
      }

      case 'link_toggle': {
        const { card, wo, err } = cardCtx(p.card_id);
        if (err) return err;
        card.status = card.status === 'hazir' ? 'bekliyor' : 'hazir';
        touch(card);
        save();
        broadcast(socket, wo, { updated: [card] });
        return { success: true, card };
      }

      // Kilitlemeyecek, mantıklı boş cevaplar
      case 'raw_material_attach': return { success: true, raw_material_meta: null };
      case 'raw_material_lot_create': return { success: true, lots: [], lot: null };
      case 'raw_material_lot_verim':
      case 'raw_material_lot_edit': return { success: true, lots: [] };
      case 'raw_material_lot_delete': return { success: true, lots: [], lot_id: p.lot_id || null };
      case 'raw_material_lot_assign': return { success: true, card_id: p.card_id || null, parti_ids: [], lots: [] };
      case 'hazir_urun_stok':
      case 'hazir_urun_stok_ekle':
      case 'hazir_urun_stok_geri_al': return { success: true, card_id: null, parti_ids: [], lots: [], ozet: null, work_order: findWo(woIdIn) };
      case 'machine_downtime_start':
        return { success: true, downtime: { _id: newId(), work_order_id: woIdIn, machine_code: p.machine_code || null, sebep: p.sebep || null, aciklama: p.aciklama || null, baslangic: p.baslangic || now(), is_active: false, sure_dk: 0 } };
      case 'machine_downtime_end': return { success: true, downtime: null };
      case 'machine_downtime_list': return { success: true, items: [] };
      case 'operator_history': return { success: true, items: [], events: [] };
      case 'zm_index': return { success: true, work_order_id: woIdIn, kareler: [], atilan: 0 };
      case 'zm_kare': return { success: true, work_order_id: woIdIn, foto: null };
      case 'special_queue': return { success: true, op_code: p.op_code || null, work_orders: [] };
      case 'special_receipt': return { success: true, work_order_id: woIdIn, card: null, op_code: p.op_code || null };
      case 'special_complete': return { success: true, inspection_qty: 0, op_code: p.op_code || null, work_order_id: woIdIn };
      case 'qc_done_move': return { success: true, hedef_hol_kodu: null, kaynak_hol_kodu: null, work_order_id: woIdIn };
      case 'link_create': return { success: true };
      case 'bd_add':
      case 'bd_close': return { success: true };
      default:
        return { success: true, work_order_id: woIdIn, message: 'Test sunucusu: board işlemi kabul edildi' };
    }
  }

  function onDisconnect(socket) {
    for (const woId of socket.data.boards || []) {
      presenceLeave(woId, socket);
      presenceTick(woId);
    }
  }

  // test-sunucu.js'deki genel işleyiciden ÖNCE çağrılır; ilgilenmediği olay için undefined döner
  return {
    // Üretim Holleri ekranı (workorder:get_by_hall) için doğru biçimli hol -> tezgah listesi
    hallMachines: () => hallData().hall_machines,
    handle(event, payload, socket, user) {
      const [res, action] = event.split(':');
      // kişi etiketi = karta en son işlem yapan (broadcast() içinde uygulanır); sıralama ve elle kişi seçimi hariç
      const p = payload || {};
      islemYapan = (res === 'board' && (action === 'card_reorder' || (action === 'card_edit' && p.operator_id !== undefined))) ? null : user || null;
      try {
        if (res === 'board') return handleBoard(action, payload, socket, user);
        if (res === 'inspection' && INSPECTION_ACTIONS.has(action)) return handleInspection(action, p, socket, user);
        return undefined;
      } finally {
        islemYapan = null;
      }
    },
    onDisconnect,
  };
};

 return module.exports; })();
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
