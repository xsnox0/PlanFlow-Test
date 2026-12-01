/*
 * Uzak erişim kapısı — "dar mod" (internet tüneli için)
 * ------------------------------------------------------------
 * Kullanıcı isteği (2026-11-29): şifre ve giriş ekranı olmasın; tünelden yalnızca
 * test iş emrinin Akış Tahtası ve kalite ekranı açılsın.
 *
 * - Yalnızca bu bilgisayarda (127.0.0.1:8090, UZAK_PORT) dinler; dışarıya cloudflared tüneli bağlanır (UZAK-ERISIM.bat).
 * - Şifre YOK. Güvenlik, sunucunun bu kapıdan gelenlere yalnızca iki ekranın verisini vermesine dayanır:
 *     * Sayfalar: /akis-tahtasi/<is_emri> ve /inspection. Diğer her adres Akış Tahtası'na yönlenir.
 *     * REST: yalnızca GET /api/files/download/* (fotoğraflar). /test/* (Veri Çek) ve diğer /api/* kapalı.
 *     * Socket: izinli olaylar engel() içinde; Akış Tahtası olayları yalnızca test iş emri için.
 *       Kullanıcı listesinden e-posta vb. çıkarılır, iş emri listesi test iş emrine indirilir, bildirimler boş döner.
 * - Giriş ekranı yok: sayfaya "Uzak Kullanıcı" oturumu önceden yazılır (persist:root).
 * - Uygulamada menü/üst çubuk gizlenir, yönlendirici yalnızca iki ekrana izin verir (window.__pfDar, yamalar/dar-mod.js).
 * - Hız: paket ve diğer dosyalar bir kez gzip'lenip bellekte tutulur, tarayıcıya uzun süre önbellek izni verilir.
 * - Kapıdan geçen API istekleri "x-pf-uzak: 1" başlığıyla işaretlenir (dışarıdan gelen aynı başlık silinir).
 *
 * Ayar: test-sunucu/uzak-ayar.json  { "is_emri": "<iş emri _id>" }  (yoksa varsayılan WO-2026-10161)
 */
const http = require('http');
const net = require('net');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const VARSAYILAN_WO = '6afc32eb9256fffc3c63ce3b'; // WO-2026-10161 (testparca, Sistem Test Holü)
const ISARET = 'x-pf-uzak';

module.exports = function uzakKapi({ API_PORT, WEB_PORT, col, save, now, makeToken, asTestUser, ADMIN_ROLE }) {
  let ayar = {};
  try { ayar = JSON.parse(fs.readFileSync(path.join(__dirname, 'uzak-ayar.json'), 'utf8')); } catch {}
  const WO = String(ayar.is_emri || VARSAYILAN_WO);
  const PORT = Number(process.env.UZAK_PORT) || 8090;
  const ANA = `/akis-tahtasi/${WO}`;
  const sayfaIzinli = (yol) => yol === ANA || /^\/inspection(\/|$)/.test(yol);

  // ---------- uzak kullanıcı ----------
  function kullanici() {
    const users = col('user');
    let u = users.find((x) => x._id === 'user_uzak');
    if (!u) {
      u = { _id: 'user_uzak', id: 'user_uzak', name: 'Uzak Kullanıcı', full_name: 'Uzak Kullanıcı', first_name: 'Uzak', last_name: 'Kullanıcı',
        email: 'uzak@test.local', username: 'uzak', is_admin: true, is_active: true, role: ADMIN_ROLE, created_at: now() };
      users.push(u);
      save();
    }
    return asTestUser(u);
  }

  // ---------- socket kısıtları ----------
  const darMi = (socket) => socket.handshake?.headers?.[ISARET] === '1';
  const IZINLI = new Set([
    'machine:get_all', 'hall:get_all', 'workorder:get_all', 'user:get_all',
    'order:get_all', 'shipment:get_all', 'purchase:get_all', // kalite ekranının sekmeleri
    'notification:get_all', 'notification:join', 'activity:log_view',
  ]);
  const kartWo = (id) => { const c = col('board_card').find((x) => x._id === id); return c ? String(c.work_order_id) : null; };
  function boardIzinli(p) {
    p = p || {};
    const wos = [p.work_order_id, p.wo_id].filter(Boolean).map(String);
    const kartlar = [p.card_id, p.source_card_id, p.target_card_id, ...(Array.isArray(p.source_card_ids) ? p.source_card_ids : [])].filter(Boolean);
    for (const k of kartlar) wos.push(kartWo(k));
    return wos.length > 0 && wos.every((w) => w === WO);
  }
  const RED = { success: false, error: 'Bu bağlantıyla yalnızca test iş emri açık' };
  // test iş emrinin numarası ve siparişi (muayene/sipariş süzmek için)
  const testWo = () => col('workorder').find((w) => String(w._id) === WO) || {};
  // kayıt test iş emrine mi ait?
  const testinMi = (x) => {
    if (!x || typeof x !== 'object') return false;
    const no = testWo().work_order_no;
    return String(x.work_order_id || x.work_order?._id || x.wo_id || '') === WO || (!!no && x.work_order_no === no);
  };
  // muayene işlemleri (claim/approve/...) yalnızca test iş emrinin muayenesinde
  function muayeneIzinli(p) {
    p = p || {};
    const id = p.inspection_id || p._id || p.id;
    if (!id) return /:get_/.test(String(p.__olay || '')); // kimliksiz: yalnızca okuma (liste çıktısı süzülür)
    const ins = col('inspection').find((i) => String(i._id) === String(id));
    return !!ins && testinMi(ins);
  }
  function engel(event, p) {
    if (event.startsWith('auth:') || IZINLI.has(event)) return null;
    if (event.startsWith('inspection:')) return muayeneIzinli({ ...(p || {}), __olay: event }) ? null : RED;
    if (event.startsWith('quality_control:get_')) return null; // okuma; çıktı süzülür (test iş emrine ait yoksa boş)
    if (event.startsWith('board:')) return boardIzinli(p) ? null : RED;
    return RED;
  }
  const KULLANICI_ALAN = ['_id', 'id', 'name', 'full_name', 'first_name', 'last_name', 'username', 'role', 'is_active', 'department', 'department_id'];
  // cevaptaki tüm listeleri süz; sayı alanlarını da düzelt
  function diziler(out, fn) {
    if (!out || typeof out !== 'object') return out;
    let uzunluk = null;
    for (const k of Object.keys(out)) if (Array.isArray(out[k])) { out[k] = fn(out[k]); uzunluk = out[k].length; }
    if (uzunluk !== null) {
      if (typeof out.total === 'number') out.total = uzunluk;
      if (typeof out.count === 'number') out.count = uzunluk;
      if (out.pagination && typeof out.pagination === 'object') out.pagination = { ...out.pagination, total: uzunluk, totalPages: 1, pages: 1 };
    }
    return out;
  }
  function suz(event, out) {
    if (!out || out.success === false) return out;
    if (event === 'workorder:get_all') return diziler({ ...out }, (a) => a.filter((w) => w && String(w._id || w.id) === WO));
    if (event === 'user:get_all') return diziler({ ...out }, (a) => a.map((u) => (u && typeof u === 'object' ? Object.fromEntries(KULLANICI_ALAN.filter((k) => k in u).map((k) => [k, u[k]])) : u)));
    if (event === 'notification:get_all') return diziler({ ...out }, () => []);
    // siparişler: yalnızca test iş emrinin siparişi
    if (event === 'order:get_all') return diziler({ ...out }, (a) => a.filter((o) => o && String(o._id) === String(testWo().order_id || '-')));
    // sevkiyat / satın alma: test iş emrine ait olanlar (genelde boş)
    if (event === 'shipment:get_all' || event === 'purchase:get_all') return diziler({ ...out }, (a) => a.filter(testinMi));
    // kalite: yalnızca test iş emrinin muayeneleri / kalite kayıtları
    if (event.startsWith('inspection:') || event.startsWith('quality_control:')) return diziler({ ...out }, (a) => a.filter(testinMi));
    return out;
  }

  // ---------- sayfa: oturum + dar mod betiği ----------
  function ekBetik() {
    const u = kullanici();
    const kok = {
      user: JSON.stringify(u),
      access_token: JSON.stringify(makeToken(u)),
      refresh_token: JSON.stringify(makeToken(u, 'refresh')),
      isAuthenticated: 'true',
      _persist: JSON.stringify({ version: -1, rehydrated: true }),
    };
    const veri = JSON.stringify({ kok, wo: WO, ana: ANA }).replace(/</g, '\\u003c');
    return `<script>(function(){var d=${veri};
window.__pfDar={wo:d.wo,ana:d.ana,izinli:function(y){y=String(y||'').split('?')[0];return y===d.ana||/^\\/inspection(\\/|$)/.test(y)}};
try{var p=JSON.parse(localStorage.getItem('persist:root')||'null');if(!p||p.isAuthenticated!=='true'||String(p.user||'').indexOf('user_uzak')<0)localStorage.setItem('persist:root',JSON.stringify(d.kok))}catch(e){}
document.addEventListener('DOMContentLoaded',function(){var b=document.createElement('div');b.setAttribute('style','position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:2147483000;display:flex;gap:4px;padding:4px;background:#0f172a;border-radius:999px;box-shadow:0 6px 20px rgba(0,0,0,.25);font:600 13px system-ui,sans-serif');
[['Akış Tahtası',d.ana],['Kalite','/inspection']].forEach(function(x){var a=document.createElement('a');a.href=x[1];a.textContent=x[0];var on=location.pathname===x[1]||(x[1]==='/inspection'&&location.pathname.indexOf('/inspection')===0);a.setAttribute('style','color:'+(on?'#0f172a':'#e2e8f0')+';background:'+(on?'#fff':'transparent')+';text-decoration:none;padding:7px 16px;border-radius:999px');b.appendChild(a)});document.body.appendChild(b)})})();</script>`;
  }

  // ---------- dosyalar: gzip + önbellek ----------
  const SIKISTIR = /^(text\/|application\/(javascript|json|xml)|image\/svg)/;
  const onbellek = new Map(); // url -> { durum, basliklar, govde }
  function icGetir(port, req, basliklar) {
    return new Promise((ok, hata) => {
      const r = http.request({ host: '127.0.0.1', port, method: 'GET', path: req.url, headers: basliklar }, (res) => {
        const parcalar = [];
        res.on('data', (c) => parcalar.push(c));
        res.on('end', () => ok({ durum: res.statusCode, basliklar: res.headers, govde: Buffer.concat(parcalar) }));
      });
      r.on('error', hata);
      r.end();
    });
  }
  async function dosya(req, res) {
    const gzipOlur = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const anahtar = req.url + (gzipOlur ? '#gz' : '');
    let k = onbellek.get(anahtar);
    if (!k) {
      const h = { ...req.headers };
      delete h['accept-encoding']; delete h['if-none-match']; delete h['if-modified-since']; delete h[ISARET];
      const g = await icGetir(WEB_PORT, req, h);
      const basliklar = { 'content-type': g.basliklar['content-type'] || 'application/octet-stream' };
      let govde = g.govde;
      if (g.durum === 200 && gzipOlur && SIKISTIR.test(basliklar['content-type']) && govde.length > 1024) {
        govde = zlib.gzipSync(govde, { level: 6 });
        basliklar['content-encoding'] = 'gzip';
        basliklar.vary = 'Accept-Encoding';
      }
      // paket ve sürümlü dosyalar değişmez (?v= / hash'li ad): uzun önbellek
      basliklar['cache-control'] = g.durum !== 200 ? 'no-store'
        : (/[?&]v=/.test(req.url) || req.url.startsWith('/_expo/')) ? 'public, max-age=31536000, immutable' : 'public, max-age=86400';
      k = { durum: g.durum, basliklar, govde };
      if (g.durum === 200 && onbellek.size < 500) onbellek.set(anahtar, k);
    }
    res.writeHead(k.durum, { ...k.basliklar, 'content-length': k.govde.length });
    res.end(req.method === 'HEAD' ? undefined : k.govde);
  }
  async function sayfa(req, res) {
    const h = { ...req.headers };
    delete h['accept-encoding']; delete h['if-none-match']; delete h['if-modified-since']; delete h[ISARET];
    const g = await icGetir(WEB_PORT, { url: '/' }, h);
    let html = g.govde.toString('utf8');
    html = html.replace(/<head>/i, (m) => m + ekBetik());
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(html);
  }

  // ---------- kapı sunucusu ----------
  const API_YOL = /^\/(socket\.io|health)(\/|\?|$)/;
  const FOTO_YOL = /^\/api\/files\/download\//;
  const isaretle = (basliklar) => { const h = { ...basliklar }; delete h[ISARET]; h[ISARET] = '1'; return h; };

  const server = http.createServer(async (req, res) => {
    try {
      const yol = req.url.split('?')[0];
      if (API_YOL.test(req.url) || (FOTO_YOL.test(yol) && (req.method === 'GET' || req.method === 'HEAD'))) {
        const ic = http.request({ host: '127.0.0.1', port: API_PORT, method: req.method, path: req.url, headers: isaretle(req.headers) },
          (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
        ic.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
        return req.pipe(ic);
      }
      if (/^\/(api|test)(\/|$)/.test(yol)) {
        res.writeHead(403, { 'content-type': 'application/json' });
        return res.end('{"success":false,"error":"Bu baglantiyla kapali"}');
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
      if (path.extname(yol)) return await dosya(req, res);
      if (!sayfaIzinli(yol)) { res.writeHead(302, { Location: ANA }); return res.end(); }
      return await sayfa(req, res);
    } catch (e) {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    }
  });

  // socket.io websocket bağlantısı
  server.on('upgrade', (req, sock, bas) => {
    if (!/^\/socket\.io\//.test(req.url)) { sock.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    const ic = net.connect(API_PORT, '127.0.0.1', () => {
      const satirlar = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
      for (let i = 0; i < req.rawHeaders.length; i += 2) {
        if (req.rawHeaders[i].toLowerCase() !== ISARET) satirlar.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
      }
      satirlar.push(`${ISARET}: 1`);
      ic.write(satirlar.join('\r\n') + '\r\n\r\n');
      if (bas && bas.length) ic.write(bas);
      sock.pipe(ic).pipe(sock);
    });
    const kapat = () => { sock.destroy(); ic.destroy(); };
    ic.on('error', kapat);
    sock.on('error', kapat);
  });

  server.on('error', (e) => console.log('Uzak erişim kapısı açılamadı:', e.message));
  // UZAK_HOST: varsayılan yalnızca bu bilgisayar (tünel için). Bulutta (küçük proje, Render) 0.0.0.0 verilir.
  const HOST = process.env.UZAK_HOST || '127.0.0.1';
  server.listen(PORT, HOST, () => console.log(`Uzak erişim kapısı (dar mod, şifresiz): http://${HOST === '127.0.0.1' ? 'localhost' : HOST}:${PORT} -> ${ANA} ve /inspection`));

  // herkese yapılan yayınlardan uzak bağlantıya (oda 'uzak') yalnızca test iş emrine ait olanlar gider
  function yayinIzinli(ev, veri) {
    if (String(ev).startsWith('inspection:')) return testinMi(veri && veri.inspection);
    return testinMi(veri);
  }
  const ODA = 'uzak';
  function yayinlariSuz(io) {
    const asil = io.emit.bind(io);
    io.emit = (ev, ...args) => {
      io.except(ODA).emit(ev, ...args);
      if (yayinIzinli(ev, args[0])) io.to(ODA).emit(ev, ...args);
      return true;
    };
    return asil;
  }

  return { darMi, engel, suz, kullanici, yayinIzinli, yayinlariSuz, ODA };
};
