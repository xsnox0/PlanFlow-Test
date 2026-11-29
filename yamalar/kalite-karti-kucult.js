// PlanFlow paket yaması: Akış Tahtası kalite kartı normal kart tasarımında (modül 4398, BoardCard)
//   Kalite kartında (kalite_karti: true):
//   - durum rozeti ("Bekliyor" / "İnceleniyor" / "Onaylandı") adet satırının sağına taşınır (normal karttaki "PLAN DIŞI" yeri)
//   - "Kalite ← <operasyon>" satırı ve "Kaliteye gönderildi" notu gösterilmez
//   - sarı/mavi/yeşil zemin ve çerçeve kaldırılır; kart normal kartın zemini, sol şeridi ve etiket satırıyla çizilir
//     (durum rengi yalnızca rozette)
//   Yeniden işlem kartında (yeniden_islem: true) da rozet adet satırına taşınır; "Kalite ← …" satırı ve not gösterilmez
//   (zemin ve şerit normal kart gibi kalır).
//   Diğer kartlar değişmez. Veri değişmez.
// Önce akis-tahtasi-paket-yamasi.js uygulanmış olmalı.
// Kullanım: node kalite-karti-kucult.js <AppEntry.js>  — her eşleşme tam 1 kez olmalı, yoksa hiçbir şey yazılmaz.
const fs = require('fs');
const file = process.argv[2];
let s = fs.readFileSync(file, 'utf8');
const CRLF = s.includes('\r\n');
const ID = 4398;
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
  const [a, b] = modRange(ID);
  if (s.slice(a, b).includes('card-qc-rozet')) throw new Error('yama daha önce uygulanmış');
}

// 1) Kalite satırı bileşeni (k): "tek" ile yalnızca rozeti çizer
patch(ID,
`      , k = ({qc: e}) => {
        const t = A[e.tone] || A.amber;
        return (0,`,
`      , k = ({qc: e, tek: o}) => {
        const t = A[e.tone] || A.amber;
        if (o)
            return (0,
            E.jsx)(l.default, {
                dataSet: {
                    class: 'card-qc-rozet'
                },
                style: [D.badge, {
                    backgroundColor: t.bg,
                    borderColor: t.border
                }],
                children: (0,
                E.jsx)(r.default, {
                    style: [D.badgeText, {
                        color: t.fg
                    }],
                    numberOfLines: 1,
                    children: '🔍 ' + e.label
                })
            });
        return (0,`,
'k: tek rozet');

// 2) Adet satırının sağına rozet (etiket satırı normal karttaki gibi kalır)
patch(ID,
`                }) : null]
            }), Mt || pe ? null : (0,
            E.jsxs)(l.default, {
                dataSet: {
                    class: 'card-resource'
                },`,
`                }) : null, (e.kalite_karti || e.yeniden_islem) && e.qc_inspection ? (0,
                E.jsx)(k, {
                    qc: e.qc_inspection,
                    tek: !0
                }) : null]
            }), Mt || pe ? null : (0,
            E.jsxs)(l.default, {
                dataSet: {
                    class: 'card-resource'
                },`,
'adet satırı rozeti');

// 3) Kalite kartında ayrı kalite satırı yok
patch(ID,
`            }) : null, !e.qc_inspection || Mt || _e || pe ? null : (0,`,
`            }) : null, !e.qc_inspection || Mt || _e || pe || e.kalite_karti || e.yeniden_islem ? null : (0,`,
'kalite satırı gizli');

// 4) Kalite kartında not yok ("Kaliteye gönderildi (1 adet)")
patch(ID,
`            }), Mt || _e || pe || !e.notes ? null : (0,
            E.jsx)(r.default, {
                style: ee.cardNotes,`,
`            }), Mt || _e || pe || e.kalite_karti || e.yeniden_islem || !e.notes ? null : (0,
            E.jsx)(r.default, {
                style: ee.cardNotes,`,
'not gizli');

// 5) Normal kart zemini (düz çerçeve, "bekliyor" kesik çizgisi yok) ve sol şerit rozet renginde
patch(ID,
`ge ? ee.cardReady : 'bekliyor' === e.status ? ee.cardBekliyor : ee.cardDevam`,
`ge ? ee.cardReady : 'bekliyor' === e.status && !e.kalite_karti ? ee.cardBekliyor : ee.cardDevam`,
'kalite kartı düz çerçeve');
patch(ID,
`          , Yt = Mt || _e || e.kalite_karti ? null : fe ?`,
`          , Yt = Mt || _e ? null : e.kalite_karti ? ({
            blue: '#2563eb',
            green: '#16a34a',
            red: '#dc2626'
        })[e.qc_inspection?.tone] || f.BOARD_THEME.amber : fe ?`,
'sol şerit rozet renginde');
patch(ID,
`        e.kalite_karti && It.push(({`,
`        !1 && It.push(({`,
'kalite zemini kaldırıldı');

fs.writeFileSync(file, s);
console.log('yazıldı.');
