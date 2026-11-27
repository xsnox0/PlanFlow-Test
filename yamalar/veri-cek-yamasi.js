// PlanFlow paket yaması: kenar çubuğuna "Veri Çek" sayfası
//   - modül 1745 (rotalar / kenar çubuğu): Dashboard'un altına "Veri Çek" (/veri-cek)
//   - modül 1746 (ekran kaydı): VeriCekScreen -> yeni modül 4661
//   - yeni modül 4661: VeriCekScreen (test sunucusundaki /test/veri-cek uç noktasını kullanır)
// Kullanım: node veri-cek-yamasi.js <AppEntry.js>  — her eşleşme tam 1 kez olmalı, yoksa hiçbir şey yazılmaz.
const fs = require('fs');
const file = process.argv[2];
let s = fs.readFileSync(file, 'utf8');
const CRLF = s.includes('\r\n');
const NEW_ID = 4661;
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
if (s.includes(`}, ${NEW_ID}, [`)) throw new Error(`modül ${NEW_ID} zaten var (yama daha önce uygulanmış)`);

// 1) Kenar çubuğu rotası: "Sistem Yönetimi" (SİSTEM) bölümünde, Yedekleme'nin altında
//    (kenar çubuğu yalnızca Dashboard'u ve kategorilerin alt öğelerini çiziyor)
patch(1745,
`                component: "YedeklemeScreen",
                icon: "database-export-outline",
                module: "backup"
            }]`,
`                component: "YedeklemeScreen",
                icon: "database-export-outline",
                module: "backup"
            }, {
                name: "Veri Çek",
                path: "/veri-cek",
                component: "VeriCekScreen",
                icon: "database-import",
                module: "backup"
            }]`,
'kenar çubuğu: Veri Çek rotası (SİSTEM)');

// 2) Ekran kaydı
patch(1746,
`        UretimHolleriScreen: ye.UretimHolleriScreen
    }`,
`        UretimHolleriScreen: ye.UretimHolleriScreen,
        VeriCekScreen: r(${NEW_ID}).VeriCekScreen
    }`,
'ekran kaydı: VeriCekScreen');

// 3) Yeni modül: VeriCekScreen (react-dom üzerinde düz HTML öğeleri)
const MODULE = `__d(function(g, r, i, a, m, e, d) {
    "use strict";
    Object.defineProperty(e, '__esModule', {
        value: !0
    }),
    Object.defineProperty(e, "VeriCekScreen", {
        enumerable: !0,
        get: function() {
            return V
        }
    });
    var R = r(d[0])
      , h = R.createElement
      , API = 'undefined' != typeof location ? location.protocol + '//' + location.hostname + ':5000' : 'http://localhost:5000'
      , C = {
        sayfa: { padding: 32, maxWidth: 760, width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', color: '#0f172a', overflowY: 'auto' },
        baslik: { fontSize: 28, fontWeight: 800, margin: '0 0 6px' },
        alt: { fontSize: 14, color: '#475569', margin: '0 0 22px', lineHeight: '20px' },
        kart: { background: '#fff', border: '1px solid #e4e7ed', borderRadius: 12, padding: 24, marginBottom: 16 },
        bilgi: { display: 'flex', gap: 10, fontSize: 13, padding: '3px 0' },
        k: { width: 120, color: '#64748b', flexShrink: 0 },
        v: { fontWeight: 600, fontFamily: 'JetBrains Mono, monospace', fontSize: 12.5 },
        not: { fontSize: 12.5, color: '#1e40af', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 8, padding: '10px 12px', marginTop: 14, lineHeight: '18px' },
        etiket: { display: 'block', fontSize: 11, fontWeight: 700, letterSpacing: .5, color: '#64748b', textTransform: 'uppercase', margin: '14px 0 6px' },
        girdi: { width: '100%', boxSizing: 'border-box', height: 40, border: '1px solid #cbd5e1', borderRadius: 8, padding: '0 12px', fontSize: 14, fontFamily: 'inherit', outline: 'none' },
        buton: { marginTop: 18, height: 42, padding: '0 22px', border: 0, borderRadius: 8, color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)' },
        butonPasif: { opacity: .55, cursor: 'default' },
        ikinci: { marginLeft: 10, height: 42, padding: '0 18px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', fontWeight: 600, cursor: 'pointer' },
        gunluk: { background: '#0f172a', color: '#e2e8f0', borderRadius: 8, padding: 14, fontSize: 12, lineHeight: '18px', fontFamily: 'JetBrains Mono, monospace', whiteSpace: 'pre-wrap', maxHeight: 320, overflowY: 'auto', margin: 0 },
        hata: { color: '#b91c1c', fontWeight: 600, fontSize: 13, marginTop: 10 },
        tamam: { color: '#15803d', fontWeight: 600, fontSize: 13, marginTop: 10 }
    }
      , T = function(t) {
        if (!t) return '—';
        try {
            return new Date(t).toLocaleString('tr-TR')
        } catch (e) {
            return String(t)
        }
    }
      , V = function() {
        var s1 = R.useState(''), email = s1[0], setEmail = s1[1]
          , s2 = R.useState(''), sifre = s2[0], setSifre = s2[1]
          , s3 = R.useState(null), durum = s3[0], setDurum = s3[1]
          , s4 = R.useState(null), istekHata = s4[0], setIstekHata = s4[1]
          , s5 = R.useState(!1), basladi = s5[0], setBasladi = s5[1];
        var oku = R.useCallback(function() {
            return fetch(API + '/test/veri-cek/durum').then(function(x) { return x.json() }).then(function(j) { setDurum(j); return j }).catch(function() { setIstekHata('Test sunucusuna ulaşılamadı (' + API + ')') })
        }, []);
        R.useEffect(function() { oku() }, [oku]);
        var calisiyor = !!(durum && durum.calisiyor);
        R.useEffect(function() {
            if (!calisiyor) return;
            var t = setInterval(oku, 1000);
            return function() { clearInterval(t) }
        }, [calisiyor, oku]);
        var gonder = function(ev) {
            ev && ev.preventDefault && ev.preventDefault();
            if (calisiyor || !email.trim() || !sifre) return;
            setIstekHata(null);
            fetch(API + '/test/veri-cek', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), sifre: sifre }) })
              .then(function(x) { return x.json() })
              .then(function(j) { if (!j.success) setIstekHata(j.error || 'Başlatılamadı'); else setBasladi(!0); setSifre(''); return oku() })
              .catch(function() { setIstekHata('Test sunucusuna ulaşılamadı (' + API + ')') })
        };
        var bitti = basladi && durum && !durum.calisiyor && durum.bitti;
        return h('div', { style: C.sayfa },
            h('h1', { style: C.baslik }, 'Veri Çek'),
            h('p', { style: C.alt }, 'Gerçek PlanFlow sunucusundaki verileri bu test ortamına çeker. Yalnızca okuma yapılır: gerçek sistemde hiçbir kayıt oluşturulmaz, değiştirilmez veya silinmez.'),
            h('div', { style: C.kart },
                h('div', { style: C.bilgi }, h('span', { style: C.k }, 'Kaynak sunucu'), h('span', { style: C.v }, durum ? durum.kaynak : '…')),
                h('div', { style: C.bilgi }, h('span', { style: C.k }, 'Son aktarım'), h('span', { style: C.v }, durum && durum.son_aktarim ? T(durum.son_aktarim.tarih) : '—')),
                h('div', { style: C.not }, 'Çekilenler: tüm kayıt listeleri, her iş emrinin Akış Tahtası (kartlar, hareketler, kalite onayları) ve iş emri fotoğrafları/ekleri (Dosya Yönetimi çekilmez). Daha önce inmiş fotoğraflar tekrar indirilmez. Bağlantı koparsa otomatik yeniden bağlanır. Çekmeden önce mevcut test verisi otomatik yedeklenir. Gerçek sistemden okunan iş emirlerinde tahta gerçek kartlarla değiştirilir. Şifreniz kaydedilmez.')
            ),
            h('form', { style: C.kart, onSubmit: gonder, autoComplete: 'off' },
                h('label', { style: C.etiket, htmlFor: 'vc-eposta' }, 'PlanFlow e-posta'),
                h('input', { id: 'vc-eposta', type: 'email', style: C.girdi, value: email, disabled: calisiyor, placeholder: 'ad.soyad@sirket.com', onChange: function(ev) { setEmail(ev.target.value) } }),
                h('label', { style: C.etiket, htmlFor: 'vc-sifre' }, 'PlanFlow şifre'),
                h('input', { id: 'vc-sifre', type: 'password', style: C.girdi, value: sifre, disabled: calisiyor, autoComplete: 'new-password', onChange: function(ev) { setSifre(ev.target.value) } }),
                h('div', null,
                    h('button', { type: 'submit', style: Object.assign({}, C.buton, calisiyor || !email.trim() || !sifre ? C.butonPasif : null), disabled: calisiyor || !email.trim() || !sifre }, calisiyor ? 'Veri çekiliyor…' : 'Veri çek'),
                    calisiyor ? h('button', { type: 'button', style: C.ikinci, onClick: function() { fetch(API + '/test/veri-cek/durdur', { method: 'POST' }).then(oku) } }, 'Durdur') : null,
                    bitti && !durum.hata ? h('button', { type: 'button', style: C.ikinci, onClick: function() { location.reload() } }, 'Sayfayı yenile') : null
                ),
                istekHata ? h('div', { style: C.hata }, istekHata) : null,
                bitti && durum.hata ? h('div', { style: C.hata }, 'Hata: ' + durum.hata) : null,
                bitti && !durum.hata ? h('div', { style: C.tamam }, 'Veriler çekildi. Güncel verileri görmek için sayfayı yenileyin.') : null
            ),
            durum && durum.log && durum.log.length ? h('div', { style: C.kart }, h('label', { style: Object.assign({}, C.etiket, { marginTop: 0 }) }, calisiyor ? 'İlerleme' : 'Son çalıştırma'), h('pre', { style: C.gunluk }, durum.log.join('\\n'))) : null
        )
    }
}, ${NEW_ID}, [36]);
`;
const END = (CRLF ? '\r\n' : '\n') + '__r(3);';
const endIdx = s.lastIndexOf(END);
if (endIdx < 0 || s.indexOf(END) !== endIdx) throw new Error('paket sonu (__r(3)) bulunamadı veya birden fazla');
s = s.slice(0, endIdx) + (CRLF ? '\r\n' : '\n') + nl(MODULE).replace(/\r?\n$/, '') + s.slice(endIdx);
console.log('tamam: yeni modül', NEW_ID, 'VeriCekScreen');

fs.writeFileSync(file, s);
console.log('yazıldı.');
