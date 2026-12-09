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
  // Elle yazılan adres hoşgörüyle okunur: fazla '#', eksik '/', boşluk düzeltilir; '#/demo' montaj demosuna gider (2026-12-09)
  const KISA_YOLLAR = { '/demo': '/akis-tahtasi/demo_montaj_araba', '/montaj-demo': '/akis-tahtasi/demo_montaj_araba' };
  const yolDuzelt = (y) => {
    let p = decodeURIComponent(String(y || '')).trim().replace(/^[#\/\s]+/, '/').replace(/\/+$/, '') || '/';
    if (!p.startsWith('/')) p = '/' + p;
    return KISA_YOLLAR[p.toLowerCase()] || p;
  };
  const hashParca = () => { const h = location.hash.replace(/^#+/, ''); const i = h.indexOf('?'); return i < 0 ? [yolDuzelt(h), ''] : [yolDuzelt(h.slice(0, i)), h.slice(i)]; };
  // adres çubuğunu da düzgün haline getir (açılışta)
  try { const [y, q] = hashParca(); if (location.hash && '#' + y + q !== location.hash) history.replaceState(history.state, '', location.href.split('#')[0] + '#' + y + q); } catch (e) {}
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
  // Tek sayfa sürümünde veri yalnız bu sekmenin belleğinde: uygulama içi sayfalar (ör. /akis-tahtasi/...) yeni sekmede
  // açılırsa yeni oluşturulan kayıtlar orada görünmez ("İş emri bulunamadı"). Bu yüzden aynı sekmede açılır (2026-12-09).
  const uygulamaYolu = (u) => typeof u === 'string' && u.startsWith('/') && !u.startsWith('//') && !u.startsWith('/api/');
  window.open = function (u, ...r) {
    if (uygulamaYolu(u)) { window.__pfGit(u); return null; }
    return asilAc.call(window, yolCevir(u), ...r);
  };

  // ---------------- veri deposu ----------------
  const db = window.__PF_VERI || {};
  delete window.__PF_VERI;
  const FIELDS = window.__PF_ALANLAR || {};
  const save = () => {}; // yalnız bellek
  const now = () => new Date().toISOString();
  const newId = () => Date.now().toString(16) + Math.random().toString(16).slice(2, 12).padEnd(10, '0');
  const col = (name) => (db[name] ||= []);
  window.__pfDb = db; // hata ayıklama için
  let veriSurumu = 0; // akış tahtası dışında iş emri vb. değişince artar (akış tahtasının indeksleri yenilenir)

  // ---------------- kalıcılık: değişiklikler tarayıcıda (IndexedDB) saklanır (2026-12-09) ----------------
  // Önceden veri yalnız bellekteydi: yenileme / yeni sekme oluşturulan siparişleri siliyordu.
  // Kayıt koleksiyon bazında (2026-12-09 optimizasyon): eskiden her değişiklikte ~60 MB'lık bütün veri tek anahtara
  // yazılıyordu. Şimdi her olay yalnız değiştirdiği koleksiyonları "kirli" işaretler (kirlet); değişiklikten ~1 sn sonra,
  // tarayıcı boşta kalınca (requestIdleCallback) yalnız kirli koleksiyonlar yazılır. Büyük ve yalnız eklenen
  // board_event parçalara bölünür (PARCA kayıt): bir kart hareketinde yalnız son parça yazılır.
  // Anahtarlar: 'meta' (kimlik, tarih, sekme, koleksiyon listesi), 'k:<ad>' (koleksiyon), 'p:<ad>:<i>' (parça).
  // pf-veri.js değişirse (yeni veri aktarımı) eski kayıt kullanılmaz. Sıfırlamak için konsolda: __pfSifirla()
  const IDB_AD = 'planflow-tek-sayfa', IDB_DEPO = 'veri', KAYIT_SURUM = 2;
  const PARCA = 2000, PARCALI = new Set(['board_event']);
  const kirli = new Set();
  let hepsiKirli = false, eskiAnahtarSil = false;
  const parcaIzi = new Map(); // ad -> [parça imzası] (son yazılan)
  const kayitliAdlar = new Set(); // IndexedDB'de 'k:' / 'p:' anahtarı olan koleksiyonlar
  const kirlet = (...adlar) => { for (const a of adlar) if (a) kirli.add(a); };
  const parcaImzasi = (dizi, i) => { let s = ''; for (let j = i * PARCA, n = Math.min(dizi.length, (i + 1) * PARCA); j < n; j++) s += (dizi[j] && dizi[j]._id) + ','; return s; };
  const parcaIzleriniAl = (ad) => { const d = db[ad]; if (!Array.isArray(d)) return; const iz = []; for (let i = 0; i * PARCA < d.length; i++) iz.push(parcaImzasi(d, i)); parcaIzi.set(ad, iz); };
  const veriKimligi = JSON.stringify([(db.__aktarim && db.__aktarim.tarih) || '', (db.workorder || []).length, (db.order || []).length, (db.board_card || []).length]);
  const idbAc = () => new Promise((ok, hata) => {
    const r = indexedDB.open(IDB_AD, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(IDB_DEPO);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => hata(r.error);
  });
  const idbIslem = (kip, f) => idbAc().then((v) => new Promise((ok, hata) => {
    const t = v.transaction(IDB_DEPO, kip);
    const istek = f(t.objectStore(IDB_DEPO));
    t.oncomplete = () => { v.close(); ok(istek && istek.result); };
    t.onerror = t.onabort = () => { v.close(); hata(t.error); };
  }));
  let kayitZamanlayici = null;
  // Birden çok sekme: her sekmenin belleği ayrı. Başka sekme daha yeni kayıt yaptıysa bu sekme ona dönünce yenilenir,
  // böylece eski veriyle çalışıp ötekinin değişikliğinin üstüne yazmaz.
  const SEKME = newId();
  let benimTarih = '';
  const metaOku = () => idbIslem('readonly', (d) => d.get('meta')).catch(() => null);
  // Yalnız hafif koleksiyonlar (giriş/etkinlik kaydı) yazıldıysa öteki sekmeler yenilenmez. Eskiden her sayfa açılışı
  // 'activity' yazdığı için iki sekme açıkken sekme değiştirdikçe birbirini sürekli yeniliyordu.
  const HAFIF = new Set(['activity']);
  const veriTarihi = (m) => String((m && (m.veriTarih || m.tarih)) || '');
  const baskasiYeni = (m) => !!(m && m.sekme !== SEKME && m.kimlik === veriKimligi && veriTarihi(m) > benimTarih);
  // Döngü freni: 15 sn içinde 2'den fazla otomatik yenileme olursa artık yenilenmez (sayfa sürekli yenilenmesin).
  const baskaSekmeIcinYenile = () => {
    let g = []; try { g = JSON.parse(sessionStorage.getItem('pf-oto-yenile') || '[]').filter((t) => Date.now() - t < 15000); } catch (e) {}
    if (g.length >= 2) { console.warn('[PlanFlow tek sayfa] otomatik yenileme döngüsü durduruldu; bu sekme kendi verisiyle devam ediyor.'); benimTarih = '\uffff'; return false; }
    g.push(Date.now()); try { sessionStorage.setItem('pf-oto-yenile', JSON.stringify(g)); } catch (e) {}
    console.warn('[PlanFlow tek sayfa] başka sekmede daha yeni veri var; sayfa yenileniyor.'); location.reload(); return true;
  };
  async function kaydetSimdi() {
    clearTimeout(kayitZamanlayici); kayitZamanlayici = null;
    if (window.__pfSifirlaniyor) return;
    if (!kirli.size && !hepsiKirli) return;
    const oncekiMeta = await metaOku();
    if (baskasiYeni(oncekiMeta) && baskaSekmeIcinYenile()) return;
    const t0 = performance.now();
    const tumu = hepsiKirli;
    const adlar = tumu ? Object.keys(db) : [...kirli].filter((a) => a in db);
    kirli.clear(); hepsiKirli = false;
    const tarih = now();
    const onemli = tumu || adlar.some((a) => !HAFIF.has(a));
    const veriTarih = onemli ? tarih : (veriTarihi(oncekiMeta) || benimTarih || tarih);
    let anahtar = 0;
    const yeniIzler = new Map();
    const sil = tumu ? [...kayitliAdlar].filter((a) => !(a in db)) : [];
    return idbIslem('readwrite', (d) => {
      if (eskiAnahtarSil) d.delete('db'); // KAYIT_SURUM 1: bütün veri tek anahtarda
      for (const ad of sil) { d.delete('k:' + ad); for (let i = 0; i < (parcaIzi.get(ad) || []).length; i++) d.delete('p:' + ad + ':' + i); }
      for (const ad of adlar) {
        const v = db[ad];
        if (PARCALI.has(ad) && Array.isArray(v)) {
          const eski = parcaIzi.get(ad) || [], iz = [];
          for (let i = 0; i * PARCA < v.length; i++) {
            iz.push(parcaImzasi(v, i));
            if (eski[i] !== iz[i]) { d.put(v.slice(i * PARCA, (i + 1) * PARCA), 'p:' + ad + ':' + i); anahtar++; }
          }
          for (let i = iz.length; i < eski.length; i++) d.delete('p:' + ad + ':' + i);
          yeniIzler.set(ad, iz);
        } else { d.put(v, 'k:' + ad); anahtar++; }
      }
      const koleksiyonlar = {};
      for (const ad of Object.keys(db)) koleksiyonlar[ad] = PARCALI.has(ad) && Array.isArray(db[ad]) ? { parca: Math.ceil(db[ad].length / PARCA) } : {};
      return d.put({ kimlik: veriKimligi, tarih, veriTarih, sekme: SEKME, surum: KAYIT_SURUM, koleksiyonlar }, 'meta');
    })
      .then(() => {
        if (onemli) benimTarih = tarih; eskiAnahtarSil = false;
        for (const [ad, iz] of yeniIzler) parcaIzi.set(ad, iz);
        for (const ad of adlar) kayitliAdlar.add(ad);
        for (const ad of sil) { kayitliAdlar.delete(ad); parcaIzi.delete(ad); }
        console.log(`[PF ölçüm] kayıt: ${(performance.now() - t0).toFixed(1)} ms · ${adlar.length} koleksiyon (${adlar.length > 8 ? adlar.length + ' adet' : adlar.join(', ')}) · ${anahtar} anahtar yazıldı`);
      })
      .catch((e) => {
        if (tumu) hepsiKirli = true; else kirlet(...adlar); // yazılamayanlar bir dahaki kayıtta yeniden denenir
        console.warn('[PlanFlow tek sayfa] değişiklikler kaydedilemedi', e);
      });
  }
  async function sekmeyeDonuldu() {
    if (document.visibilityState !== 'visible' || !window.indexedDB) return;
    if (baskasiYeni(await metaOku())) baskaSekmeIcinYenile();
  }
  document.addEventListener('visibilitychange', sekmeyeDonuldu);
  window.addEventListener('focus', sekmeyeDonuldu);
  // değişiklikten ~1 sn sonra, tarayıcı boşta kalınca (en geç 3 sn içinde) kaydet; araya giren değişiklikler birleşir
  const bostaCalistir = (f) => (window.requestIdleCallback ? window.requestIdleCallback(() => f(), { timeout: 3000 }) : setTimeout(f, 0));
  function kaydetPlanla(...adlar) {
    kirlet(...adlar);
    if (!window.indexedDB || window.__pfSifirlaniyor) return;
    if (!kirli.size && !hepsiKirli) return;
    clearTimeout(kayitZamanlayici);
    kayitZamanlayici = setTimeout(() => bostaCalistir(kaydetSimdi), 1000);
  }
  window.addEventListener('pagehide', () => { if (kirli.size || hepsiKirli) kaydetSimdi(); });
  window.__pfSifirla = () => { clearTimeout(kayitZamanlayici); kayitZamanlayici = null; window.__pfSifirlaniyor = true; return idbIslem('readwrite', (d) => d.clear()).catch(() => {}).then(() => location.reload()); };
  let acilisMeta = null;
  const geriYukle = !window.indexedDB ? Promise.resolve() : idbIslem('readonly', (d) => d.get('meta')).then(async (m) => {
    acilisMeta = m;
    const t0 = performance.now();
    if (m && m.surum === KAYIT_SURUM && m.koleksiyonlar) {
      if (m.kimlik !== veriKimligi) { console.log('[PlanFlow tek sayfa] pf-veri.js değişmiş; eski kayıt kullanılmadı.'); hepsiKirli = true; return; }
      // tek okuma işleminde bütün anahtarlar
      let anahtarlar = [], degerler = [];
      await idbIslem('readonly', (d) => { const a = d.getAllKeys(); const b = d.getAll(); a.onsuccess = () => { anahtarlar = a.result; }; b.onsuccess = () => { degerler = b.result; }; return b; });
      const k = new Map(), p = new Map();
      anahtarlar.forEach((a, i) => { const s = String(a); if (s.startsWith('k:')) k.set(s.slice(2), degerler[i]); else if (s.startsWith('p:')) p.set(s.slice(2), degerler[i]); });
      const yeni = {};
      for (const [ad, bilgi] of Object.entries(m.koleksiyonlar)) {
        if (bilgi && bilgi.parca != null) {
          const dizi = [];
          for (let i = 0; i < bilgi.parca; i++) { const parca = p.get(ad + ':' + i); if (!parca) throw new Error('eksik parça ' + ad + ':' + i); for (const x of parca) dizi.push(x); }
          yeni[ad] = dizi;
        } else if (k.has(ad)) yeni[ad] = k.get(ad);
        else throw new Error('eksik koleksiyon ' + ad);
      }
      for (const ad of Object.keys(db)) delete db[ad];
      Object.assign(db, yeni);
      for (const ad of Object.keys(yeni)) { kayitliAdlar.add(ad); if (PARCALI.has(ad)) parcaIzleriniAl(ad); }
      benimTarih = veriTarihi(m);
      console.log(`[PlanFlow tek sayfa] kayıtlı değişiklikler yüklendi (${m.tarih}) · ${(performance.now() - t0).toFixed(0)} ms`);
      return;
    }
    // KAYIT_SURUM 1 (bütün veri 'db' anahtarında) ya da hiç kayıt yok
    const eski = await idbIslem('readonly', (d) => d.get('db'));
    hepsiKirli = true; // ilk kayıtta bütün koleksiyonlar yazılır
    if (!eski || !eski.db) return;
    eskiAnahtarSil = true;
    if (eski.kimlik !== veriKimligi) { console.log('[PlanFlow tek sayfa] pf-veri.js değişmiş; eski kayıt kullanılmadı.'); return; }
    for (const ad of Object.keys(db)) delete db[ad];
    Object.assign(db, eski.db);
    benimTarih = String(eski.tarih || '');
    console.log('[PlanFlow tek sayfa] eski biçimdeki kayıt yüklendi (' + eski.tarih + '); koleksiyon bazına çevrilecek.');
  }).catch((e) => {
    // Kayıt bozuk/eksikse bu sekme baştan veriyle açılır ve ilk kayıtta hepsini yeniden yazar. benimTarih okunamayan
    // kaydın tarihine çekilir; yoksa 'başka sekme daha yeni' sanılıp sayfa açılır açılmaz sonsuz yenilenirdi.
    hepsiKirli = true; benimTarih = veriTarihi(acilisMeta); console.warn('[PlanFlow tek sayfa] kayıt okunamadı; bütün veri yeniden yazılacak', e);
  });
  // Uygulama (AppEntry) kayıt yüklendikten sonra başlar: index.html'de type="text/pf-bekle" ile bekletiliyor
  const sayfaHazir = new Promise((ok) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', ok, { once: true }) : ok()));
  Promise.all([geriYukle, sayfaHazir]).then(() => {
    try { if (demoKur(false)) kaydetPlanla('workorder', 'board_card', 'board_event', 'order'); } catch (e) { console.error('[PlanFlow tek sayfa] montaj demosu kurulamadı', e); }
    for (const eski of document.querySelectorAll('script[type="text/pf-bekle"]')) {
      const y = document.createElement('script');
      y.src = eski.getAttribute('src');
      document.head.appendChild(y);
    }
  });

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
    // çok dallı ürün: ilk adımı bağlayıcı olan üst iş emrine tam adetli hedef kartı açılmaz; montaj kartları hazır setlerden açılır
    let hedefKartiYok = false;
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
      if (!(tip === 'MAIN' && hedefKartiYok)) hedefKarti(w);
    };
    const anaNo = `WO-${yil}-${enBuyuk + 1}`;
    const altlar = Array.isArray(wo.sub_work_orders) ? wo.sub_work_orders : [];
    delete wo.sub_work_orders;
    const ilkSira = Math.min(...(wo.steps || []).map((s) => +s.sequence || 0));
    hedefKartiYok = altlar.some((a) => (a.parent_step_sequence == null ? ilkSira : +a.parent_step_sequence) === ilkSira);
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
      if (method !== 'GET') kaydetPlanla();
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
  const akisTahtasi = akisTahtasiKur({ db, col, save, now, newId, io, veriSurumu: () => veriSurumu });

  // Uygulama paketinde (AppEntry) karşılığı olmayan istekler için doğrudan kapı (montaj-kart.js kullanır):
  // __pfSunucuIstegi('board:montaj_demonte', { card_id, adet }) -> cevap. Değişiklikler board:state_patch ile
  // iş emri odasındaki istemcilere yayılır ve kaydedilir; işlemi yapan, son giriş yapan kullanıcıdır.
  let sonKullanici = null;
  const icSoket = { id: 'pf-ic', rooms: new Set(), data: {}, join() {}, leave() {}, emit() {}, to: (o) => io.to(o), in: (o) => io.to(o),
    broadcast: { emit() {}, to() { return { emit() {} }; }, except() { return { emit() {} }; } } };
  window.__pfSunucuIstegi = (event, payload) => {
    let out;
    try { out = olay({ socket: icSoket, kullanici: sonKullanici }, String(event), payload || {}); } catch (e) { console.error('[PF]', event, e); out = { success: false, error: String(e) }; }
    return Promise.resolve(out === undefined ? { success: false, error: 'Bilinmeyen istek: ' + event } : out);
  };
  window.__pfMontajOnizle = (cardId, adet) => akisTahtasi.montajDemonteOnizle({ card_id: cardId, adet });

  // ---------------- sipariş şablonu (2026-12-09) ----------------
  // Sipariş detayında "Şablon olarak kaydet": başlık bilgileri, kalemler ve siparişe bağlı iş emirleri (adımları, alt iş
  // emirleri) order_template koleksiyonuna kopyalanır. Yeni sipariş formunda şablon uygulanınca kalemler doldurulur, iş emirleri
  // TASLAK olarak arayüzde tutulur (siparis-sablon.js); sipariş kaydedilince order:create isteğindeki pf_is_emirleri ile açılır.
  // Sipariş no ve iş emri no'ları yeni verilir; adımların ilerleme alanları sıfırlanır.
  const SABLON_BASLIK = ['contractor_id', 'delivery_location', 'currency', 'priority', 'notes', 'buyer_info', 'customer_subgroup', 'measurement_interval', 'delivery_type', 'shipping_responsibility', 'packaging_requirements', 'payment_conditions', 'special_conditions'];
  const SABLON_KALEM = ['line_number', 'part_number', 'description', 'quantity', 'unit_price', 'revision', 'quality_conditions', 'notes', 'requires_fai', 'parent_line_number'];
  const SABLON_WO = ['product_code', 'product_name', 'part_code', 'part_name', 'revision', 'priority', 'requires_fai', 'hall_id', 'hall_name', 'notes', 'components', 'extra_purchases', 'is_purchase_only', 'image_url'];
  const kopya = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const secAlanlar = (o, alanlar) => { const r = {}; for (const a of alanlar) if (o[a] !== undefined) r[a] = kopya(o[a]); return r; };
  const woAdetiOf = (w) => +(w.planned_quantity ?? w.quantity ?? 0) || 0;
  // adım: tanım alanları kalır, ilerleme / atama / tarih alanları sıfırlanır
  function adimTemizle(s) {
    const t = kopya(s) || {};
    for (const a of ['_id', 'started_at', 'completed_at', 'last_start_time', 'qc_result', 'inspection_id', 'inspection_status', 'send_quantity', 'target_date', 'expected_return_date', 'operator_leader_id']) t[a] = null;
    Object.assign(t, { status: 'pending', actual_duration_min: 0, logs: [], completed_quantity: 0, received_quantity: 0, input_qc_approved: false, gauge_qc_approved: false, operator_id: null, operator_ids: [] });
    return t;
  }
  // ek satın alma: tanım kalır, talep bağı ve durum sıfırlanır (yeni iş emrinde yeniden talep edilir)
  function ekTemizle(e) {
    const t = {};
    for (const a of ['name', 'description', 'item_type', 'quantity', 'unit', 'notes', 'linked_step_sequence', 'purchase_required']) if (e && e[a] !== undefined) t[a] = kopya(e[a]);
    return Object.assign(t, { id: newId(), purchase_request_id: null, purchase_request_no: null, purchase_stage: 'satin_alma_bekliyor', purchase_stage_label: 'Satın Alma Bekliyor', purchase_status: 'pending', purchase_status_label: 'Bekliyor' });
  }
  // tarih → gün (UTC gece yarısı); gg/aa/yyyy veya ISO
  const gunOf = (v) => {
    if (!v) return null;
    const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(String(v));
    const t = m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : (() => { const d = new Date(v); return isNaN(d) ? NaN : Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); })();
    return isNaN(t) ? null : Math.round(t / 864e5);
  };
  function siparisSablonuKaydet(orderId, ad) {
    const sip = col('order').find((o) => o._id === orderId || o.id === orderId);
    if (!sip) return { success: false, error: 'Sipariş bulunamadı' };
    const ad_ = String(ad || '').trim();
    if (!ad_) return { success: false, error: 'Şablon adı girin' };
    const wos = col('workorder').filter((w) => w && !w.is_deleted);
    const kalemOf = (w) => (sip.items || []).find((k) => String(k.line_number) === String(w.order_item_id));
    const anaIsler = wos.filter((w) => w.order_id === sip._id && !w.parent_work_order_id);
    const isEmriSablonu = (w, ust) => ({
      ...secAlanlar(w, SABLON_WO),
      kaynak_no: w.work_order_no,
      adet: woAdetiOf(w),
      steps: (w.steps || []).map(adimTemizle),
      extra_purchases: Array.isArray(w.extra_purchases) ? w.extra_purchases.map(ekTemizle) : undefined,
      parent_step_sequence: ust ? w.parent_step_sequence ?? null : undefined,
      oran_ust: ust && woAdetiOf(ust) > 0 ? woAdetiOf(w) / woAdetiOf(ust) : undefined,
    });
    const is_emirleri = anaIsler.map((w) => {
      const kalem = kalemOf(w);
      return {
        ...isEmriSablonu(w, null),
        line_number: kalem ? kalem.line_number : null,
        oran: kalem && +kalem.quantity > 0 ? woAdetiOf(w) / +kalem.quantity : null, // kalem adedi değişirse iş emri adedi bu oranla
        alt: wos.filter((a) => a.parent_work_order_id === w._id).map((a) => isEmriSablonu(a, w)),
      };
    });
    const sablon = {
      _id: newId(), ad: ad_, created_at: now(), updated_at: now(),
      kaynak_order_id: sip._id, kaynak_order_no: sip.external_order_no || sip.order_no || '',
      contractor_name: (sip.contractor && (sip.contractor.name || sip.contractor.code)) || '',
      baslik: secAlanlar(sip, SABLON_BASLIK),
      // teslim tarihi: sipariş tarihine göre gün farkı olarak saklanır, uygulanınca yeni sipariş tarihine eklenir
      kalemler: (sip.items || []).map((k) => {
        const r = secAlanlar(k, SABLON_KALEM);
        const g0 = gunOf(sip.order_date || sip.created_at), g1 = gunOf(k.delivery_date);
        if (g0 != null && g1 != null) r.teslim_gun = g1 - g0;
        return r;
      }),
      is_emirleri,
    };
    sablon.id = sablon._id;
    col('order_template').push(sablon);
    kaydetPlanla('order_template');
    return { success: true, template: kopya(sablon) };
  }
  // sipariş kaydedildi: arayüzden gelen (düzenlenmiş) taslak iş emirlerini aç
  function sablonIsEmirleriniAc(sip, taslaklar) {
    const acilan = [];
    const t = now();
    const adimlar = (steps, adet) => (Array.isArray(steps) ? steps : []).map((s, i) => ({ ...adimTemizle(s), id: 'step_' + newId(), sequence: i + 1, step_quantity: adet }));
    const ortak = (d, adet, kalem) => ({
      is_active: true, created_at: t, updated_at: t, order_id: sip._id, order_item_id: kalem ? String(kalem.line_number) : d.line_number != null ? String(d.line_number) : null,
      ...secAlanlar(d, SABLON_WO), extra_purchases: Array.isArray(d.extra_purchases) ? d.extra_purchases.map(ekTemizle) : [], quantity: adet, planned_quantity: adet, target_quantity: adet, status: 'Planlamada',
      start_date: '', due_date: (kalem && kalem.delivery_date) || '', attachments: [],
      contractor_name: (sip.contractor && sip.contractor.name) || undefined,
    });
    for (const d of taslaklar) {
      if (!d || d.dahil === false) continue;
      const adet = Math.max(0, Math.round(+d.adet || 0));
      if (!adet) continue;
      const kalem = (sip.items || []).find((k) => String(k.line_number) === String(d.line_number));
      const steps = adimlar(d.steps, adet);
      const ana = { ...ortak(d, adet, kalem), _id: newId(), steps, route: steps,
        sub_work_orders: (Array.isArray(d.alt) ? d.alt : []).filter((a) => a && a.dahil !== false && +a.adet > 0).map((a) => {
          const aAdet = Math.round(+a.adet);
          const as = adimlar(a.steps, aAdet);
          return { ...ortak(a, aAdet, kalem), steps: as, route: as, parent_step_sequence: a.parent_step_sequence ?? null };
        }) };
      ana.id = ana._id;
      isEmriSunucuIsleri(ana, col('workorder'));
      acilan.push(ana.work_order_no);
    }
    veriSurumu++;
    kaydetPlanla('workorder', 'board_card', 'order');
    return acilan;
  }
  window.__pfSiparisSablon = {
    liste: () => kopya(col('order_template').filter((s) => s && !s.is_deleted).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))),
    kaydet: siparisSablonuKaydet,
    sil: (id) => { const l = col('order_template'); const i = l.findIndex((s) => s._id === id); if (i >= 0) { l.splice(i, 1); kaydetPlanla('order_template'); } return { success: i >= 0 }; },
    // siparişe bağlı iş emri sayısı (kaydet modalında önizleme)
    ozet: (orderId) => {
      const wos = col('workorder').filter((w) => w && !w.is_deleted && w.order_id === orderId);
      return { ana: wos.filter((w) => !w.parent_work_order_id).length, alt: wos.filter((w) => w.parent_work_order_id).length, isler: wos.filter((w) => !w.parent_work_order_id).map((w) => ({ no: w.work_order_no, urun: w.product_code || w.product_name || '', adet: woAdetiOf(w), adim: (w.steps || []).length, kalem: w.order_item_id })) };
    },
    holler: () => col('hall').filter((h) => h && !h.is_deleted && h.is_active !== false).map((h) => ({ _id: h._id, name: h.name || '' })).sort((a, b) => a.name.localeCompare(b.name, 'tr')),
    tezgahlar: () => col('machine').filter((m) => m && !m.is_deleted).map((m) => ({ _id: m._id, name: [m.code, m.name].filter(Boolean).join(' · ') })).sort((a, b) => a.name.localeCompare(b.name, 'tr')),
    operasyonlar: () => col('operation').filter((o) => o && !o.is_deleted).map((o) => ({ _id: o._id, name: o.name || o.code || '' })).sort((a, b) => a.name.localeCompare(b.name, 'tr')),
  };

  function olay(baglanti, event, payload) {
    const socket = baglanti.socket;
    if (baglanti.kullanici && socket !== icSoket) sonKullanici = baglanti.kullanici;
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
      // sipariş şablonundan gelen taslak iş emirleri: sipariş kaydına yazılmaz, sipariş oluşunca açılır
      const taslaklar = event === 'order:create' && payload && Array.isArray(payload.pf_is_emirleri) ? payload.pf_is_emirleri : null;
      if (taslaklar) delete payload.pf_is_emirleri;
      const sipSayisi = col('order').length;
      try { out = fitFields(event, handle(event, payload, socket)); } catch (e) { console.error('[OLAY]', event, e); out = { success: false, error: String(e) }; }
      if (taslaklar && taslaklar.length && out && out.success !== false && col('order').length > sipSayisi) {
        try {
          const acilan = sablonIsEmirleriniAc(col('order')[col('order').length - 1], taslaklar);
          console.log('[PlanFlow tek sayfa] şablondan ' + acilan.length + ' iş emri açıldı: ' + acilan.join(', '));
        } catch (e) { console.error('[ŞABLON]', e); }
      }
      // formdan açılan siparişte yalnız contractor_id gelir; liste firma adını gömülü contractor'dan okur
      if ((event === 'order:create' || event === 'order:update') && out && out.success !== false) {
        const cariler = col('contractor');
        for (const o of col('order')) {
          if (!o || !o.contractor_id || (o.contractor && o.contractor._id === o.contractor_id)) continue;
          const c = cariler.find((x) => x._id === o.contractor_id);
          if (c) { o.contractor = kopya(c); kaydetPlanla('order'); }
        }
      }
      if (event === 'workorder:get_by_hall' && out && out.success !== false) {
        out.hall_machines = akisTahtasi.hallMachines();
        out.hall_sets = {};
      }
    }
    // okuma dışındaki her olaydan sonra değişen koleksiyonları kaydet
    if (/^auth:(login|register)$/.test(event)) kaydetPlanla('user');
    else if (!/^auth:|:(get|list|search|join|leave|metrics|presence|ping|typing|count|stat|summary)/.test(String(event))) kaydetPlanla(...degisenKoleksiyonlar(event));
    return out;
  }
  // Olayın değiştirebileceği koleksiyonlar. Akış tahtası / kalite olayları tahta koleksiyonlarını değiştirir
  // (board_event parçalı kaydedildiği için ucuz); genel CRUD olayı yalnız kendi koleksiyonunu.
  const TAHTA_KOLEKSIYONLARI = ['board_card', 'board_event', 'board_quality_approval', 'board_message', 'board_plan_date'];
  function degisenKoleksiyonlar(event) {
    const [res, action] = splitEvent(String(event));
    if (res === 'board') return action === 'quality_check' || action === 'card_move' || action === 'card_delete' ? [...TAHTA_KOLEKSIYONLARI, 'inspection'] : TAHTA_KOLEKSIYONLARI;
    if (res === 'inspection') return [...TAHTA_KOLEKSIYONLARI, 'inspection', 'workorder']; // hurda / yeniden işleme adedi iş emrine yazılır
    veriSurumu++; // iş emri vb. değişti: akış tahtasının iş emri indeksi yenilensin
    if (res === 'workorder') return ['workorder', 'board_card'];
    if (res === 'dashboard') return ['dashboard_ayar'];
    return [res];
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


  // ---------------- MONTAJ DEMOSU (2026-12-09): açılışta hazır test iş emri ----------------
  // Gerçek EBOM ürünü GE070101 (Mobile Aircraft Maintenance Hoisting) iş emrinin KOPYASI; gerçek kayıtlara dokunulmaz.
  //   WO-2026-DEMO      : GE070101 × 5 (rota gerçek iş emrinden: Mekanik Montaj → Kalite)
  //   WO-2026-DEMO-1…96 : 96 doğrudan alt iş emri (gerçek rota + ürün başına adet), hepsi Mekanik Montaj'a bağlı.
  //                       Alt montajlar (MAST, CASTER, HAND WINCH …) tek kalem olarak gelir; kendi alt ağaçları kopyalanmaz.
  //   İlerleme: parçaların çoğu bitmiş; MAST 3/5 → 3 set montaja hazır, darboğaz MAST.
  // Gerçek iş emri bulunamazsa küçük yedek demo (CASTER WELDING STRUCTURE) kurulur.
  // Baştan kurmak için konsolda: __pfDemoYenile()
  const DEMO_NO = 'WO-2026-DEMO', DEMO_WO_ID = 'demo_montaj_araba', DEMO_SIP_ID = 'demo_montaj_siparis', DEMO_SURUM = 5;
  const DEMO_URUN = 'GE070101', DEMO_ADET = 5;
  // ürün kodu → bitmiş adet (listede olmayanların tamamı bitmiş sayılır)
  const DEMO_BITEN = { GE070101000200: 3 /* MAST */, GE070101001000: 16 /* CASTER (ürün başına 4) */, GE070101005800: 4 /* HAND WINCH */, SC11207600: 4 /* WIRE ROPE */ };
  // yedek: [ürün kodu, ad, ürün başına adet, bitmiş adet, rota]
  const DEMO_YEDEK = { kod: 'GE070101002600', ad: 'CASTER WELDING STRUCTURE', adet: 20, rota: ['Mekanik Montaj', 'quality', 'Mekanik Montaj'],
    parcalar: [
      ['GE070101036200', 'RULET', 1, 12, ['Talaşlı İmalat 3 Eksen 1. Operasyon', 'Talaşlı İmalat 3 Eksen 2. Operasyon', 'Tesviye', 'quality', 'Mekanik Montaj']],
      ['GE070101037000', 'SIDE PLATE', 2, 30, ['Sac Kesim / Büküm', 'Tesviye', 'quality', 'Mekanik Montaj']],
      ['GE070101037400', 'MID PLATE', 1, 20, ['Sac Kesim / Büküm', 'Tesviye', 'quality', 'Mekanik Montaj']],
    ] };
  function demoKur(zorla) {
    const wos = col('workorder');
    const demoMu = (w) => w && (w._id === DEMO_WO_ID || String(w.work_order_no || '').startsWith(DEMO_NO));
    if (!zorla && wos.some((w) => w._id === DEMO_WO_ID && !w.is_deleted && Number(w.pf_demo_surum || 0) >= DEMO_SURUM)) return false;
    // eskisini temizle
    const eskiIdler = new Set(wos.filter(demoMu).map((w) => w._id));
    db.workorder = wos.filter((w) => !eskiIdler.has(w._id));
    db.board_card = col('board_card').filter((c) => !eskiIdler.has(c.work_order_id));
    db.board_event = col('board_event').filter((e) => !eskiIdler.has(e.work_order_id));
    db.order = col('order').filter((o) => o._id !== DEMO_SIP_ID);

    const op = (ad) => col('operation').find((o) => String(o.name || '').toLocaleLowerCase('tr') === ad.toLocaleLowerCase('tr')) || null;
    const hol = col('hall').find((h) => h.name === 'Sistem Test Holü') || col('hall')[0] || null;
    const adimlar = (gercek, yedek, adet) => (gercek ? gercek.steps.map(adimTemizle) : yedek.map((ad) => {
      const kalite = ad === 'quality';
      const o = kalite ? null : op(ad);
      return { type: kalite ? 'quality' : 'operation', name: kalite ? null : o ? o.name : ad, notes: '', gauge_required: false, gauges: [], tools_sent_to_contractor: false,
        operation_id: o ? o._id : null, operation_type_id: o ? o._id : null, duration_minutes: '30', qc_type: kalite ? 'final' : null };
    })).map((x, i) => ({ ...x, id: 'step_demo_' + newId(), sequence: i + 1, step_quantity: String(adet) }));
    const woAdet = (w) => +(w.planned_quantity ?? w.quantity ?? 0) || 0;

    // kaynak: gerçek GE070101 iş emri ve doğrudan alt iş emirleri; yoksa yedek
    const gA = col('workorder').find((w) => !w.is_deleted && w.product_code === DEMO_URUN && !w.parent_work_order_id && (w.steps || []).length) || null;
    let tanim;
    if (gA && woAdet(gA) > 0) {
      const altlar = col('workorder').filter((w) => !w.is_deleted && w.parent_work_order_id === gA._id && (w.steps || []).length)
        .sort((a, b) => String(a.work_order_no).localeCompare(String(b.work_order_no), 'tr', { numeric: true }));
      tanim = { kod: gA.product_code, ad: gA.product_name || gA.product_code, adet: DEMO_ADET, gercek: gA, rota: null,
        parcalar: altlar.map((w) => {
          const birim = woAdet(w) / woAdet(gA);
          const kod = w.product_code && w.product_code !== '-' ? w.product_code : '';
          const toplam = Math.round(DEMO_ADET * birim);
          return { kod, ad: w.product_name || kod || 'Parça', birim, toplam, biten: Math.min(toplam, DEMO_BITEN[kod] ?? toplam),
            bagli: w.parent_step_sequence ?? null, gercek: w, rota: null };
        }) };
    } else {
      const Y = DEMO_YEDEK;
      tanim = { kod: Y.kod, ad: Y.ad, adet: Y.adet, gercek: null, rota: Y.rota,
        parcalar: Y.parcalar.map(([kod, ad, birim, biten, rota]) => ({ kod, ad, birim, toplam: Y.adet * birim, biten, bagli: 1, gercek: null, rota })) };
    }
    const gercekSip = tanim.gercek ? col('order').find((o) => o._id === tanim.gercek.order_id) : null;
    const t = now();
    const yuklenici = (gercekSip && gercekSip.contractor) || col('contractor')[0] || null;
    col('order').push({
      _id: DEMO_SIP_ID, id: DEMO_SIP_ID, created_at: t, updated_at: t, deleted_at: null, is_deleted: false,
      order_no: 'DEMO-MONTAJ', external_order_no: '', reference_no: '', contractor_id: yuklenici ? yuklenici._id : null, contractor: yuklenici,
      status: 'approved', priority: 'normal', currency: 'TRY', order_date: t, delivery_type: 'standard',
      notes: 'Parçalı montaj demosu (test kopyası' + (gercekSip ? ': sipariş ' + (gercekSip.external_order_no || gercekSip.order_no || '') : '') + ')',
      items: [{ line_number: 1, part_number: tanim.kod, description: tanim.ad + ' (montaj demosu)', quantity: tanim.adet, unit_price: 0, delivery_date: null, revision: '',
        quality_conditions: [], attachments: [], notes: '', item_notes: [], total_amount: 0, delivered_quantity: 0, planned_quantity: 0, work_order_quantity: 0,
        delivery_status: 'pending', requires_fai: false, parent_line_number: null }],
      subtotal: 0, total_amount: 0, item_count: 1, delivery_progress: 0, is_fully_delivered: false, pending_items_count: 1, completed_items_count: 0,
    });
    const ortak = (gercek, kod, ad, adet) => ({
      is_active: true, created_at: t, updated_at: t, order_id: DEMO_SIP_ID, order_item_id: '1', product_code: kod, part_code: kod,
      product_name: ad, part_name: ad, revision: (gercek && gercek.revision) || '', quantity: adet, planned_quantity: adet, priority: 'Normal', status: 'Planlamada',
      requires_fai: false, hall_id: hol ? hol._id : null, hall_name: hol ? hol.name : null, start_date: '', due_date: '', attachments: [],
      image_url: (gercek && gercek.image_url) || undefined,
    });
    const birimMetni = (b) => (Number.isInteger(b) ? String(b) : String(+b.toFixed(3)));
    const ana = { ...ortak(tanim.gercek, tanim.kod, tanim.ad, tanim.adet), _id: DEMO_WO_ID, work_order_no: DEMO_NO,
      steps: adimlar(tanim.gercek, tanim.rota, tanim.adet),
      notes: 'Parçalı montaj demosu (' + (tanim.gercek ? tanim.gercek.work_order_no + ' kopyası, ' : '') + tanim.parcalar.length + ' alt iş emri). '
        + 'Parçaların bir kısmı bitti; hepsini beklemeden montaja girilebilir.',
      pf_demo_surum: DEMO_SURUM,
      sub_work_orders: tanim.parcalar.map((p) => ({ ...ortak(p.gercek, p.kod, p.ad + ' (ürün başına ' + birimMetni(p.birim) + ')', p.toplam),
        parent_step_sequence: p.bagli ?? 1, steps: adimlar(p.gercek, p.rota, p.toplam) })) };
    ana.id = ana._id;
    ana.route = ana.steps;
    for (const a of ana.sub_work_orders) a.route = a.steps;
    isEmriSunucuIsleri(ana, col('workorder'));

    // alt iş emirlerinde parçalı ilerleme: bitmiş adet son adımda "hazır"
    const kullanici = asTestUser(col('user').find((u) => u._id === 'user_admin') || col('user')[0]);
    const sahte = { id: 'demo', rooms: new Set(), data: {}, join() {}, leave() {}, emit() {}, to: () => ({ emit() {} }), in: () => ({ emit() {} }),
      broadcast: { emit() {}, to() { return { emit() {} }; }, except() { return { emit() {} }; } } };
    const B = (a, p) => akisTahtasi.handle('board:' + a, p, sahte, kullanici);
    tanim.parcalar.forEach((p, i) => {
      if (!(p.biten > 0)) return;
      const w = col('workorder').find((x) => x.parent_work_order_id === DEMO_WO_ID && x.work_order_no === DEMO_NO + '-' + (i + 1));
      const k = w && col('board_card').find((c) => c.work_order_id === w._id);
      if (!k) return;
      const son = Math.max(...w.steps.map((x) => x.sequence));
      try {
        // tamamı bittiyse kart bölünmez, bütün olarak son adıma taşınır
        const id = p.biten >= Number(k.quantity)
          ? (B('card_move', { card_id: k._id, target_step_sequence: son, divergence_explanation: 'Demo: tamamı bitti' }), k._id)
          : B('card_split', { card_id: k._id, split_qty: p.biten, target_step_sequence: son }).new_card._id;
        B('card_status_toggle', { card_id: id, status: 'hazir' });
      } catch (e) { console.warn('[demo]', w.work_order_no, e); }
    });
    console.log('[PlanFlow tek sayfa] montaj demosu kuruldu: ' + DEMO_NO + ' · ' + tanim.kod + ' × ' + tanim.adet + ', ' + tanim.parcalar.length + ' alt iş emri (#/akis-tahtasi/' + DEMO_WO_ID + ')');
    return true;
  }
  window.__pfDemoYenile = () => { demoKur(true); kirlet('workorder', 'board_card', 'board_event', 'order'); return kaydetSimdi().then(() => location.reload()); };

  // Ekranın sol alt köşesinde her sayfada: "Test verisini sıfırla" (2026-12-09)
  function sifirlaDugmesiKur() {
    if (document.getElementById('pf-sifirla')) return;
    const d = document.createElement('button');
    d.id = 'pf-sifirla';
    d.type = 'button';
    d.textContent = '⟲ Test verisini sıfırla';
    d.title = 'Bütün değişiklikleri siler, test verisini ve montaj demosunu (WO-2026-DEMO) ilk haline döndürür';
    Object.assign(d.style, { position: 'fixed', left: '12px', bottom: '12px', zIndex: 2147483000, padding: '7px 12px', borderRadius: '8px',
      border: '1px solid #FCA5A5', background: '#FEF2F2', color: '#B91C1C', font: '600 12px system-ui, sans-serif', cursor: 'pointer',
      boxShadow: '0 2px 8px rgba(0,0,0,.12)', opacity: '0.85' });
    d.onmouseenter = () => { d.style.opacity = '1'; };
    d.onmouseleave = () => { d.style.opacity = '0.85'; };
    d.onclick = () => {
      if (!window.confirm('Test verisi sıfırlansın mı?\n\nOluşturduğun siparişler, iş emirleri ve kart hareketleri silinir; veri ilk haline döner ve montaj demosu (WO-2026-DEMO) baştan kurulur.')) return;
      d.disabled = true; d.textContent = 'Sıfırlanıyor…';
      clearTimeout(kayitZamanlayici); kayitZamanlayici = null;
      window.__pfSifirla();
    };
    document.body.appendChild(d);
  }
  sayfaHazir.then(sifirlaDugmesiKur);

  console.log('[PlanFlow tek sayfa] sunucusuz mod hazır.', Object.keys(db).length, 'koleksiyon,', (db.workorder || []).length, 'iş emri');
})();
