// PlanFlow paket yaması: kart bilgileri daha ferah (modül 4398, BoardCard)
//   Kullanıcı (2026-11-29): "bilgiler çok sıkışık görünüyor, tasarımı biraz aç".
//   - Adet satırı (ee.row) gerekirse alt satıra kırılır: "PLAN DIŞI" + durum rozeti sığmayınca rozet kartın dışına taşmaz.
//   - Tezgah etiketindeki hol kodu yalnızca fire kartında ve kartın holü sütunun holünden farklıysa görünür.
//     (Sütun başlığı holü zaten gösteriyor; diğer kartlarda farklı hol "⇄ … holünde" etiketiyle yazıyor.)
//     Böylece "CNC-4-27" ve kişi adı kısalmadan sığar.
//   - Etiketler arası boşluk 4 -> 6.
// Önce etiket-tek-satir.js uygulanmış olmalı (sıra: ... 12 -> bu).
// Kullanım: node kart-ferah.js <AppEntry.js>  — her eşleşme tam 1 kez olmalı, yoksa hiçbir şey yazılmaz.
const fs = require('fs');
const file = process.argv[2];
let s = fs.readFileSync(file, 'utf8');
const CRLF = s.includes('\r\n');
const nl = (t) => (CRLF ? t.replace(/\r?\n/g, '\r\n') : t);
const ID = 4398;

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

// 1) Adet satırı kırılabilir
patch(ID,
`        row: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8
        }`,
`        row: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
            rowGap: 6
        }`,
'adet satırı kırılabilir');

// 2) Hol kodu yalnızca fire kartında ve hol farklıysa
patch(ID,
`                    }), ke ? (0,
                    E.jsx)(r.default, {
                        dataSet: {
                            class: 'card-hol-kod'
                        },`,
`                    }), ke && Oe && pe ? (0,
                    E.jsx)(r.default, {
                        dataSet: {
                            class: 'card-hol-kod'
                        },`,
'hol kodu: yalnızca gerekince');

// 3) Etiketler arası boşluk
patch(ID,
`            flexWrap: 'nowrap',
            overflow: 'hidden',
            gap: 4,`,
`            flexWrap: 'nowrap',
            overflow: 'hidden',
            gap: 6,`,
'etiket boşluğu');

fs.writeFileSync(file, s);
console.log('yazıldı.');
