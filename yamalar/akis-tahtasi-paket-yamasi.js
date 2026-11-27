// PlanFlow paket yaması: Görev 2 (Ara Kalite gizleme), Görev 3 (kart penceresi), Görev 4 (Kaliteye gönder + KALİTE bölümü)
// Kullanım: node yama.js <AppEntry.js>   — her değişiklik yalnızca ilgili modülde ve tam 1 kez eşleşmeli.
const fs = require('fs');
const file = process.argv[2];
let s = fs.readFileSync(file, 'utf8');
const CRLF = s.includes('\r\n');
// @uXXXX -> paketteki gibi JS kaçış dizisi (ters bölü + u + XXXX)
const esc = (t) => t.replace(/@u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(92) + 'u' + h);
const nl = (t) => esc(CRLF ? t.replace(/\r?\n/g, '\r\n') : t);

function modRange(id) {
  const tail = `\n}, ${id}, [`;
  const i = s.indexOf(CRLF ? tail.replace('\n', '\r\n') : tail);
  if (i < 0) throw new Error('modül yok: ' + id);
  if (s.indexOf(CRLF ? tail.replace('\n', '\r\n') : tail, i + 1) >= 0) throw new Error('modül iki kez: ' + id);
  const a = s.lastIndexOf('__d(function', i);
  return [a, i];
}
let count = 0;
function patch(id, find, repl, label) {
  find = nl(find); repl = nl(repl);
  const [a, b] = modRange(id);
  const body = s.slice(a, b);
  const first = body.indexOf(find);
  if (first < 0) throw new Error(`[${label}] bulunamadı (modül ${id})`);
  if (body.indexOf(find, first + 1) >= 0) throw new Error(`[${label}] birden fazla eşleşme (modül ${id})`);
  s = s.slice(0, a) + body.slice(0, first) + repl + body.slice(first + find.length) + s.slice(b);
  count++;
  console.log('tamam:', label);
}

// ============ GÖREV 2: AkisTahtasiScreen (4381) — sütun listesi Xr tek yerde üretilir ============
patch(4381,
String.raw`            return (Ke?.steps || []).filter(t => !e(t))
        }
        , [Ke])`,
String.raw`            const r = (Ke?.steps || []).filter(t => !e(t))
              , n = e => String(e || '').toLocaleLowerCase('tr-TR').replace(/@u0131/g, 'i').normalize('NFD').replace(/[@u0300-@u036f]/g, '')
              , o = e => e?.operation_name || e?.name || e?.label || ''
              , l = r.filter(e => n(o(e)).includes('tesviye')).map(e => Number(e.sequence)).filter(e => Number.isFinite(e));
            if (0 === l.length)
                return r;
            const s = Math.min(...l)
              , d = e => {
                const t = n(e?.type)
                  , r = n(e?.qc_type)
                  , a = n(o(e));
                return !('input' === r || 'giris' === r || 'final' === r || 'son_kontrol' === r || a.includes('giris') || a.includes('son kontrol')) && (ve.KALITE_STEP_TYPES.has(t) || a.includes('kalite') || a.includes('ara kontrol'))
            }
            ;
            return r.filter(e => !(Number(e.sequence) < s && d(e)))
        }
        , [Ke])`,
'G2: Tesviye öncesi Ara Kalite gizleme (Xr)');

// ============ GÖREV 3 + 4: CardDetailModal (4408) ============
patch(4408,
String.raw`        case 'kismi':
            return 'K@u0131smi tamamlama';`,
String.raw`        case 'kismi':
            return 'K@u0131smi tamamlama';
        case 'kaliteye_gonder':
            return 'Kaliteye g\xf6nder';`,
'G3: "Kartı açan" etiketi kaliteye_gonder');

patch(4408,
'v: `#${A(G.source_card_id)}',
'v: `${A(G.source_card_id)}',
'G3: Üretildiği kart çift # düzeltmesi');

patch(4408,
String.raw`                    }) : null, !ne && G.source_card_id ? (0,`,
String.raw`                    }) : null, G.kalite_karti ? (0,
                    E.jsx)(M, {
                        k: "Kalite durumu",
                        v: G.qc_inspection?.label || 'Bekliyor',
                        valueColor: ({
                            yellow: '#a16207',
                            blue: '#1d4ed8',
                            green: '#15803d',
                            red: '#b91c1c'
                        })[G.qc_inspection?.tone] || '#a16207'
                    }) : null, !ne && G.source_card_id ? (0,`,
'G4: kalite kartında "Kalite durumu" satırı');

patch(4408, `}) : (!ie && O && ce.push({`, `}) : (!ie && O && !G.kalite_karti && ce.push({`, 'G4: kalite kartında Tamamlanan adet yok');
patch(4408, `G.quantity >= 2 && w && ce.push({`, `G.quantity >= 2 && w && !G.kalite_karti && ce.push({`, 'G4: kalite kartında Böl yok');
patch(4408, `K && ce.push({`, `K && !G.kalite_karti && ce.push({`, 'G4: kalite kartında Birleştir yok');
patch(4408, `G.is_fire || 'hazirlik' === (G.category || 'uretim') || ce.push({`, `G.is_fire || G.kalite_karti || 'hazirlik' === (G.category || 'uretim') || ce.push({`, 'G4: kalite kartında Fire yok');

patch(4408,
String.raw`            hint: q.canEditQuantity ? 'adet, tezgah, notlar' : 'tezgah, notlar',
            onPress: R
        })),`,
String.raw`            hint: q.canEditQuantity ? 'adet, tezgah, notlar' : 'tezgah, notlar',
            onPress: R
        }),
        G.kalite_karti || G.is_fire || 'hazirlik' === (G.category || 'uretim') || h.KALITE_STEP_TYPES.has((Y?.type || Y?.qc_type || '').toString().toLowerCase()) || ce.push({
            id: 'kaliteye_gonder',
            icon: 'K',
            label: 'Kaliteye g\xf6nder',
            hint: 'sadece 1 adet gider',
            onPress: () => {
                I.qualityCheck({
                    source_card_id: G._id,
                    work_order_id: B,
                    kaliteye_gonder: !0,
                    quantity: 1
                }),
                n()
            }
        })),`,
'G4: Kaliteye gönder butonu');

patch(4408,
String.raw`        atamaSatir: {
            flexDirection: 'row',
            gap: 10
        },`,
String.raw`        atamaSatir: {
            flexDirection: 'column-reverse',
            gap: 10
        },`,
'G3: ATAMA alanları tam genişlik, KİŞİ üstte');

patch(4408,
String.raw`        actionBtn: {
            flexBasis: '48%',
            flexGrow: 1,`,
String.raw`        actionBtn: {
            flexBasis: 'calc(50% - 4px)',
            maxWidth: 'calc(50% - 4px)',
            flexGrow: 0,`,
'G3: aksiyon ızgarası 2 sütun sabit');

patch(4408,
String.raw`        actionLabel: {
            fontSize: 13,
            fontWeight: '600',`,
String.raw`        actionLabel: {
            fontSize: 13,
            fontWeight: '700',`,
'G3: aksiyon başlığı kalın');

// ============ GÖREV 4: BoardColumn (4397) — aynı sütunda KALİTE bölümü ============
patch(4397,
`const e = n.filter(e => !e.is_link && !e.is_fire && 'hazirlik' !== e.category).sort( (e, t) => {`,
`const e = n.filter(e => !e.is_link && !e.is_fire && !e.kalite_karti && 'hazirlik' !== e.category).sort( (e, t) => {`,
'G4: kalite kartları üretim bölümlerinden ayrılır');

patch(4397,
`, s = n.filter(e => e.is_fire).sort( (e, t) => String(e.created_at || '').localeCompare(String(t.created_at || '')));`,
`, s = n.filter(e => e.is_fire).sort( (e, t) => String(e.created_at || '').localeCompare(String(t.created_at || '')))
                      , kq = n.filter(e => e.kalite_karti && !e.is_fire).sort( (e, t) => String(e.created_at || '').localeCompare(String(t.created_at || '')));`,
'G4: KALİTE bölümü kart listesi');

patch(4397,
`if (0 === e.length && 0 === s.length && !ge)`,
`if (0 === e.length && 0 === s.length && 0 === kq.length && !ge)`,
'G4: boş sütun kontrolü');

patch(4397,
String.raw`u('\xdcRET@u0130ME HAZIR', a, 'bekliyor', 'gray'), s.length > 0 ?`,
String.raw`u('\xdcRET@u0130ME HAZIR', a, 'bekliyor', 'gray'), kq.length > 0 ? (0,
                        T.jsxs)(o.default, {
                            style: W.sectionWrap,
                            dataSet: {
                                class: 'col-section col-section-kalite'
                            },
                            children: [(0,
                            T.jsxs)(o.default, {
                                dataSet: {
                                    class: 'col-section-header'
                                },
                                accessibilityRole: "header",
                                style: W.sectionHeader,
                                children: [(0,
                                T.jsx)(r.default, {
                                    style: [W.sectionLabel, {
                                        color: p.BOARD_THEME.text,
                                        fontWeight: '700'
                                    }],
                                    children: "KAL@u0130TE"
                                }), (0,
                                T.jsx)(r.default, {
                                    style: W.sectionCount,
                                    children: kq.length
                                })]
                            }), (0,
                            T.jsx)(o.default, {
                                style: W.sectionBody,
                                children: kq.map(c)
                            })]
                        }, 'kalite') : null, s.length > 0 ?`,
'G4: KALİTE bölümü çizimi');

// ============ GÖREV 4: BoardCard (4398) — kalite kartı rengi ============
patch(4398,
String.raw`      , A = {
        green: {`,
String.raw`      , A = {
        yellow: {
            bg: '#fef9c3',
            fg: '#a16207',
            border: '#fde047'
        },
        green: {`,
'G4: sarı rozet tonu');

patch(4398,
`, Yt = Mt || _e ? null :`,
`, Yt = Mt || _e || e.kalite_karti ? null :`,
'G4: kalite kartında sol şerit yok');

patch(4398,
String.raw`        Yt && It.push({
            borderLeftWidth: 0
        });`,
String.raw`        Yt && It.push({
            borderLeftWidth: 0
        }),
        e.kalite_karti && It.push(({
            yellow: {
                backgroundColor: '#fefce8',
                borderColor: '#facc15',
                borderLeftColor: '#ca8a04'
            },
            blue: {
                backgroundColor: '#eff6ff',
                borderColor: '#93c5fd',
                borderLeftColor: '#2563eb'
            },
            green: {
                backgroundColor: '#f0fdf4',
                borderColor: '#86efac',
                borderLeftColor: '#16a34a'
            },
            red: {
                backgroundColor: '#fef2f2',
                borderColor: '#fca5a5',
                borderLeftColor: '#dc2626'
            }
        })[e.qc_inspection?.tone] || {
            backgroundColor: '#fefce8',
            borderColor: '#facc15',
            borderLeftColor: '#ca8a04'
        }, {
            borderStyle: 'solid',
            borderWidth: 1,
            borderLeftWidth: 4
        });`,
'G4: kalite kartı zemin/kenar rengi');

fs.writeFileSync(file, s);
console.log(`\n${count} değişiklik yazıldı. CRLF=${CRLF}`);
