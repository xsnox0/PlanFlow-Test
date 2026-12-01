// PlanFlow paket yaması: "Kaliteye gönder" kalite OPERASYONUNA (2026-12-01, ekip kararı)
//   Fikir (Mertkan / ekip notu): kalite hem operasyon (rotadaki "Ara Kalite") hem üretim operasyonunun içinde bir faz.
//   Parça kalite operasyonuna gider (planlama / PDF'teki kalite operasyonu ile aynı yer); üretildiği operasyonun
//   KALİTE fazında yalnızca bir referans (yer tutucu) görünür, ekstra kart hissi vermez. Onaylanınca "Teslim al".
//
//   - 4408 (kart penceresi): "Kaliteye gönder" alanı gerçek sistemdeki "Ara Kalite Kontrol" sorusunu sorar:
//       "Hedef adım: <kalite operasyonu>", tezgah durdurulmalı/bekletilmeli mi? -> "Hayır, gönder" / "Evet, tezgah bekliyor".
//       İstek: board:quality_check { kaliteye_gonder, hedef_adim, ayar_kontrolu, sebep }. Hedef yoksa eski davranış (aynı sütun).
//       Onaylanmış kalite kartında "Teslim al" aksiyonu (board:quality_check { kalite_teslim_al }).
//   - 4397 (sütun): üretim operasyonunun KALİTE fazında, başka sütundaki (kalite operasyonundaki) kalite kartları için
//       kesik çizgili referans satırı: "🔍 1 adet → Ara Kalite · İnceleme Bekliyor". Tıklayınca kalite kartı açılır.
//   - 4398 (kart): kalite operasyonundaki kalite kartında "← <üretildiği operasyon>" satırı (+ "tezgah bekliyor").
//   Hedef seçimi (istemci ve sunucu aynı kural): iş emrinin ara kalite adımı (tip quality/kalite, Giriş/Son kontrol değil),
//   Tesviye'den önceki kalite adımları arayüzde gizli olduğundan hariç; kaynaktan sonraki ilk, yoksa ilk.
// Sunucu: test-sunucu/akis-tahtasi.js (kaliteHedefi, kaliteyeGonder, Teslim al, hurda/yeniden işlem kaynağa).
// Önce kaliteye-gonder-sebep.js (8), kalite-karti-kucult.js (5) ve kart-ferah.js (13) uygulanmış olmalı.
// Kullanım: node kalite-operasyon.js <AppEntry.js>  — her eşleşme tam 1 kez olmalı, yoksa hiçbir şey yazılmaz.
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
  if (s.slice(a, b).includes('kgHedef')) throw new Error('yama daha önce uygulanmış');
}

// ===================== 4408: kart penceresi =====================
// 1) Hedef kalite operasyonu + gönderme (ayar kontrolü ile)
patch(4408,
`          , kgGonder = () => {
            const sb = (kg || '').trim();
            I.qualityCheck({
                source_card_id: G._id,
                work_order_id: B,
                kaliteye_gonder: !0,
                quantity: 1,
                ...sb ? {
                    sebep: sb
                } : {}
            }),`,
`          , kgHedef = () => {
            // iş emrinin görünür ara kalite operasyonu (sunucudaki kaliteHedefi ile aynı kural)
            const st = (N?.steps || []).slice().sort( (a, b) => Number(a.sequence) - Number(b.sequence))
              , ad = x => String(x?.operation_name || x?.name || '').toLocaleLowerCase('tr-TR').replace(/ı/g, 'i')
              , tes = st.findIndex(x => x?.is_tesviye || ad(x).includes('tesviye'))
              , ak = x => {
                const q = String(x?.qc_type || '').toLowerCase();
                if ('final' === q || 'input' === q || 'final' === String(x?.type || '').toLowerCase())
                    return !1;
                return h.KALITE_STEP_TYPES.has(String(x?.type || x?.qc_type || '').toLowerCase()) || /kalite|ara kontrol/.test(ad(x))
            }
              , gor = st.filter( (x, i) => ak(x) && (tes < 0 || i > tes))
              , ky = Number(G?.step_sequence);
            return gor.find(x => Number(x.sequence) > ky) || gor[0] || null
        }
          , kgGonder = ay => {
            const sb = (kg || '').trim()
              , hd = kgHedef();
            I.qualityCheck({
                source_card_id: G._id,
                work_order_id: B,
                kaliteye_gonder: !0,
                quantity: 1,
                ...sb ? {
                    sebep: sb
                } : {},
                ...hd ? {
                    hedef_adim: Number(hd.sequence)
                } : {},
                ...ay ? {
                    ayar_kontrolu: !0
                } : {}
            }),`,
'pencere: hedef + gönder');

// 2) Teslim al aksiyonu (onaylanmış kalite kartı)
patch(4408,
`        G.kalite_karti || G.is_fire || 'hazirlik' === (G.category || 'uretim') || h.KALITE_STEP_TYPES.has(`,
`        G.kalite_karti && 'onaylandi' === G.kalite_durum && ce.push({
            id: 'teslim_al',
            icon: '↩',
            label: 'Teslim al',
            hint: 'üretildiği operasyona döner',
            onPress: () => {
                I.qualityCheck({
                    source_card_id: G._id,
                    work_order_id: B,
                    kalite_teslim_al: !0
                }),
                n()
            }
        }),
        G.kalite_karti || G.is_fire || 'hazirlik' === (G.category || 'uretim') || h.KALITE_STEP_TYPES.has(`,
'pencere: Teslim al');

// 3) Gönderme alanı: "Ara Kalite Kontrol" sorusu
patch(4408,
`                            children: 'Kaliteye gönder · 1 adet'
                        }), (0,`,
`                            children: 'Kaliteye gönder · 1 adet'
                        }), (0,
                        E.jsx)(i.default, {
                            style: {
                                fontSize: 12,
                                color: '#78350f'
                            },
                            children: kgHedef() ? 'Hedef adım: ' + ((0,
                            h.stepDisplayName)(kgHedef()) || 'Kalite') + '  ·  parça bu kalite operasyonuna gider, burada referansı kalır' : 'Bu iş emrinde kalite operasyonu yok: parça bu sütunun KALİTE bölümüne düşer'
                        }), (0,
                        E.jsx)(i.default, {
                            style: {
                                fontSize: 12,
                                fontWeight: '600',
                                color: '#0f172a'
                            },
                            children: 'Ara kalite kontrol sürecinde tezgahın durdurulmasını ya da bekletilmesini gerektiren bir durum var mı?'
                        }), (0,`,
'pencere: soru metni');

// 4) Enter = "Hayır, gönder"
patch(4408,
`                                'Enter' === ev.key ? (ev.preventDefault(),
                                kgGonder()) :`,
`                                'Enter' === ev.key ? (ev.preventDefault(),
                                kgGonder(!1)) :`,
'pencere: Enter');

// 5) Butonlar: Vazgeç / Hayır, gönder / Evet, tezgah bekliyor
patch(4408,
`                            E.jsx)('button', {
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
                            })]`,
`                            E.jsx)('button', {
                                type: 'button',
                                onClick: () => kgGonder(!1),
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
                                children: 'Hayır, gönder'
                            }), (0,
                            E.jsx)('button', {
                                type: 'button',
                                onClick: () => kgGonder(!0),
                                title: 'Kalite birimine aktarılır, talep kalite ekranında en üstte durur ve karar verilene dek yanıp söner',
                                style: {
                                    height: 32,
                                    padding: '0 14px',
                                    borderRadius: 6,
                                    border: 0,
                                    backgroundColor: '#dc2626',
                                    color: '#fff',
                                    fontSize: 13,
                                    fontWeight: 700,
                                    fontFamily: 'inherit',
                                    cursor: 'pointer'
                                },
                                children: 'Evet, tezgah bekliyor'
                            })]`,
'pencere: butonlar');

// ===================== 4397: sütun — KALİTE fazında referans =====================
patch(4397,
`          , {kaliteOnaylari: Te, events: Re} = (0,
        E.useBoardState)(xe)`,
`          , {kaliteOnaylari: Te, events: Re} = (0,
        E.useBoardState)(xe)
          , pfTum = (0,
        h.useAppSelector)(e => e.board?.byWoId?.[xe]?.cards ?? S)
          , pfAdimlar = (0,
        h.useAppSelector)(e => e.board?.byWoId?.[xe]?.work_order?.steps ?? S)`,
'sütun: tüm kartlar');

patch(4397,
`                      , kq = n.filter(e => e.kalite_karti && !e.is_fire).sort( (e, t) => String(e.created_at || '').localeCompare(String(t.created_at || '')));
                    if (0 === e.length && 0 === s.length && 0 === kq.length && !ge)`,
`                      , kq = n.filter(e => e.kalite_karti && !e.is_fire).sort( (e, t) => String(e.created_at || '').localeCompare(String(t.created_at || '')))
                      , kr = (pfTum || []).filter(e => e && e.kalite_karti && !e.is_fire && Number(e.step_sequence) !== de && Number(e.source_step_sequence ?? e.step_sequence) === de && (pfAdimlar || []).some(t => Number(t.sequence) === Number(e.step_sequence) && ['quality', 'kalite'].includes(String(t.type || '').toLowerCase()))).sort( (e, t) => String(e.created_at || '').localeCompare(String(t.created_at || '')));
                    if (0 === e.length && 0 === s.length && 0 === kq.length && 0 === kr.length && !ge)`,
'sütun: referanslar');

patch(4397,
`                    }, e._id)
                      , u = (e, t, l, n) => {`,
`                    }, e._id)
                      , pfRef = e => {
                        const t = (pfAdimlar || []).find(t => Number(t.sequence) === Number(e.step_sequence))
                          , o = t ? (0,
                        p.stepDisplayName)(t) || 'Kalite' : 'Kalite'
                          , l = e.qc_inspection || {}
                          , n = ({
                            blue: ['#2563eb', '#eff6ff', '#1d4ed8'],
                            green: ['#16a34a', '#f0fdf4', '#15803d'],
                            red: ['#dc2626', '#fef2f2', '#b91c1c']
                        })[l.tone] || ['#ca8a04', '#fefce8', '#a16207'];
                        return (0,
                        T.jsxs)('div', {
                            'data-class': 'kalite-referans',
                            title: 'Bu operasyondan ' + e.quantity + ' adet kalite operasyonunda (' + o + '). Tıklayınca kalite kartı açılır.' + ('onaylandi' === e.kalite_durum ? ' Onaylandı: kartın penceresinden "Teslim al".' : ''),
                            onClick: () => q(e),
                            style: {
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '6px 8px',
                                marginBottom: 6,
                                border: '1px dashed #cbd5e1',
                                borderLeft: '3px solid ' + n[0],
                                borderRadius: 6,
                                background: 'rgba(248,250,252,.9)',
                                fontSize: 11.5,
                                color: '#475569',
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden'
                            },
                            children: [(0,
                            T.jsx)('span', {
                                children: '🔍'
                            }), (0,
                            T.jsx)('b', {
                                style: {
                                    color: '#0f172a'
                                },
                                children: e.quantity + ' adet'
                            }), (0,
                            T.jsx)('span', {
                                style: {
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis'
                                },
                                children: '→ ' + o
                            }), e.ayar_kontrolu ? (0,
                            T.jsx)('span', {
                                title: 'Tezgah bekliyor (ayar kontrolü)',
                                style: {
                                    color: '#dc2626',
                                    fontWeight: 700
                                },
                                children: '⏸'
                            }) : null, (0,
                            T.jsx)('span', {
                                style: {
                                    marginLeft: 'auto',
                                    padding: '1px 6px',
                                    borderRadius: 4,
                                    fontSize: 10,
                                    fontWeight: 700,
                                    color: n[2],
                                    background: n[1],
                                    border: '1px solid ' + n[0] + '55',
                                    flexShrink: 0
                                },
                                children: 'onaylandi' === e.kalite_durum ? 'Onaylandı · teslim al' : l.label || 'İnceleme Bekliyor'
                            })]
                        }, 'ref-' + e._id)
                    }
                      , u = (e, t, l, n) => {`,
'sütun: referans satırı');

patch(4397,
`'bekliyor', 'gray'), kq.length > 0 ? (0,`,
`'bekliyor', 'gray'), kq.length + kr.length > 0 ? (0,`,
'sütun: KALİTE bölümü koşulu');

patch(4397,
`                                T.jsx)(r.default, {
                                    style: W.sectionCount,
                                    children: kq.length
                                })]
                            }), (0,
                            T.jsx)(o.default, {
                                style: W.sectionBody,
                                children: kq.map(c)
                            })]`,
`                                T.jsx)(r.default, {
                                    style: W.sectionCount,
                                    children: kq.length + kr.length
                                })]
                            }), (0,
                            T.jsx)(o.default, {
                                style: W.sectionBody,
                                children: [...kq.map(c), ...kr.map(pfRef)]
                            })]`,
'sütun: KALİTE bölümü içerik');

// ===================== 4398: kart — kalite operasyonundaki kartta kaynak =====================
patch(4398,
`            }), Mt || _e || pe || e.kalite_karti || e.yeniden_islem || !e.notes ? null : (0,`,
`            }), e.kalite_karti && null != e.source_step_sequence && Number(e.source_step_sequence) !== Number(e.step_sequence) && e.qc_inspection?.prev_step_name ? (0,
            E.jsx)(r.default, {
                dataSet: {
                    class: 'card-kalite-kaynak'
                },
                numberOfLines: 1,
                style: {
                    fontSize: 10.5,
                    fontWeight: '600',
                    color: e.ayar_kontrolu ? '#b91c1c' : f.BOARD_THEME.text3
                },
                children: '← ' + e.qc_inspection.prev_step_name + (e.ayar_kontrolu ? '  ·  ⏸ tezgah bekliyor' : '')
            }) : null, Mt || _e || pe || e.kalite_karti || e.yeniden_islem || !e.notes ? null : (0,`,
'kart: kaynak operasyon satırı');

fs.writeFileSync(file, s);
console.log('yazıldı.');
