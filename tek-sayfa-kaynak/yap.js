/*
 * PlanFlow TEK SAYFA (sunucusuz) sürümünü üretir: tek-sayfa/ klasörü.
 *   node tek-sayfa-kaynak/yap.js
 * Sonuç: tek-sayfa/index.html çift tıklanınca Node'suz açılır (Chrome / Edge).
 * Kaynaklara dokunmaz: planflow-web/ ve test-sunucu/ yalnızca okunur.
 * Veri değişince (Veri Çek, test verisi betikleri) bu betiği yeniden çalıştırın.
 */
const fs = require('fs');
const path = require('path');

const KOK = path.join(__dirname, '..');
const WEB = path.join(KOK, 'planflow-web');
const SUNUCU = path.join(KOK, 'test-sunucu');
const HEDEF = path.join(KOK, 'tek-sayfa');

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
let js = fs.readFileSync(path.join(jsDir, paket), 'utf8');
js = degistir(js, 'var __pfApi = function() {', "var __pfApi = function() {\r\n    if ('undefined' != typeof window && window.__pfTekSayfa) return 'http://pf.yerel';", 1);
js = degistir(js, "transports: ['polling', 'websocket']", "transports: ['websocket']", 1);
js = degistir(js, '"/assets/', '"./assets/');
js = degistir(js, "url('/fonts/", "url('./fonts/");
js = degistir(js, 'window.location.pathname', '__pfYol()');
js = degistir(js, 'window.location.search', '__pfAra()');
js = degistir(js, 'window.location.assign(', '__pfGit(');
fs.writeFileSync(path.join(jsDir, paket), js);

// 3) sahte sunucu (akis-tahtasi.js aynen içine)
const akis = fs.readFileSync(path.join(SUNUCU, 'akis-tahtasi.js'), 'utf8');
let sunucu = fs.readFileSync(path.join(__dirname, 'sunucu.js'), 'utf8');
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

// 5) index.html: göreli yollar + sıralama (veri -> sahte sunucu -> arayüz)
let html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
html = html.replace(/(href|src)="\/(?!\/)/g, '$1="./');
html = html.replace('<script src="./bom-agac.js', '<script src="./pf-veri.js"></script>\n  <script src="./pf-sunucu.js"></script>\n  <script src="./bom-agac.js');
html = html.replace('<div id="root"></div>', '<div id="root"><div style="margin:auto;font:16px sans-serif;color:#555">PlanFlow yükleniyor…</div></div>');
fs.writeFileSync(path.join(HEDEF, 'index.html'), html);

fs.writeFileSync(path.join(HEDEF, 'OKU-BENI.txt'),
  'PlanFlow TEST - tek sayfa (sunucusuz) surum\r\n' +
  '==========================================\r\n' +
  'Acmak icin: index.html dosyasina cift tiklayin (Chrome veya Edge). Node gerekmez.\r\n' +
  'Giris: herhangi bir e-posta ve sifre.\r\n' +
  'Degisiklikler yalnizca acik sayfada tutulur; sayfa yenilenince veri ilk haline doner.\r\n' +
  '"Veri Cek" bu surumde yoktur. Gercek sunucuya hicbir baglanti yapilmaz.\r\n' +
  'Ilk acilis birkac saniye surer (veri ~60 MB).\r\n' +
  'Bu klasor GERCEK SIRKET VERISI icerir: disariya paylasmayin.\r\n' +
  'Uretim: PlanFlow-Test klasorunde  node tek-sayfa-kaynak/yap.js\r\n');
console.log('Tamam:', HEDEF);
