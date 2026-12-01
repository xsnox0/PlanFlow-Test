// PlanFlow paket yaması: sunucu (API/socket) adresi girilen adrese göre seçilsin (uzaktan erişim için)
//   Önceden adres pakette sabit "http://localhost:5000" idi (ana socket, modül 1686) ya da "http://<ad>:5000" idi.
//   Başka bilgisayardan ya da internet tünelinden girince arayüz sunucuya bağlanamıyordu.
//   Şimdi tek işlev __pfApi() karar verir (paketin en başına eklenir):
//     - localhost / 127.0.0.1 ile girilirse  -> http://localhost:5000   (eskisi gibi)
//     - 8080 portundan girilirse (yerel ağ IP'si) -> <aynı adres>:5000
//     - başka her durumda (uzak erişim kapısı / tünel) -> aynı adres (location.origin)
//     - dar modda (window.__pfDar, kapının eklediği betik) her zaman aynı adres (localhost:8090 dahil)
//   Değiştirilen yerler: 'http://localhost:5000' sabitleri, `http://${...}:5000` şablonları,
//   origin.replace(/:\d+$/, ':5000') ve Veri Çek sayfasındaki adres.
// Kullanım: node uzak-adres.js <AppEntry.js>  — beklenen sayıda eşleşme yoksa hiçbir şey yazılmaz.
const fs = require('fs');
const file = process.argv[2];
let s = fs.readFileSync(file, 'utf8');
const CRLF = s.includes('\r\n');
const NL = CRLF ? '\r\n' : '\n';
if (s.includes('__pfApi')) throw new Error('yama daha önce uygulanmış');

const BAS = 'var __BUNDLE_START_TIME__';
if (!s.startsWith(BAS)) throw new Error('paket başı beklenen gibi değil');

function hepsi(find, repl, beklenen, label) {
  const n = s.split(find).length - 1;
  if (n !== beklenen) throw new Error(`[${label}] ${beklenen} eşleşme bekleniyordu, ${n} bulundu`);
  s = s.split(find).join(repl);
  console.log(`tamam: ${label} (${n})`);
}

// Önce şablonlar ve hesaplanan biçimler (içlerinde sabit yok), sonra kalan sabitler
hepsi('`http://${window.location.hostname}:5000`', '__pfApi()', 4, 'şablon window.location.hostname');
hepsi('`http://${a}:5000`', '__pfApi()', 1, 'şablon a');
hepsi("window.location.origin.replace(/:\\d+$/, ':5000')", '__pfApi()', 1, 'origin.replace');
hepsi("location.protocol + '//' + location.hostname + ':5000'", '__pfApi()', 1, 'Veri Çek sayfası');
hepsi("'http://localhost:5000'", '__pfApi()', 14, "sabit 'http://localhost:5000'");

const ISLEV = [
  '// PlanFlow test: sunucu adresi (yamalar/uzak-adres.js)',
  'var __pfApi = function() {',
  "    if ('undefined' == typeof location) return 'http://localhost:5000';",
  "    if ('undefined' != typeof window && window.__pfDar) return location.origin;",
  '    var h = location.hostname;',
  "    if ('localhost' === h || '127.0.0.1' === h) return 'http://localhost:5000';",
  "    if ('8080' === location.port) return location.protocol + '//' + h + ':5000';",
  '    return location.origin',
  '};',
  '',
].join(NL);
s = ISLEV + s;
console.log('tamam: __pfApi işlevi pakete eklendi');

fs.writeFileSync(file, s);
console.log('yazıldı.');
