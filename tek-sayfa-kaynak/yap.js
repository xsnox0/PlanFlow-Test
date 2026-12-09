/*
 * PlanFlow TEK SAYFA (sunucusuz) sürümünü üretir: tek-sayfa/ klasörü.
 *   node tek-sayfa-kaynak/yap.js
 * Sonuç: tek-sayfa/index.html çift tıklanınca Node'suz açılır (Chrome / Edge).
 * Kaynaklara dokunmaz: planflow-web/ ve test-sunucu/ yalnızca okunur.
 * Veri değişince (Veri Çek, test verisi betikleri) bu betiği yeniden çalıştırın.
 *
 * Tek sayfaya özel değişiklikler burada kalır, yeniden üretimde KAYBOLMAZ:
 *   tek-sayfa-kaynak/sunucu.js      sahte sunucu (doğrudan düzenlenir)
 *   tek-sayfa-kaynak/yamalar.json   akis-tahtasi.js ve arayüz paketine uygulanan [eski, yeni] yamaları
 *   tek-sayfa-kaynak/index.html     tek sayfa index.html şablonu
 *   tek-sayfa-kaynak/ek/            olduğu gibi kopyalanan dosyalar (montaj-kart.js, siparis-sablon.js, ornek-bom/)
 * Yama tutmazsa (planflow-web / test-sunucu değişmiş) betik hangi yamanın bulunamadığını yazıp durur.
 */
const fs = require('fs');
const path = require('path');

const KOK = path.join(__dirname, '..');
const WEB = path.join(KOK, 'planflow-web');
const SUNUCU = path.join(KOK, 'test-sunucu');
const HEDEF = path.join(KOK, 'tek-sayfa');
const KAYNAK = __dirname;
const oku = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); // satır sonu farkı yamaları bozmasın
const YAMALAR = JSON.parse(fs.readFileSync(path.join(KAYNAK, 'yamalar.json'), 'utf8'));
function yamala(metin, ciftler, ad) {
  ciftler.forEach(([eski, yeni], i) => {
    const n = metin.split(eski).length - 1;
    if (n !== 1) throw new Error(`${ad} yaması ${i + 1}/${ciftler.length}: ${n} kez bulundu (1 bekleniyordu). Başı: ${JSON.stringify(eski.slice(0, 120))}`);
    metin = metin.split(eski).join(yeni);
  });
  console.log(`  ${ad}: ${ciftler.length} yama uygulandı`);
  return metin;
}

function kopyala(kaynak, hedef) {
  const st = fs.statSync(kaynak);
  if (st.isDirectory()) {
    fs.mkdirSync(hedef, { recursive: true });
    for (const f of fs.readdirSync(kaynak)) kopyala(path.join(kaynak, f), path.join(hedef, f));
  } else fs.copyFileSync(kaynak, hedef);
}
function degistir(metin, eski, yeni, beklenen) {
  const n = metin.split(eski).length - 1;
  if (beklenen != null && n !== beklenen) throw new Error(`"${eski}" ${beklenen} kez beklendi, ${n} bulundu`);
  if (!n) throw new Error(`"${eski}" bulunamadı`);
  console.log(`  ${n} x ${JSON.stringify(eski).slice(0, 60)}`);
  return metin.split(eski).join(yeni);
}

fs.rmSync(HEDEF, { recursive: true, force: true });
fs.mkdirSync(HEDEF);

// 1) arayüz dosyaları
for (const f of fs.readdirSync(WEB)) if (f !== 'index.html') kopyala(path.join(WEB, f), path.join(HEDEF, f));

// 2) derlenmiş arayüz: sahte sunucu adresi, yalnız websocket, file:// uyumlu yollar
const jsDir = path.join(HEDEF, '_expo', 'static', 'js', 'web');
const paket = fs.readdirSync(jsDir).find((f) => /^AppEntry-.*\.js$/.test(f));
console.log('Paket:', paket);
let js = oku(path.join(jsDir, paket));
js = degistir(js, 'var __pfApi = function() {', "var __pfApi = function() {\n    if ('undefined' != typeof window && window.__pfTekSayfa) return 'http://pf.yerel';", 1);
js = degistir(js, "transports: ['polling', 'websocket']", "transports: ['websocket']", 1);
js = degistir(js, '"/assets/', '"./assets/');
js = degistir(js, "url('/fonts/", "url('./fonts/");
js = degistir(js, 'window.location.pathname', '__pfYol()');
js = degistir(js, 'window.location.search', '__pfAra()');
js = degistir(js, 'window.location.assign(', '__pfGit(');
js = yamala(js, YAMALAR.arayuz, 'arayüz paketi');
fs.writeFileSync(path.join(jsDir, paket), js);

// 3) sahte sunucu (akis-tahtasi.js aynen içine)
const akis = yamala(oku(path.join(SUNUCU, 'akis-tahtasi.js')), YAMALAR.akis, 'akış tahtası');
let sunucu = oku(path.join(KAYNAK, 'sunucu.js'));
sunucu = degistir(sunucu, '/*__AKIS_TAHTASI__*/', '\n' + akis + '\n', 1);
fs.writeFileSync(path.join(HEDEF, 'pf-sunucu.js'), sunucu);

// 4) veri: test-veri.json + cevap-alanlari.json (JSON.parse ile: büyük nesne yazımından hızlı)
const veri = JSON.stringify(JSON.parse(fs.readFileSync(path.join(SUNUCU, 'test-veri.json'), 'utf8')));
let alanlar = '{}';
try { alanlar = JSON.stringify(JSON.parse(fs.readFileSync(path.join(SUNUCU, 'cevap-alanlari.json'), 'utf8'))); } catch {}
fs.writeFileSync(path.join(HEDEF, 'pf-veri.js'),
  '// test-sunucu/test-veri.json kopyası (' + new Date().toISOString() + '). GERÇEK ŞİRKET VERİSİ: paylaşmayın.\n' +
  'window.__PF_ALANLAR=' + alanlar + ';\n' +
  'window.__PF_VERI=JSON.parse(' + JSON.stringify(veri) + ');\n');
console.log('Veri:', (veri.length / 1e6).toFixed(1), 'MB');

// 5) index.html: tek-sayfa-kaynak/index.html şablonu (göreli yollar, pf-veri -> pf-sunucu -> eklentiler -> arayüz)
fs.copyFileSync(path.join(KAYNAK, 'index.html'), path.join(HEDEF, 'index.html'));

// 6) tek sayfaya özel ek dosyalar (montaj kartları, sipariş şablonu, örnek BOM'lar)
kopyala(path.join(KAYNAK, 'ek'), HEDEF);

fs.writeFileSync(path.join(HEDEF, 'OKU-BENI.txt'),
  'PlanFlow TEST - tek sayfa (sunucusuz) surum\r\n' +
  '==========================================\r\n' +
  'Acmak icin: index.html dosyasina cift tiklayin (Chrome veya Edge). Node gerekmez.\r\n' +
  'Giris: herhangi bir e-posta ve sifre.\r\n' +
  'Degisiklikler tarayicida saklanir (IndexedDB). Sifirlamak icin sol alttaki "Test verisini sifirla".\r\n' +
  '"Veri Cek" bu surumde yoktur. Gercek sunucuya hicbir baglanti yapilmaz.\r\n' +
  'Ilk acilis birkac saniye surer (veri ~60 MB).\r\n' +
  'Bu klasor GERCEK SIRKET VERISI icerir: disariya paylasmayin.\r\n' +
  'Uretim: PlanFlow-Test klasorunde  node tek-sayfa-kaynak/yap.js\r\n');
console.log('Tamam:', HEDEF);
