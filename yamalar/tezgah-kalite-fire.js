// PlanFlow paket yaması: kalitede tezgah yok, firede tezgah görünür (modül 4398 BoardCard, 4408 CardDetailModal)
//   Kalite kartı (kalite_karti: true):
//   - kartta "tezgah yok" uyarısı gösterilmez; tezgah atanmışsa etiketi görünür (2026-11-29)
//   - kart penceresinde Tezgah satırı salt okunur; Hol satırı ve Atama'daki Tezgah seçimi yok (tezgah değiştirilemez)
//   Fire kartı (is_fire: true):
//   - etiket satırı gösterilir: tezgah varsa adı, yoksa "tezgah yok" (kişi etiketi de görünür)
//   Sunucu tarafı (akis-tahtasi.js): kalite kartında board:card_edit machine_id yok sayılır.
// Önce kalite-karti-kucult.js uygulanmış olmalı (sıra: ... 5 -> 6 -> bu).
// Kullanım: node tezgah-kalite-fire.js <AppEntry.js>  — her eşleşme tam 1 kez olmalı, yoksa hiçbir şey yazılmaz.
const fs = require('fs');
const file = process.argv[2];
let s = fs.readFileSync(file, 'utf8');
const CRLF = s.includes('\r\n');
// ASCII dışı karakterleri paketteki gibi \uXXXX kaçışına çevir (ters bölü kodla üretilir)
const BS = String.fromCharCode(92);
const asc = (t) => t.replace(/[^\x00-\x7f]/g, (c) => BS + 'u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const nl = (t) => asc(CRLF ? t.replace(/\r?\n/g, '\r\n') : t);

function modRange(id) {
  const tail = (CRLF ? '\r\n' : '\n') + `}, ${id}, [`;
  const i = s.indexOf(tail);
  if (i < 0) throw new Error('modül yok: ' + id);
  if (s.indexOf(tail, i + 1) >= 0) throw new Error('modül iki kez: ' + id);
  return [s.lastIndexOf('__d(function', i), i];
}
function patch(id, find, repl, label) {
  find = nl(find); repl = nl(repl);
  const [a, b] = modRange(id);
  const body = s.slice(a, b);
  const first = body.indexOf(find);
  if (first < 0) throw new Error(`[${label}] bulunamadı`);
  if (body.indexOf(find, first + 1) >= 0) throw new Error(`[${label}] birden fazla eşleşme`);
  s = s.slice(0, a) + body.slice(0, first) + repl + body.slice(first + find.length) + s.slice(b);
  console.log('tamam:', label);
}
{
  const [a, b] = modRange(4408);
  if (s.slice(a, b).includes('U = !G?.kalite_karti &&')) throw new Error('yama daha önce uygulanmış');
}

// 1) Kart: etiket satırı fire kartında da gösterilir (önceden fire kartında hiç yoktu)
patch(4398,
`            }), Mt || pe ? null : (0,
            E.jsxs)(l.default, {
                dataSet: {
                    class: 'card-resource'
                },`,
`            }), Mt ? null : (0,
            E.jsxs)(l.default, {
                dataSet: {
                    class: 'card-resource'
                },`,
'kart: fire kartında etiket satırı');

// 2) (2026-11-29 kaldırıldı) Kalite kartında tezgah etiketi artık GÖRÜNÜR (değiştirilemez ama yazar; kullanıcı isteği).

// 3) Kart: "tezgah yok" uyarısı kalite kartında yok, fire kartında var
patch(4398,
`                }) : pe || e.is_link || !(0,
                f.tezgahGerekli)(we) ? null : (0,`,
`                }) : e.kalite_karti || e.is_link || !(0,
                f.tezgahGerekli)(we) ? null : (0,`,
'kart: tezgah yok uyarısı');

// 3b) Kart: fire kartında "⇄ <hol> holünde" etiketi yok (hol zaten tezgah etiketinde yazıyor; iki kez görünüyordu)
patch(4398,
`                }) : null, Oe ? (0,
                E.jsxs)(l.default, {
                    dataSet: {
                        class: 'card-tag hol-capraz'
                    },`,
`                }) : null, Oe && !pe ? (0,
                E.jsxs)(l.default, {
                    dataSet: {
                        class: 'card-tag hol-capraz'
                    },`,
'kart: fire kartında hol çapraz etiketi yok');

// 4) Kart penceresi: kalite kartında tezgah alanları yok
patch(4408,
`          , U = (0,
        h.tezgahGerekli)(Y)`,
`          , U = !G?.kalite_karti && (0,
        h.tezgahGerekli)(Y)`,
'pencere: kalite kartında tezgah seçimi yok');

// 4b) Kart penceresi: kalite kartında "Tezgah" satırı salt okunur görünür (seçim yine yok)
patch(4408,
`                    }), !ne && U ? (0,
                    E.jsx)(M, {
                        k: "Tezgah",`,
`                    }), !ne && (U || G.kalite_karti) ? (0,
                    E.jsx)(M, {
                        k: "Tezgah",`,
'pencere: kalite kartında Tezgah satırı (salt okunur)');

fs.writeFileSync(file, s);
console.log('yazıldı.');
