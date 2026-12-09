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

module.exports = function akisTahtasi({ db, col, save, now, newId, io, veriSurumu = () => 0 }) {
  // ---------------- yardımcılar ----------------
  const str = (v) => (v == null ? '' : String(v));
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const room = (woId) => `board:${woId}`;
  const userName = (u) => (u && (u.full_name || u.name || u.username || u.email)) || 'Test Kullanıcı';
  // Türkçe büyük/küçük harf ve İ/ı farkını yok sayan karşılaştırma ("TESVİYE", "Tesviye", "TESVIYE")
  const trNorm = (v) => str(v).toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '');

  // ---------------- indeksler (2026-12-09 optimizasyon) ----------------
  // Eskiden findCard / woCards / altIsEmirleri her çağrıda bütün board_card (~2000) ve workorder (~1650) listesini tarıyordu;
  // montajDurumu / montajAnlik / montajUzlastir bir işlemde bunları onlarca kez çağırıyor.
  // Kart indeksi: id -> kart, iş emri -> kartlar (dizi sırası korunur). Kartın work_order_id'si değişmez; yalnız
  // ekleme / silme indeksi bozar. Doğrulama: dizi kimliği + uzunluk + son kartın id'si (yeni kart hep sona eklenir).
  // newCard / removeCard indeksi yerinde günceller; başka yoldan yapılan değişiklikte indeks baştan kurulur.
  const kartIdx = { dizi: null, uzunluk: -1, son: null, id: new Map(), wo: new Map() };
  const sonId = (a) => (a.length ? a[a.length - 1] && a[a.length - 1]._id : null);
  function kartIndeksi() {
    const a = col('board_card');
    if (kartIdx.dizi === a && kartIdx.uzunluk === a.length && kartIdx.son === sonId(a)) return kartIdx;
    const id = new Map(), wo = new Map();
    for (const c of a) {
      if (!c) continue;
      id.set(c._id, c);
      let l = wo.get(c.work_order_id);
      if (!l) wo.set(c.work_order_id, (l = []));
      l.push(c);
    }
    Object.assign(kartIdx, { dizi: a, uzunluk: a.length, son: sonId(a), id, wo });
    return kartIdx;
  }
  function kartIndekseEkle(c) { // c dizinin sonuna yeni eklendi
    const a = col('board_card');
    if (!(kartIdx.dizi === a && kartIdx.uzunluk === a.length - 1 && a[a.length - 1] === c)) return;
    kartIdx.id.set(c._id, c);
    let l = kartIdx.wo.get(c.work_order_id);
    if (!l) kartIdx.wo.set(c.work_order_id, (l = []));
    l.push(c);
    kartIdx.uzunluk = a.length; kartIdx.son = c._id;
  }
  // İş emri indeksi: id -> iş emri, üst id -> alt iş emirleri. İş emri listesi akış tahtası dışında değişir (veriSurumu).
  const woIdx = { dizi: null, uzunluk: -1, son: null, surum: -1, id: new Map(), alt: new Map() };
  function woIndeksi() {
    const a = col('workorder');
    if (woIdx.dizi === a && woIdx.uzunluk === a.length && woIdx.son === sonId(a) && woIdx.surum === veriSurumu()) return woIdx;
    const id = new Map(), alt = new Map();
    for (const w of a) {
      if (!w) continue;
      if (w.id != null && !id.has(w.id)) id.set(w.id, w);
      id.set(w._id, w);
      if (w.parent_work_order_id) { let l = alt.get(w.parent_work_order_id); if (!l) alt.set(w.parent_work_order_id, (l = [])); l.push(w); }
    }
    Object.assign(woIdx, { dizi: a, uzunluk: a.length, son: sonId(a), surum: veriSurumu(), id, alt });
    return woIdx;
  }
  const findWo = (id) => (id == null ? null : woIndeksi().id.get(id) || null);
  const findCard = (id) => (id == null ? null : kartIndeksi().id.get(id) || null);
  const woCards = (woId) => (kartIndeksi().wo.get(woId) || []).slice();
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
    kartIndekseEkle(c);
    return c;
  }
  function touch(card) {
    card.updated_at = now();
    return card;
  }
  function removeCard(id) {
    const arr = col('board_card');
    const i = arr.indexOf(kartIndeksi().id.get(id)); // indeks geçerli; silmeden sonra yerinde güncellenir
    if (i < 0) return;
    const [c] = arr.splice(i, 1);
    kartIdx.id.delete(id);
    const l = kartIdx.wo.get(c.work_order_id);
    if (l) { const j = l.indexOf(c); if (j >= 0) l.splice(j, 1); }
    kartIdx.uzunluk = arr.length; kartIdx.son = sonId(arr);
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

  // ---------------- çok dallı ürün: parçalı kart + kilit (2026-12-08) ----------------
  // Bağlayıcı adım: alt iş emirlerinin parent_step_sequence ile bağlandığı üst iş emri adımı (ör. Mekanik Montaj).
  // - Hazır set: her alt iş emrinin SON adımında 'hazır', kilitsiz adedi / birim ihtiyaç; en küçüğü.
  //   Birim ihtiyaç = alt iş emri planlanan adedi / üst iş emri planlanan adedi (ör. vinç başına 4 caster).
  // - Bağlayıcı adıma kart oluşturmak / ileri taşımak en fazla "oluşturulabilir" kadar olur; olunca alt iş emirlerinden
  //   gereken adet en önce tamamlanan karttan başlanarak KİLİTLENİR (gerekirse kart bölünür).
  // - Kilit yalnızca üst kartın serbest bırakılmasıyla açılır: başlamamış (bekliyor) üst kart silinir ya da
  //   geldiği adıma geri taşınır. Üst kart başladıktan sonra kilit kalıcıdır.
  const SISTEM_KAYNAK = new Set(['sistem_stok', 'sistem_hedef']);
  const woAdet = (w) => num(w && (w.planned_quantity ?? w.quantity)) || 0;
  const adimSiralari = (w) => (w.steps || []).map((s) => num(s.sequence)).sort((a, b) => a - b);
  const ilkAdim = (w) => adimSiralari(w)[0] ?? 1;
  const altBagliAdim = (alt, ust) => num(alt.parent_step_sequence ?? ilkAdim(ust));
  function altIsEmirleri(wo, seq) {
    return (woIndeksi().alt.get(wo._id) || []).filter((w) => w && !w.is_deleted && w.parent_work_order_id === wo._id && (w.steps || []).length && (seq == null || altBagliAdim(w, wo) === num(seq)));
  }
  const bagliAdimlar = (wo) => [...new Set(altIsEmirleri(wo).map((a) => altBagliAdim(a, wo)))].sort((a, b) => a - b);
  const bagliAdimMi = (wo, seq) => bagliAdimlar(wo).includes(num(seq));
  const birimIhtiyac = (alt, ust) => (woAdet(alt) > 0 && woAdet(ust) > 0 ? woAdet(alt) / woAdet(ust) : 1);
  const tamamlananKart = (c, sonAdim) => num(c.step_sequence) === sonAdim && c.status === 'hazir' && !c.is_fire && !c.is_link && !c.kalite_karti;
  // tamamlanma zamanı: kilitlenirken updated_at değişir, sıra bozulmasın diye ilk değer pf_tamamlanma'da saklanır
  const tamamlanma = (c) => str(c.pf_tamamlanma || c.updated_at || c.created_at);
  const enEskiOnce = (a, b) => tamamlanma(a).localeCompare(tamamlanma(b));
  function serbestTamamlananlar(alt) {
    const son = adimSiralari(alt).slice(-1)[0];
    return woCards(alt._id).filter((c) => tamamlananKart(c, son) && !c.pf_kilit).sort(enEskiOnce);
  }
  function montajDurumu(wo, seq) {
    const altlar = altIsEmirleri(wo, seq);
    if (!altlar.length) return null;
    let set = Infinity, darbogaz = null;
    const satirlar = altlar.map((a) => {
      const per = birimIhtiyac(a, wo);
      const son = adimSiralari(a).slice(-1)[0];
      const kartlar = woCards(a._id).filter((c) => tamamlananKart(c, son));
      const hazir = kartlar.filter((c) => !c.pf_kilit).reduce((t, c) => t + num(c.quantity), 0);
      const kilitli = kartlar.filter((c) => c.pf_kilit).reduce((t, c) => t + num(c.quantity), 0);
      const s = Math.floor(hazir / per + 1e-9);
      if (s < set) { set = s; darbogaz = a; }
      return { work_order_id: a._id, work_order_no: a.work_order_no, product_code: a.product_code || '', product_name: a.product_name || a.part_name || '', birim: per, hazir, kilitli, set: s };
    });
    // üst iş emrinin bu adıma ya da sonrasına gelmiş adedi (eski kartlar dahil): bunlar için yeniden set gerekmez
    const gecen = woCards(wo._id).filter((c) => !c.is_link && c.status !== 'kapali' && (c.category || 'uretim') !== 'hazirlik' && num(c.step_sequence) >= num(seq)).reduce((t, c) => t + num(c.quantity), 0);
    const kalan = Math.max(0, woAdet(wo) - gecen);
    const hazirSet = set === Infinity ? 0 : set;
    return {
      step_sequence: num(seq),
      adim_adi: stepName(stepOf(wo, seq)) || `Adım ${num(seq)}`,
      alt_sayisi: altlar.length,
      hazir_set: hazirSet,
      kalan,
      olusturulabilir: Math.min(hazirSet, kalan),
      darbogaz: darbogaz ? { work_order_id: darbogaz._id, work_order_no: darbogaz.work_order_no, product_code: darbogaz.product_code || '' } : null,
      altlar: satirlar,
    };
  }
  function montajOzeti(wo) {
    const o = {};
    for (const s of bagliAdimlar(wo)) o[s] = montajDurumu(wo, s);
    return o;
  }
  const montajBasladiMi = (c) => !!(c.pf_montaj && (c.pf_montaj.basladi || c.status !== 'bekliyor' || num(c.step_sequence) !== num(c.pf_montaj.step_sequence)));
  // Alt iş emirlerinden qty set kilitler; değişen alt kartlar iş emrine göre döner
  function montajKilitle(wo, seq, qty, ustKart) {
    const kilitler = [], degisen = new Map();
    const ekle = (woId, tur, c) => { if (!degisen.has(woId)) degisen.set(woId, { created: [], updated: [] }); degisen.get(woId)[tur].push(c); };
    for (const alt of altIsEmirleri(wo, seq)) {
      let gerek = Math.ceil(qty * birimIhtiyac(alt, wo) - 1e-9);
      for (const c of serbestTamamlananlar(alt)) {
        if (gerek <= 0) break;
        const al = Math.min(num(c.quantity), gerek);
        if (al < num(c.quantity)) {
          // kalan kısım ayrı, kilitsiz kart olarak kalır
          const kalanKart = newCard(alt, null, {
            step_sequence: c.step_sequence, quantity: num(c.quantity) - al, status: c.status, machine_id: c.machine_id, operator_id: c.operator_id,
            notes: c.notes, created_source: 'montaj_bolme', source_card_id: c._id, source_step_sequence: c.step_sequence, parti_ids: c.parti_ids,
          });
          kalanKart.pf_tamamlanma = tamamlanma(c); // tamamlanma sırası korunur
          c.quantity = al;
          ekle(alt._id, 'created', kalanKart);
        }
        c.pf_tamamlanma = tamamlanma(c);
        c.pf_kilit = { ust_kart_id: ustKart._id, ust_work_order_id: wo._id, ust_work_order_no: wo.work_order_no, ust_step_sequence: num(seq), tarih: now() };
        touch(c);
        ekle(alt._id, 'updated', c);
        kilitler.push({ work_order_id: alt._id, work_order_no: alt.work_order_no, card_id: c._id, adet: al, adim: num(seq) });
        gerek -= al;
      }
    }
    return { kilitler, degisen };
  }
  function montajKilitAc(ustKart) {
    const degisen = new Map();
    for (const k of (ustKart.pf_montaj && ustKart.pf_montaj.kilitler) || []) {
      const c = findCard(k.card_id);
      if (!c || !c.pf_kilit || c.pf_kilit.ust_kart_id !== ustKart._id) continue;
      delete c.pf_kilit;
      touch(c);
      if (!degisen.has(c.work_order_id)) degisen.set(c.work_order_id, { created: [], updated: [] });
      degisen.get(c.work_order_id).updated.push(c);
    }
    return degisen;
  }
  // ---------------- montaj payı (2026-12-09) ----------------
  // Kilitli alt parçalar montaj kartının ADEDİNE bağlıdır: kart bölünür, kısmen tamamlanır, fire verilir, kaliteye gider
  // ya da birleşirse kilitler adetle orantılı olarak yeni kartlara geçer. "Demonte et" = kartın taşıdığı kilitlerin hepsi açılır.
  const montajKilitleri = (c) => (c && c.pf_montaj && Array.isArray(c.pf_montaj.kilitler) ? c.pf_montaj.kilitler : []);
  const kilitAdimi = (k, c) => num(k.adim != null ? k.adim : c && c.pf_montaj && c.pf_montaj.step_sequence);
  function altToplamlari(ust) {
    const t = {};
    for (const k of montajKilitleri(ust)) {
      const c = findCard(k.card_id);
      if (c && c.pf_kilit && c.pf_kilit.ust_kart_id === ust._id) t[k.work_order_id] = (t[k.work_order_id] || 0) + num(c.quantity);
    }
    return t;
  }
  // montaj kartı yalnız alt iş emri olan (üst) iş emirlerinde bulunur: bütün kartlar yerine yalnız onlar taranır
  function montajAnlik() {
    const m = new Map();
    const ki = kartIndeksi();
    for (const ustId of woIndeksi().alt.keys()) {
      for (const c of ki.wo.get(ustId) || []) if (c && c.pf_montaj) m.set(c._id, { card: c, qty: num(c.quantity), kilitler: c.pf_montaj.kilitler, toplam: altToplamlari(c) });
    }
    return m;
  }
  const degisenEkle = (degisen, c, tur = 'updated') => {
    if (!degisen.has(c.work_order_id)) degisen.set(c.work_order_id, { created: [], updated: [] });
    const d = degisen.get(c.work_order_id);
    if (!d[tur].includes(c)) d[tur].push(c);
  };
  function montajHazirla(hedef, kaynak) {
    if (!hedef.pf_montaj || (kaynak && hedef.pf_montaj.kilitler === kaynak.pf_montaj.kilitler)) {
      const k = (kaynak && kaynak.pf_montaj) || {};
      hedef.pf_montaj = { step_sequence: k.step_sequence, adet: num(hedef.quantity), kilitler: [], basladi: true, tarih: now(),
        olusturma: k.olusturma || 'olustur', kaynak_step: k.kaynak_step ?? null };
    }
    return hedef.pf_montaj;
  }
  // kaynak üst karttan hedef üst karta, alt iş emri başına `istek[woId]` adet kilitli parça aktarır (gerekirse alt kart bölünür)
  function kilitAktar(kaynak, hedef, istek, degisen) {
    const hm = montajHazirla(hedef, kaynak);
    for (const [altId, adet] of Object.entries(istek)) {
      let gerek = adet;
      const alt = findWo(altId);
      const kayitlar = montajKilitleri(kaynak);
      for (let i = kayitlar.length - 1; i >= 0 && gerek > 0; i--) {
        const k = kayitlar[i];
        if (k.work_order_id !== altId) continue;
        const c = findCard(k.card_id);
        if (!c || !c.pf_kilit || c.pf_kilit.ust_kart_id !== kaynak._id) { kayitlar.splice(i, 1); continue; }
        const al = Math.min(num(c.quantity), gerek);
        if (al < num(c.quantity) && alt) {
          const parca = newCard(alt, null, {
            step_sequence: c.step_sequence, quantity: al, status: c.status, machine_id: c.machine_id, operator_id: c.operator_id,
            notes: c.notes, created_source: 'montaj_bolme', source_card_id: c._id, source_step_sequence: c.step_sequence, parti_ids: c.parti_ids,
          });
          parca.pf_tamamlanma = tamamlanma(c);
          parca.pf_kilit = { ...c.pf_kilit, ust_kart_id: hedef._id, tarih: now() };
          c.quantity = num(c.quantity) - al;
          k.adet = c.quantity;
          touch(c);
          degisenEkle(degisen, c);
          degisenEkle(degisen, parca, 'created');
          hm.kilitler.push({ ...k, card_id: parca._id, adet: al });
        } else {
          c.pf_kilit = { ...c.pf_kilit, ust_kart_id: hedef._id };
          touch(c);
          degisenEkle(degisen, c);
          kayitlar.splice(i, 1);
          hm.kilitler.push({ ...k, adet: num(c.quantity) });
        }
        gerek -= al;
      }
    }
  }
  // kartın kilitlerini açar; `filtre` verilirse yalnız ona uyan kayıtlar
  function kilitleriAc(ust, degisen, filtre) {
    const kayitlar = montajKilitleri(ust);
    for (let i = kayitlar.length - 1; i >= 0; i--) {
      const k = kayitlar[i];
      if (filtre && !filtre(k)) continue;
      const c = findCard(k.card_id);
      if (c && c.pf_kilit && c.pf_kilit.ust_kart_id === ust._id) {
        delete c.pf_kilit;
        touch(c);
        degisenEkle(degisen, c);
      }
      kayitlar.splice(i, 1);
    }
  }
  // Bir board / kalite işleminden sonra montaj kartlarının kilitlerini kartlarla eşitler
  function montajUzlastir(anlik, action, p) {
    if (!anlik.size) return; // işlem öncesi montaj kartı yoksa uzlaştırılacak pay da yok
    const degisen = new Map(), ustDegisen = new Set();
    // yalnız montaj kartı olan iş emirlerinin kartları (bölme / kısmi tamamlama / fire aynı iş emrinde kart açar)
    const ki = kartIndeksi();
    const simdi = [];
    for (const woId of new Set([...anlik.values()].map((a) => a.card.work_order_id))) for (const c of ki.wo.get(woId) || []) simdi.push(c);
    const varOlan = new Set(simdi.map((c) => c._id));
    const kaynagaGore = new Map(); // kaynak id -> türeyen yeni kartlar
    for (const c of simdi) {
      if (anlik.has(c._id)) continue;
      let kaynak = null;
      if (c.pf_montaj) {
        for (const a of anlik.values()) if (a.kilitler === c.pf_montaj.kilitler) { kaynak = a.card; break; }
        if (!kaynak) continue; // bu işlemde yeni kilitlenmiş (montajOnce) kart
        delete c.pf_montaj; // kopyalanmış nesne: pay aşağıda ayrı aktarılır
      }
      if (!kaynak && c.source_card_id && anlik.has(c.source_card_id)) kaynak = anlik.get(c.source_card_id).card;
      if (!kaynak) continue;
      const a = anlik.get(kaynak._id);
      const istek = {};
      for (const [altId, t] of Object.entries(a.toplam)) istek[altId] = a.qty > 0 ? Math.round((t * num(c.quantity)) / a.qty) : 0;
      kilitAktar(kaynak, c, istek, degisen);
      if (!kaynagaGore.has(kaynak._id)) kaynagaGore.set(kaynak._id, []);
      kaynagaGore.get(kaynak._id).push(c);
      ustDegisen.add(c); ustDegisen.add(kaynak);
    }
    for (const a of anlik.values()) {
      const c = a.card;
      if (varOlan.has(c._id)) continue;
      // kart kalktı: birleştirmede hedefe geçer; kalan pay türeyen karta; hiçbiri yoksa (silme) = demonte
      const hedef = action === 'card_merge' && p.target_card_id && p.target_card_id !== c._id ? findCard(p.target_card_id)
        : (kaynagaGore.get(c._id) || []).filter((x) => !x.is_fire).sort((x, y) => num(y.quantity) - num(x.quantity))[0] || (kaynagaGore.get(c._id) || [])[0];
      if (hedef) { kilitAktar(c, hedef, altToplamlari(c), degisen); ustDegisen.add(hedef); }
      else kilitleriAc(c, degisen);
    }
    // montaj adımının gerisine dönen kart (geri taşıma / demonte) o adımın kilitlerini bırakır
    for (const c of simdi) {
      if (!c.pf_montaj) continue;
      if (!c.kalite_karti && montajKilitleri(c).some((k) => kilitAdimi(k, c) > num(c.step_sequence))) {
        kilitleriAc(c, degisen, (k) => kilitAdimi(k, c) > num(c.step_sequence));
        ustDegisen.add(c);
      }
      if (!montajKilitleri(c).length) { delete c.pf_montaj; touch(c); ustDegisen.add(c); continue; }
      if (num(c.pf_montaj.adet) !== num(c.quantity)) { c.pf_montaj.adet = num(c.quantity); ustDegisen.add(c); }
    }
    degisenleriYay(degisen);
    const ustWo = new Map();
    for (const c of ustDegisen) if (varOlan.has(c._id)) { if (!ustWo.has(c.work_order_id)) ustWo.set(c.work_order_id, []); ustWo.get(c.work_order_id).push(c); }
    for (const [woId, kartlar] of ustWo) odayaYay(woId, { updated: kartlar });
  }

  // başka iş emri odasına (alt / üst) kart değişikliği + güncel metrikler
  function odayaYay(woId, { created = [], updated = [], deleted = [], events = [] } = {}) {
    const w = findWo(woId);
    if (!w) return;
    io.to(room(w._id)).emit('board:state_patch', { work_order_id: w._id, cards: { created, updated, deleted }, events, metrics: metricsOf(w, woCards(w._id)) });
  }
  function degisenleriYay(degisen) {
    for (const [woId, d] of degisen) odayaYay(woId, d);
  }
  // Gerçek sistemin otomatik açtığı tam adetli stok/hedef kartı bağlayıcı İLK adımda montaj kuralını delerdi:
  // başlamamış olanlar kaldırılır (yalnız bellekte; sayfa yenilenince yeniden yapılır).
  (function eskiSistemKartlariniKaldir() {
    const kaldir = new Set();
    for (const c of col('board_card')) {
      if (c.is_link || c.pf_montaj || c.status !== 'bekliyor' || !SISTEM_KAYNAK.has(c.created_source)) continue;
      const w = findWo(c.work_order_id);
      if (w && num(c.step_sequence) === ilkAdim(w) && bagliAdimMi(w, c.step_sequence)) kaldir.add(c._id);
    }
    if (kaldir.size) db.board_card = col('board_card').filter((c) => !kaldir.has(c._id));
  })();

  const kilitMesaji = (c) => `Bu kart ${c.pf_kilit.ust_work_order_no || 'üst iş emri'} montajında kullanıldı ve kilitli. Kilidi açmak için üst iş emrindeki montaj kartını demonte edin.`;
  const KILITLI_YASAK = new Set(['card_move', 'card_reorder', 'card_status_toggle', 'card_edit', 'card_delete', 'fire_add', 'card_partial_complete', 'card_split', 'card_merge', 'quality_check']);
  const ilgiliKartlar = (p) => [p.card_id, p.source_card_id, p.target_card_id, ...(Array.isArray(p.source_card_ids) ? p.source_card_ids : [])].filter(Boolean).map(findCard).filter(Boolean);
  // handleBoard'dan ÖNCE: kurala aykırıysa hata döner; işlem sonrası yapılacakları `sonra` içine koyar
  const MONTAJ_ISLEMLERI = new Set([...KILITLI_YASAK, 'card_create']);
  function montajOnce(action, p, sonra, user) {
    if (!MONTAJ_ISLEMLERI.has(action)) return null;
    const kartlar = ilgiliKartlar(p);
    const kilitli = kartlar.find((c) => c.pf_kilit);
    if (kilitli) return fail(kilitMesaji(kilitli));
    const bekleyenMontaj = kartlar.find((c) => c.pf_montaj && !montajBasladiMi(c));
    // montaj kartından parça bitirmek / fire / kaliteye göndermek = montaj başladı (kilit kalıcı)
    if (bekleyenMontaj && (action === 'card_partial_complete' || action === 'fire_add' || action === 'quality_check')) {
      sonra.push(() => { if (bekleyenMontaj.pf_montaj) bekleyenMontaj.pf_montaj.basladi = true; });
    }
    // birleştirme: montaj kartı yalnız montaj kartıyla birleşir (kilit payı adede bağlı kalsın)
    if (action === 'card_merge' && kartlar.length > 1 && kartlar.some((c) => c.pf_montaj) && kartlar.some((c) => !c.pf_montaj)) return fail('Montaj kartı yalnız başka bir montaj kartıyla birleştirilebilir.');
    const montajKart = kartlar.find((c) => c.pf_montaj);
    if (montajKart && action === 'card_edit' && p.quantity != null && num(p.quantity) !== num(montajKart.quantity)) return fail('Montaj kartının adedi değiştirilemez. Demonte edip yeni adetle oluşturun ya da kartı bölün.');

    // bağlayıcı adıma giriş: oluşturma ya da ileri taşıma
    let wo = null, hedef = null, adet = 0, kart = null, kaynakAdim = null;
    if (action === 'card_create') {
      if ((p.category || 'uretim') !== 'uretim' || p.is_fire || p.kalite_karti) return null; // hazırlık vb. kartlar set istemez
      wo = findWo(p.work_order_id || p.wo_id); hedef = num(p.step_sequence); adet = num(p.quantity);
    } else if (action === 'card_move' || action === 'card_reorder' || action === 'card_split') {
      kart = findCard(p.card_id);
      if (!kart) return null;
      wo = findWo(kart.work_order_id);
      const t = p.target_step_sequence;
      hedef = t != null ? num(t) : num(kart.step_sequence);
      kaynakAdim = num(kart.step_sequence);
      adet = action === 'card_split' ? num(p.split_qty) : num(kart.quantity);
      // geri taşıma (demonte) montajUzlastir'da: montaj adımının gerisine giden kart o adımın kilitlerini bırakır
      if (hedef <= kaynakAdim) return null; // aynı adım ya da geri dönüş: yeni set gerekmez
      if (kart.is_link || kart.is_fire || kart.kalite_karti || (kart.category || 'uretim') === 'hazirlik') return null;
    } else return null;
    if (!wo || !(adet > 0) || !bagliAdimMi(wo, hedef)) return null;
    const d = montajDurumu(wo, hedef);
    if (adet > d.olusturulabilir) {
      const neden = d.hazir_set <= 0
        ? `Alt iş emirlerinden montaja hazır set yok${d.darbogaz ? ` (eksik: ${d.darbogaz.work_order_no})` : ''}.`
        : d.kalan <= 0 ? 'Bu iş emrinin bütün adedi bu adıma ulaştı.'
        : `En fazla ${d.olusturulabilir} adet oluşturulabilir.`;
      return fail(`${stepLabel(wo, hedef)}: ${neden} İstenen: ${adet}.${kart && action !== 'card_split' && d.olusturulabilir > 0 ? ' Kartı bölüp hazır kadarını taşıyabilirsiniz.' : ''}`);
    }
    sonra.push((out) => {
      const yeni = action === 'card_create' ? out && out.card : action === 'card_split' ? out && out.new_card : kart;
      if (!yeni || !out || out.success === false) return;
      const { kilitler, degisen } = montajKilitle(wo, hedef, adet, yeni);
      if (yeni.pf_montaj && Array.isArray(yeni.pf_montaj.kilitler)) {
        // zaten montaj kartı (ör. bir montajdan sonraki ikinci bağlayıcı adıma geçiyor): kilitler eklenir
        yeni.pf_montaj.kilitler.push(...kilitler);
        yeni.pf_montaj.adet = num(yeni.quantity);
      } else {
        yeni.pf_montaj = {
          step_sequence: hedef, adet, kilitler, basladi: false, tarih: now(),
          olusturma: action === 'card_create' ? 'olustur' : 'tasima', kaynak_step: action === 'card_create' ? null : kaynakAdim,
        };
      }
      touch(yeni);
      if (out.event && out.event.payload) out.event.payload.montaj_kilit = kilitler.length;
      degisenleriYay(degisen);
      odayaYay(wo._id, { updated: [yeni] });
    });
    return null;
  }
  // handleBoard'dan SONRA: başlamamış montaj kartının silinmesi = serbest bırakma; başlayan montaj kalıcı olur
  function montajSonra(action, p, out, silinen, user) {
    if (!MONTAJ_ISLEMLERI.has(action)) return;
    const woId = (out && (out.card?.work_order_id || out.new_card?.work_order_id)) || (silinen && silinen.work_order_id) || p.work_order_id || p.wo_id || findCard(p.card_id || p.source_card_id || p.target_card_id)?.work_order_id;
    const wo = woId && findWo(woId);
    if (!wo) return;
    for (const c of woCards(wo._id)) if (c.pf_montaj && !c.pf_montaj.basladi && montajBasladiMi(c)) c.pf_montaj.basladi = true;
    // alt iş emrindeki değişiklik üst iş emrinin hazır set sayısını değiştirir
    if (wo.parent_work_order_id) odayaYay(wo.parent_work_order_id);
  }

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
      pf_montaj: m.pf_montaj,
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
      pf_montaj: montajOzeti(wo),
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

  // Bir board işlemi: çok dallı ürün kuralı (montajOnce) -> işlem -> kilit uzlaştırma (montajUzlastir) -> montajSonra
  function boardIslem(action, p, socket, user) {
    p = p || {};
    const sonra = [];
    const engel = montajOnce(action, p, sonra, user);
    if (engel) return engel;
    const silinen = action === 'card_delete' ? findCard(p.card_id) : null;
    const anlik = montajAnlik();
    const out = handleBoard(action, p, socket, user);
    if (out && out.success !== false) {
      try { montajUzlastir(anlik, action, p); } catch (e) { console.error('[MONTAJ]', action, e); }
      for (const f of sonra) f(out);
      // handleBoard metrikleri kilit uzlaştırmasından ÖNCE yayınladı: montaj kartı olan iş emrine güncel "oluşturulabilir"
      for (const woId of new Set([...anlik.values()].map((a) => a.card.work_order_id))) odayaYay(woId);
    }
    montajSonra(action, p, out, silinen, user);
    return out;
  }
  const OLCULEN = new Set(['card_create', 'card_move', 'card_reorder', 'card_split', 'card_merge', 'card_delete', 'card_status_toggle', 'card_partial_complete', 'fire_add', 'montaj_demonte']);

  // ---------------- demonte (2026-12-09): board:montaj_demonte { card_id, adet } ----------------
  // Montaj kartından `adet` kadarını söker; o adede düşen kilitli alt parçalar serbest kalır.
  // - adet = kartın tamamı: kart montajdan önceki adımdan geldiyse (kaynak_step) o adıma döner, yoksa silinir (eski davranış).
  // - kısmi: kart önce bölünür (card_split; montajUzlastir kilitleri adetle orantılı ayırır), ayrılan parça yukarıdaki gibi
  //   demonte edilir; kalan kartın kilitleri yerinde kalır. İkinci adım başarısız olursa bölme geri alınır (birleştirme).
  const demonteGeriAdim = (c) => {
    const m = c.pf_montaj || {};
    return m.kaynak_step != null && num(m.kaynak_step) < num(c.step_sequence) ? num(m.kaynak_step) : null;
  };
  function demonteKontrol(p) {
    const c = findCard(p && p.card_id);
    if (!c) return { err: fail('Kart bulunamadı') };
    if (!c.pf_montaj || !montajKilitleri(c).length) return { err: fail('Bu kart montaj kartı değil') };
    if (c.pf_kilit) return { err: fail(kilitMesaji(c)) };
    if (c.is_fire || c.kalite_karti) return { err: fail('Fire ya da kalitedeki montaj kartı demonte edilemez') };
    const qty = num(c.quantity), adet = p.adet == null ? qty : Number(p.adet);
    if (!Number.isInteger(adet) || adet < 1 || adet > qty) return { err: fail(`Demonte adedi 1 ile ${qty} arasında tam sayı olmalı`) };
    return { c, qty, adet };
  }
  // alt iş emri başına serbest kalacak parça: kartın tamamında hepsi, kısmi bölmede montajUzlastir ile aynı orantı
  function montajDemonteOnizle(p) {
    const { c, qty, adet, err } = demonteKontrol(p);
    if (err) return err;
    const toplam = altToplamlari(c);
    const altlar = Object.entries(toplam).map(([woId, t]) => {
      const w = findWo(woId);
      return { work_order_id: woId, work_order_no: w ? w.work_order_no : '', product_code: w ? w.product_code || '' : '', product_name: w ? w.product_name || w.part_name || '' : '',
        kilitli: t, serbest: adet === qty ? t : Math.round((t * adet) / qty) };
    });
    const geri = demonteGeriAdim(c);
    const wo = findWo(c.work_order_id);
    return { success: true, card_id: c._id, quantity: qty, adet, altlar, geri_adim: geri, geri_adim_adi: geri != null && wo ? stepLabel(wo, geri) : null };
  }
  function montajDemonte(p, socket, user) {
    const { c, qty, adet, err } = demonteKontrol(p);
    if (err) return err;
    const onizleme = montajDemonteOnizle(p);
    const tamaminiSok = (kart) => {
      const geri = demonteGeriAdim(kart);
      return geri != null
        ? boardIslem('card_move', { card_id: kart._id, target_step_sequence: geri, divergence_explanation: 'Demonte edildi' }, socket, user)
        : boardIslem('card_delete', { card_id: kart._id }, socket, user);
    };
    if (adet === qty) {
      const out = tamaminiSok(c);
      return out && out.success === false ? out : { success: true, card_id: c._id, kalan_kart: null, demonte_adet: adet, serbest: onizleme.altlar };
    }
    const bol = boardIslem('card_split', { card_id: c._id, split_qty: adet }, socket, user);
    if (!bol || bol.success === false || !bol.new_card) return bol || fail('Kart bölünemedi');
    const ayrilan = bol.new_card;
    const out = tamaminiSok(ayrilan);
    if (out && out.success === false) {
      // yarıda kalmasın: ayrılan parça kalan karta geri birleştirilir (kilit payı da geri döner)
      boardIslem('card_merge', { target_card_id: c._id, source_card_ids: [ayrilan._id] }, socket, user);
      return out;
    }
    return { success: true, card_id: c._id, kalan_kart: findCard(c._id), demonte_adet: adet, serbest: onizleme.altlar };
  }

  // test-sunucu.js'deki genel işleyiciden ÖNCE çağrılır; ilgilenmediği olay için undefined döner
  return {
    montajDemonteOnizle,
    // Üretim Holleri ekranı (workorder:get_by_hall) için doğru biçimli hol -> tezgah listesi
    hallMachines: () => hallData().hall_machines,
    handle(event, payload, socket, user) {
      const [res, action] = event.split(':');
      // kişi etiketi = karta en son işlem yapan (broadcast() içinde uygulanır); sıralama ve elle kişi seçimi hariç
      const p = payload || {};
      islemYapan = (res === 'board' && (action === 'card_reorder' || (action === 'card_edit' && p.operator_id !== undefined))) ? null : user || null;
      try {
        if (res === 'board') {
          const t0 = performance.now();
          const out = action === 'montaj_demonte' ? montajDemonte(p, socket, user) : boardIslem(action, p, socket, user);
          if (OLCULEN.has(action)) console.log(`[PF ölçüm] board:${action} ${(performance.now() - t0).toFixed(1)} ms (sunucu)${out && out.success === false ? ' · hata: ' + out.error : ''}`);
          return out;
        }
        if (res === 'inspection' && INSPECTION_ACTIONS.has(action)) {
          const anlik = montajAnlik();
          const out = handleInspection(action, p, socket, user);
          try { montajUzlastir(anlik, action, p); } catch (e) { console.error('[MONTAJ]', action, e); }
          return out;
        }
        return undefined;
      } finally {
        islemYapan = null;
      }
    },
    onDisconnect,
  };
};

 return module.exports; })();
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
