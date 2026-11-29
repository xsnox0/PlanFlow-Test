// PlanFlow paket yaması: "Kaliteye gönder"de isteğe bağlı sebep (modül 4408, CardDetailModal)
//   - "Kaliteye gönder" butonu artık hemen göndermez; pencerede küçük bir alan açılır:
//     sebep kutusu (isteğe bağlı, en çok 300 karakter) + "Vazgeç" / "Kaliteye gönder".
//     Enter gönderir, Esc kapatır. Sebep boşsa eskisi gibi sebepsiz gider.
//   - Sebep board:quality_check isteğine "sebep" alanı olarak eklenir.
//   - Kalite kartının penceresinde "Sebep" satırı (G.kalite_sebep) gösterilir.
//   Sunucu tarafı (akis-tahtasi.js): sebep muayene açıklamasına (issue_description, sebep), karta (kalite_sebep),
//   kart notuna ve harekete yazılır.
// Önce akis-tahtasi-paket-yamasi.js uygulanmış olmalı (sıra: ... 7 -> bu).
// Kullanım: node kaliteye-gonder-sebep.js <AppEntry.js>  — her eşleşme tam 1 kez olmalı, yoksa hiçbir şey yazılmaz.
const fs = require('fs');
const file = process.argv[2];
let s = fs.readFileSync(file, 'utf8');
const CRLF = s.includes('\r\n');
const ID = 4408;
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
  if (s.slice(a, b).includes('kaliteye-gonder-sebep')) throw new Error('yama daha önce uygulanmış');
}

// 1) Durum: sebep alanı açık mı (null = kapalı, metin = açık) + gönderme
patch(ID,
`        const I = (0,
        p.useBoardActions)(B)
          , q = (0,
        u.useCardAuthority)()`,
`        const I = (0,
        p.useBoardActions)(B)
          , kgS = (0,
        t.useState)(null)
          , kg = kgS[0]
          , kgSet = kgS[1]
          , kgSifirla = (0,
        t.useEffect)( () => {
            kgSet(null)
        }
        , [H?._id, e])
          , kgGonder = () => {
            const sb = (kg || '').trim();
            I.qualityCheck({
                source_card_id: G._id,
                work_order_id: B,
                kaliteye_gonder: !0,
                quantity: 1,
                ...sb ? {
                    sebep: sb
                } : {}
            }),
            kgSet(null),
            n()
        }
          , q = (0,
        u.useCardAuthority)()`,
'durum: sebep alanı');

// 2) Buton: hemen göndermek yerine sebep alanını açar
patch(ID,
`            onPress: () => {
                I.qualityCheck({
                    source_card_id: G._id,
                    work_order_id: B,
                    kaliteye_gonder: !0,
                    quantity: 1
                }),
                n()
            }`,
`            onPress: () => {
                kgSet('')
            }`,
'buton: sebep alanını aç');

// 3) Sebep alanı (aksiyon ızgarasının altında)
patch(ID,
`                        children: ce.map(e => (0,
                        E.jsx)(v, {
                            ...e
                        }, e.id))
                    })]
                }) : null, le ? null : (0,`,
`                        children: ce.map(e => (0,
                        E.jsx)(v, {
                            ...e
                        }, e.id))
                    }), null !== kg ? (0,
                    E.jsxs)(a.default, {
                        dataSet: {
                            class: 'kaliteye-gonder-sebep'
                        },
                        style: {
                            marginTop: 10,
                            padding: 12,
                            gap: 8,
                            borderWidth: 1,
                            borderColor: '#fde68a',
                            backgroundColor: '#fffbeb',
                            borderRadius: 8
                        },
                        children: [(0,
                        E.jsx)(i.default, {
                            style: {
                                fontSize: 12,
                                fontWeight: '700',
                                color: '#92400e'
                            },
                            children: 'Kaliteye gönder · 1 adet'
                        }), (0,
                        E.jsx)('input', {
                            type: 'text',
                            autoFocus: !0,
                            value: kg,
                            maxLength: 300,
                            placeholder: 'Sebep (isteğe bağlı) — ör. ölçü şüphesi, yüzey kontrolü',
                            'aria-label': 'Kaliteye gönderme sebebi',
                            onChange: ev => kgSet(ev.target.value),
                            onKeyDown: ev => {
                                'Enter' === ev.key ? (ev.preventDefault(),
                                kgGonder()) : 'Escape' === ev.key && (ev.preventDefault(),
                                ev.stopPropagation(),
                                kgSet(null))
                            }
                            ,
                            style: {
                                height: 36,
                                boxSizing: 'border-box',
                                width: '100%',
                                border: '1px solid #e5e7eb',
                                borderRadius: 6,
                                padding: '0 10px',
                                fontSize: 13,
                                fontFamily: 'inherit',
                                outline: 'none',
                                backgroundColor: '#fff',
                                color: '#0f172a'
                            }
                        }), (0,
                        E.jsxs)(a.default, {
                            style: {
                                flexDirection: 'row',
                                justifyContent: 'flex-end',
                                gap: 8
                            },
                            children: [(0,
                            E.jsx)('button', {
                                type: 'button',
                                onClick: () => kgSet(null),
                                style: {
                                    height: 32,
                                    padding: '0 14px',
                                    borderRadius: 6,
                                    border: '1px solid #e5e7eb',
                                    backgroundColor: '#fff',
                                    color: '#334155',
                                    fontSize: 13,
                                    fontWeight: 600,
                                    fontFamily: 'inherit',
                                    cursor: 'pointer'
                                },
                                children: 'Vazgeç'
                            }), (0,
                            E.jsx)('button', {
                                type: 'button',
                                onClick: kgGonder,
                                style: {
                                    height: 32,
                                    padding: '0 14px',
                                    borderRadius: 6,
                                    border: 0,
                                    backgroundColor: '#ca8a04',
                                    color: '#fff',
                                    fontSize: 13,
                                    fontWeight: 700,
                                    fontFamily: 'inherit',
                                    cursor: 'pointer'
                                },
                                children: 'Kaliteye gönder'
                            })]
                        })]
                    }) : null]
                }) : null, le ? null : (0,`,
'sebep alanı');

// 4) Kalite kartı penceresinde "Sebep" satırı
patch(ID,
`                        })[G.qc_inspection?.tone] || '#a16207'
                    }) : null, !ne && G.source_card_id ? (0,`,
`                        })[G.qc_inspection?.tone] || '#a16207'
                    }) : null, G.kalite_karti && G.kalite_sebep ? (0,
                    E.jsx)(M, {
                        k: "Sebep",
                        v: G.kalite_sebep
                    }) : null, !ne && G.source_card_id ? (0,`,
'pencere: sebep satırı');

fs.writeFileSync(file, s);
console.log('yazıldı.');
