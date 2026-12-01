/*
 * PlanFlow -> TEST ortamı veri aktarma aracı  (SADECE OKUMA)
 * ------------------------------------------------------------
 * Gerçek PlanFlow sunucusuna senin hesabınla giriş yapar ve yalnızca
 * LİSTE OKUMA isteklerini (…:get_all, …:list) gönderir. Gelen verileri bu
 * klasördeki test-veri.json dosyasına yazar.
 *
 * Gerçek sunucuda HİÇBİR KAYIT oluşturmaz, değiştirmez veya silmez:
 *   - Gönderilebilecek olaylar aşağıdaki OKUMA_LISTESI ile sınırlıdır.
 *   - safeEmit() listede olmayan veya adı okuma kalıbına uymayan her olayı
 *     göndermeden önce durdurur.
 *   - REST tarafında yalnızca GET istekleri yapılır.
 * (Tek istisna: giriş (auth:login). Gerçek sunucu bunu oturum/aktivite
 *  kaydı olarak loglayabilir, tıpkı tarayıcıdan giriş yaptığında olduğu gibi.)
 *
 * Kullanım:   node veri-aktar.js
 *             node veri-aktar.js e-posta@firma.com
 * Sunucu adresini değiştirmek için:  set PLANFLOW_URL=http://...:5000
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { io } = require('socket.io-client');

const GERCEK_SUNUCU = process.env.PLANFLOW_URL || 'http://64.226.85.170:5000';
const DB_FILE = path.join(__dirname, 'test-veri.json');
const ZAMAN_ASIMI = 60000;

// Sadece bu olaylar gönderilir (hepsi okuma)
const OKUMA_LISTESI = [
  'role:get_all', 'user:get_all', 'department:get_all',
  'order:get_all', 'order_sheet:list', 'workorder:get_all', 'operation:get_all',
  'machine:get_all', 'hall:get_all', 'contractor:get_all', 'subcontractor:get_all',
  'supplier:get_all', 'material:get_all', 'material_density:get_all', 'shape:get_all',
  'stock:get_all', 'purchase:get_all', 'quality_control:get_all', 'inspection:get_all',
  'gauge:get_all', 'cmm:get_all', 'shipment:get_all', 'shipment:subcontractor:get_all',
  'smartquote:get_all', 'smartquote_material:get_all', 'activity_log:get_all',
  'notification:get_all',
];
// Parametresiz GET REST adresleri
const REST_GET = [
  '/api/planlama/veri', '/api/workorder-templates', '/api/cam/materials',
  '/api/rezervasyon', '/api/cam/analyses', '/api/cam/stats', '/api/ballooning/sessions', '/api/ballooning/stats', '/api/variation/stats',
];

// "Veri Çek" ekranındaki onay kutuları: kullanıcı hangi verilerin çekileceğini seçer.
// anahtar: OKUMA_LISTESI'ndeki olay adı ya da ek veri ('board', 'dosyalar', 'rest').
// gerekli: bu seçenek seçilince otomatik çekilen başka bir seçenek.
const LISTE_ADLARI = {
  'role:get_all': 'Roller', 'user:get_all': 'Kullanıcılar', 'department:get_all': 'Departmanlar',
  'order:get_all': 'Siparişler', 'order_sheet:list': 'Sipariş tabloları', 'workorder:get_all': 'İş emirleri',
  'operation:get_all': 'Operasyonlar', 'machine:get_all': 'Tezgahlar', 'hall:get_all': 'Üretim holleri',
  'contractor:get_all': 'Yükleniciler', 'subcontractor:get_all': 'Fasoncular', 'supplier:get_all': 'Tedarikçiler',
  'material:get_all': 'Malzemeler', 'material_density:get_all': 'Malzeme yoğunlukları', 'shape:get_all': 'Şekiller',
  'stock:get_all': 'Stok', 'purchase:get_all': 'Satın alma', 'quality_control:get_all': 'Kalite kontrol',
  'inspection:get_all': 'Kalite görevleri (muayene)', 'gauge:get_all': 'Ölçü aletleri', 'cmm:get_all': 'CMM',
  'shipment:get_all': 'Sevkiyatlar', 'shipment:subcontractor:get_all': 'Fason sevkiyatları',
  'smartquote:get_all': 'Teklifler', 'smartquote_material:get_all': 'Teklif malzemeleri',
  'activity_log:get_all': 'Aktivite kayıtları', 'notification:get_all': 'Bildirimler',
};
const SECENEKLER = [
  ...OKUMA_LISTESI.map((e) => ({ anahtar: e, ad: LISTE_ADLARI[e] || e, grup: 'Kayıt listeleri' })),
  { anahtar: 'board', ad: 'Akış Tahtası (kartlar, hareketler, kalite onayları)', grup: 'Ek veriler', gerekli: 'workorder:get_all' },
  { anahtar: 'dosyalar', ad: 'Fotoğraflar ve ekler', grup: 'Ek veriler' },
  { anahtar: 'rest', ad: 'Diğer ekran verileri (planlama, şablonlar, CAM, rezervasyon, ballooning)', grup: 'Ek veriler' },
];

const OKUMA_KALIBI = /:(get_all|list)$/;
// Adı get_all/list kalıbına uymayan ama yalnızca OKUYAN olaylar (arayüz de bunları ekran açılınca gönderiyor):
//   board:get          -> bir iş emrinin Akış Tahtası durumu (kartlar, hareketler, kalite onayları)
//   file:list_folders  -> Dosya Yönetimi'nde bir klasörün içeriği
// Başka hiçbir olay bu listeye eklenmeden gönderilemez.
const OKUMA_EK = new Set(['board:get', 'file:list_folders']);
const GIZLI_ALANLAR = /^(password|password_hash|hashed_password|hash|salt|refresh_tokens?|reset_token|tokens|otp|secret)$/i;
const DOSYA_DIR = path.join(__dirname, 'dosyalar');

function safeEmit(socket, event, payload) {
  const okuma = (OKUMA_LISTESI.includes(event) && OKUMA_KALIBI.test(event)) || OKUMA_EK.has(event);
  if (!okuma) {
    throw new Error(`GÜVENLİK: "${event}" okuma olayı değil, gönderilmedi.`);
  }
  socket.emit(event, payload);
}

function sor(soru, gizli = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (gizli) {
      rl._writeToOutput = (s) => {
        if (s.startsWith(soru)) rl.output.write(soru);
        else rl.output.write('*');
      };
    }
    rl.question(soru, (cevap) => { rl.close(); if (gizli) process.stdout.write('\n'); resolve(cevap.trim()); });
  });
}

function bekle(socket, event, ms = ZAMAN_ASIMI) {
  return new Promise((resolve) => {
    const t = setTimeout(() => { socket.off(event, h); resolve(null); }, ms);
    const h = (d) => { clearTimeout(t); resolve(d); };
    socket.once(event, h);
  });
}

function temizle(x) {
  if (Array.isArray(x)) return x.map(temizle);
  if (x && typeof x === 'object') {
    const o = {};
    for (const [k, v] of Object.entries(x)) if (!GIZLI_ALANLAR.test(k)) o[k] = temizle(v);
    return o;
  }
  return x;
}

function listeyiBul(cevap) {
  if (Array.isArray(cevap)) return cevap;
  if (!cevap || typeof cevap !== 'object') return null;
  // en uzun dizi alanını al (ör. orders, work_orders, requests, data)
  let best = null;
  for (const v of Object.values(cevap)) if (Array.isArray(v) && (!best || v.length > best.length)) best = v;
  if (best) return best;
  if (cevap.data && typeof cevap.data === 'object') return listeyiBul(cevap.data);
  return null;
}

/*
 * aktar(): gerçek sunucudan SADECE OKUYARAK veriyi toplar ve { db, ozet } döner; dosyaya yazmaz.
 * Hem komut satırı (aşağıda) hem de test sunucusundaki "Veri Çek" ekranı bunu kullanır.
 * Hata durumunda istisna fırlatır (process.exit yapmaz).
 */
// ---------- yardımcılar: dosya yolları ----------
const DOSYA_UZANTI = /\.[A-Za-z0-9]{1,6}$/;
// Kayıtlarda geçen dosya yollarını topla (ör. image_url: "uretim-holleri/123.png", attachments[].path)
function dosyaYollari(db) {
  const s = new Set();
  const gez = (x, k) => {
    if (typeof x === 'string') {
      if (k && /(path|image|url|file|foto|gorsel|resim|attach|ek|dosya|thumb)/i.test(k) && DOSYA_UZANTI.test(x) &&
          x.includes('/') && !/^(\/|https?:|data:|blob:)/i.test(x) && x.length < 400) s.add(x);
      return;
    }
    if (Array.isArray(x)) return x.forEach((v) => gez(v, k));
    if (x && typeof x === 'object') for (const [kk, v] of Object.entries(x)) gez(v, kk);
  };
  for (const [k, v] of Object.entries(db)) if (!k.startsWith('__')) gez(v, k);
  return s;
}
// Dosyanın yerel yolu (klasör dışına çıkmayı engeller)
function yerelYol(rel) {
  const p = path.resolve(DOSYA_DIR, rel.replace(/\\/g, '/').replace(/^\/+/, ''));
  if (!p.startsWith(path.resolve(DOSYA_DIR) + path.sep)) return null;
  return p;
}
const klasorYolu = (ust, f) => (f && (f.path || f.relative_path)) || [ust, f && f.name].filter(Boolean).join('/');

// klasorler: Dosya Yönetimi klasör ağacı ve içindeki tüm dosyalar (kullanıcı istemedi -> varsayılan kapalı)
// dosyalar : kayıtlarda geçen fotoğraf/ekler (iş emri görselleri vb.)
// listeler : okunacak kayıt listeleri (OKUMA_LISTESI'nin alt kümesi; varsayılan hepsi)
// rest     : parametresiz REST GET verileri (REST_GET)
// mevcut   : test ortamındaki mevcut veri; fotoğraf yolları bununla birlikte aranır (yalnızca bazı listeler çekilince)
async function aktar({ email, sifre, log = (s) => console.log(s), durduruldu = () => false, kartlar = true, dosyalar = true, klasorler = false,
  listeler = OKUMA_LISTESI, rest = true, mevcut = null }) {
  const dur = () => { if (durduruldu()) throw new Error('Kullanıcı durdurdu'); };
  // Akış Tahtası iş emri listesine göre okunur
  if (kartlar && !listeler.includes('workorder:get_all')) listeler = [...listeler, 'workorder:get_all'];
  let socket = null;
  let token = null;
  // bağlan + giriş yap (bağlantı koparsa uzun işlemler sırasında yeniden çağrılır)
  // bağlantı koparsa hemen vazgeçme: ilk bağlanışta 1, sonrasında 8 deneme (10, 20, 30 ... sn bekleyerek)
  async function baglan(ilk) {
    const denemeSayisi = ilk ? 1 : 8;
    for (let n = 1; ; n++) {
      try { return await baglanBirKez(ilk); } catch (e) {
        if (/Giriş başarısız/.test(e.message) && !/yanıt yok/.test(e.message)) throw e; // yanlış şifre vb. tekrar denenmez
        if (n >= denemeSayisi) throw e;
        const bek = Math.min(60, 10 * n);
        log(`  bağlanılamadı (${n}/${denemeSayisi}), ${bek} sn sonra yeniden denenecek…`);
        for (let i = 0; i < bek; i++) { dur(); await new Promise((r) => setTimeout(r, 1000)); }
      }
    }
  }
  async function baglanBirKez(ilk) {
    if (socket) { try { socket.close(); } catch {} }
    socket = io(GERCEK_SUNUCU, { transports: ['polling', 'websocket'], forceNew: true, reconnection: false, timeout: 15000 });
    const baglandi = await new Promise((r) => { socket.once('connect', () => r(true)); socket.once('connect_error', (e) => { log('Bağlanılamadı: ' + e.message); r(false); }); });
    if (!baglandi) { socket.close(); throw new Error('Gerçek sunucuya bağlanılamadı (' + GERCEK_SUNUCU + ')'); }
    socket.emit('auth:login', { email, password: sifre });
    const giris = await bekle(socket, 'auth:login_response', 20000);
    if (!giris || !giris.success) { socket.close(); throw new Error('Giriş başarısız: ' + (giris?.error || 'yanıt yok')); }
    token = giris.access_token;
    if (ilk) log('Sunucuya bağlanıldı. Giriş başarılı: ' + (giris.user?.name || giris.user?.email || ''));
    else log('  bağlantı yeniden kuruldu');
  }
  // tek okuma isteği: bağlantı kopmuşsa önce yeniden bağlan; cevap gelmezse bir kez yeniden bağlanıp tekrar dene
  // kosul: aynı adlı cevaplardan doğru olanı seçer (geç gelen eski cevaplar karışmasın)
  async function oku(event, payload, ms = 20000, kosul = () => true) {
    for (let deneme = 0; deneme < 2; deneme++) {
      dur();
      if (!socket.connected) { log('  bağlantı koptu, yeniden bağlanılıyor…'); await baglan(false); }
      const cevapP = new Promise((resolve) => {
        const h = (d) => { if (kosul(d)) { clearTimeout(t); socket.off(event + '_response', h); resolve(d); } };
        const t = setTimeout(() => { socket.off(event + '_response', h); resolve(null); }, ms);
        socket.on(event + '_response', h);
      });
      safeEmit(socket, event, { token, ...payload });
      const c = await cevapP;
      if (c) return c;
      if (socket.connected && deneme === 0) { await baglan(false); }
    }
    return null;
  }
  await baglan(true);

  const db = {};
  const ozet = [];
  const agacDosyalari = new Map(); // yol -> boyut (Dosya Yönetimi ağacından)
  try {
    // 1) kayıt listeleri
    const okunacak = OKUMA_LISTESI.filter((e) => listeler.includes(e));
    if (okunacak.length) log(`— Kayıtlar okunuyor (${okunacak.length} liste)`);
    for (const event of okunacak) {
      dur();
      const parts = event.split(':'); parts.pop();
      const res = parts.join('_');
      const cevap = await oku(event, { page: 1, limit: 100000 }, ZAMAN_ASIMI);
      if (!cevap) { ozet.push([event, 'yanıt yok']); log(`  ${event} yanıt yok`); continue; }
      if (cevap.success === false) { ozet.push([event, 'hata: ' + (cevap.error || '')]); log(`  ${event} hata`); continue; }
      const liste = listeyiBul(cevap);
      if (!liste) { ozet.push([event, 'liste bulunamadı']); continue; }
      db[res] = temizle(liste).map((x) => (x && typeof x === 'object' && x._id && !x.id ? { ...x, id: x._id } : x));
      ozet.push([event, liste.length + ' kayıt']);
      log(`  ${event.padEnd(34)} ${liste.length} kayıt`);
    }

    // 2) Akış Tahtası: her iş emri için board:get (kartlar, hareketler, kalite onayları, mesajlar ...)
    if (kartlar && Array.isArray(db.workorder)) {
      log(`— Akış Tahtası okunuyor (${db.workorder.length} iş emri)`);
      const kart = [], olay = [], onay = [], mesaj = [], anlik = {}, alinan = [];
      let hata = 0;
      for (let i = 0; i < db.workorder.length; i++) {
        dur();
        const woId = db.workorder[i]._id;
        const c = await oku('board:get', { work_order_id: woId }, 20000,
          (d) => !d?.state?.work_order?._id || d.state.work_order._id === woId);
        const st = c && c.success && c.state;
        if (!st || (st.work_order && st.work_order._id && st.work_order._id !== woId)) { hata++; continue; }
        const t = temizle(st);
        for (const x of t.cards || []) kart.push({ ...x, work_order_id: x.work_order_id || woId });
        for (const x of t.recent_events || []) olay.push({ ...x, work_order_id: x.work_order_id || woId });
        for (const x of t.kalite_onaylari || []) onay.push({ ...x, work_order_id: x.work_order_id || woId });
        for (const x of t.messages || []) mesaj.push({ ...x, work_order_id: x.work_order_id || woId });
        // test sunucusunun kendisi hesaplamadığı alanlar (hammadde, duruş, plan durumu, metrikler ...)
        const { work_order, cards, recent_events, kalite_onaylari, messages, halls, hall_machines, presence, ...kalan } = t;
        anlik[woId] = kalan;
        alinan.push(woId);
        if ((i + 1) % 25 === 0) log(`  ${i + 1}/${db.workorder.length} iş emri · ${kart.length} kart${hata ? ` · ${hata} okunamadı` : ''}`);
      }
      db.board_card = kart; db.board_event = olay; db.board_quality_approval = onay; db.board_message = mesaj;
      db.board_snapshot = anlik; db.__board_alinan = alinan;
      ozet.push(['board:get', `${alinan.length} iş emri, ${kart.length} kart`]);
      log(`  Akış Tahtası: ${alinan.length} iş emri, ${kart.length} kart, ${olay.length} hareket${hata ? ` (${hata} iş emri okunamadı)` : ''}`);
    }

    // 3) Dosya Yönetimi klasör ağacı (varsayılan kapalı)
    if (klasorler) {
      log('— Dosya Yönetimi klasörleri okunuyor');
      const agac = {};
      const kuyruk = [''];
      const gorulen = new Set();
      while (kuyruk.length && gorulen.size < 20000) {
        dur();
        const yol = kuyruk.shift();
        if (gorulen.has(yol)) continue;
        gorulen.add(yol);
        const c = await oku('file:list_folders', { path: yol }, 20000,
          (d) => d?.current_path == null || String(d.current_path).replace(/^\/+|\/+$/g, '') === yol);
        if (!c || c.success === false) continue;
        const t = temizle(c);
        agac[yol] = t;
        for (const f of t.folders || []) kuyruk.push(klasorYolu(yol, f));
        for (const f of t.files || []) {
          const p = klasorYolu(yol, f);
          if (p && f.type !== 'folder') agacDosyalari.set(p, Number(f.file_size || f.size) || null);
        }
        if (gorulen.size % 100 === 0) log(`  ${gorulen.size} klasör · ${agacDosyalari.size} dosya`);
      }
      db.__dosya_agaci = agac;
      ozet.push(['file:list_folders', `${Object.keys(agac).length} klasör, ${agacDosyalari.size} dosya`]);
      log(`  ${Object.keys(agac).length} klasör, ${agacDosyalari.size} dosya bulundu`);
    }
  } finally {
    socket.close();
  }

  // REST (yalnızca GET)
  if (rest) db.__rest = {};
  for (const p of rest ? REST_GET : []) {
    try {
      const r = await fetch(GERCEK_SUNUCU + p, { method: 'GET', headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) { db.__rest[p] = temizle(await r.json()); log(`  GET ${p.padEnd(30)} alındı`); }
      else log(`  GET ${p.padEnd(30)} HTTP ${r.status}`);
    } catch (e) { log(`  GET ${p.padEnd(30)} alınamadı (${e.message})`); }
  }

  // 4) Fotoğraflar ve dosyalar (yalnızca GET /api/files/download/...) -> test-sunucu/dosyalar/
  if (dosyalar) {
    const yollar = new Map(agacDosyalari);
    for (const p of dosyaYollari({ ...(mevcut || {}), ...db })) if (!yollar.has(p)) yollar.set(p, null);
    log(`— Fotoğraflar/ekler indiriliyor (${yollar.size} dosya, zaten olanlar atlanır)`);
    const liste = [...yollar];
    let inen = 0, atlanan = 0, yok = 0, bayt = 0, sira = 0, durdu = false;
    const isci = async () => {
      while (sira < liste.length) {
        if (durduruldu()) { durdu = true; return; }
        const [rel, boyut] = liste[sira++];
        const hedef = yerelYol(rel);
        if (!hedef) { yok++; continue; }
        try {
          if (fs.existsSync(hedef) && (!boyut || fs.statSync(hedef).size === boyut)) { atlanan++; continue; }
          const url = GERCEK_SUNUCU + '/api/files/download/' + rel.split('/').map(encodeURIComponent).join('/');
          const r = await fetch(url, { method: 'GET', headers: { Authorization: `Bearer ${token}` } });
          if (!r.ok) { yok++; continue; }
          const tip = r.headers.get('content-type') || '';
          const veri = Buffer.from(await r.arrayBuffer());
          if (/application\/json/.test(tip) && veri.length < 2000) { yok++; continue; } // dosya değil, hata cevabı
          fs.mkdirSync(path.dirname(hedef), { recursive: true });
          fs.writeFileSync(hedef, veri);
          inen++; bayt += veri.length;
        } catch { yok++; }
        const n = inen + atlanan + yok;
        if (n % 50 === 0) log(`  ${n}/${liste.length} · indirilen ${inen} (${(bayt / 1048576).toFixed(1)} MB) · zaten vardı ${atlanan} · alınamayan ${yok}`);
      }
    };
    await Promise.all([isci(), isci(), isci(), isci()]);
    const mesaj = `${inen} indirildi (${(bayt / 1048576).toFixed(1)} MB), ${atlanan} zaten vardı, ${yok} alınamadı${durdu ? ' — DURDURULDU' : ''}`;
    ozet.push(['dosyalar', mesaj]);
    log('  Dosyalar: ' + mesaj);
  }

  db.__aktarim = { kaynak: GERCEK_SUNUCU, tarih: new Date().toISOString(), kullanici: email, ozet };
  return { db, ozet };
}
module.exports = { aktar, GERCEK_SUNUCU, DOSYA_DIR, SECENEKLER, OKUMA_LISTESI };

// ---------------- komut satırı (VERI-AKTAR.bat) — davranış eskisiyle aynı ----------------
if (require.main === module) (async () => {
  console.log('PlanFlow veri aktarma (sadece okuma)');
  console.log('Kaynak sunucu:', GERCEK_SUNUCU);
  console.log('Hedef dosya  :', DB_FILE, '\n');

  const email = process.argv[2] || (await sor('PlanFlow e-posta: '));
  const sifre = await sor('PlanFlow şifre  : ', true);

  let sonuc;
  try { sonuc = await aktar({ email, sifre }); } catch (e) { console.error(e.message); process.exit(1); }
  const { db, ozet } = sonuc;

  // Mevcut test verisini yedekle
  if (fs.existsSync(DB_FILE)) {
    const yedek = DB_FILE.replace(/\.json$/, `.yedek-${Date.now()}.json`);
    fs.copyFileSync(DB_FILE, yedek);
    console.log('Eski test verisi yedeklendi:', path.basename(yedek));
  }

  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  console.log('\nTamam. Veriler test-veri.json dosyasına yazıldı.');
  console.log('Şimdi BASLAT.bat ile test ortamını açabilirsin. Gerçek sunucuda hiçbir şey değiştirilmedi.');
  const sorunlu = ozet.filter(([, d]) => !/kayıt$/.test(d));
  if (sorunlu.length) { console.log('\nAlınamayanlar:'); for (const [e, d] of sorunlu) console.log('  ', e, '-', d); }
  process.exit(0);
})();
