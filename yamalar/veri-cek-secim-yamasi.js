// PlanFlow paket yaması: "Veri Çek" sayfasına onay kutuları (hangi veriler çekilsin)
//   - modül 4661 (VeriCekScreen): seçenekleri /test/veri-cek/secenekler'den alır, seçimi POST /test/veri-cek'e "secim" olarak gönderir
//   - seçim tarayıcıda hatırlanır (localStorage 'veriCekSecim')
// Önce veri-cek-yamasi.js uygulanmış olmalı (sıra: 1 -> 2 -> 3 -> bu).
// Kullanım: node veri-cek-secim-yamasi.js <AppEntry.js>  — her eşleşme tam 1 kez olmalı, yoksa hiçbir şey yazılmaz.
const fs = require('fs');
const file = process.argv[2];
let s = fs.readFileSync(file, 'utf8');
const CRLF = s.includes('\r\n');
const ID = 4661;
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
  if (s.slice(a, b).includes('veriCekSecim')) throw new Error('yama daha önce uygulanmış');
}

// 1) Stiller
patch(ID,
`        tamam: { color: '#15803d', fontWeight: 600, fontSize: 13, marginTop: 10 }
    }`,
`        tamam: { color: '#15803d', fontWeight: 600, fontSize: 13, marginTop: 10 },
        secUst: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, margin: '18px 0 4px' },
        kucuk: { marginLeft: 6, height: 28, padding: '0 10px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' },
        grup: { fontSize: 12, fontWeight: 700, color: '#334155', margin: '12px 0 6px' },
        izgara: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 6 },
        kutu: { display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 13, cursor: 'pointer', background: '#fff', lineHeight: '17px' },
        kutuAcik: { borderColor: '#a5b4fc', background: '#eef2ff' }
    }`,
'stiller');

// 2) Durum: seçenekler + seçim (seçim tarayıcıda hatırlanır)
patch(ID,
`          , s5 = R.useState(!1), basladi = s5[0], setBasladi = s5[1];`,
`          , s5 = R.useState(!1), basladi = s5[0], setBasladi = s5[1]
          , s6 = R.useState([]), secenekler = s6[0], setSecenekler = s6[1]
          , s7 = R.useState(null), secim = s7[0], setSecimHam = s7[1];
        var setSecim = function(x) {
            setSecimHam(x);
            try { localStorage.setItem('veriCekSecim', JSON.stringify(x)) } catch (e) {}
        };`,
'durum: seçenekler, seçim');

// 3) Seçenekleri yükle + seçim yardımcıları
patch(ID,
`        R.useEffect(function() { oku() }, [oku]);`,
`        R.useEffect(function() { oku() }, [oku]);
        R.useEffect(function() {
            fetch(API + '/test/veri-cek/secenekler').then(function(x) { return x.json() }).then(function(j) {
                var l = j && j.secenekler || [];
                var anahtarlar = l.map(function(x) { return x.anahtar });
                var kayitli = null;
                try { kayitli = JSON.parse(localStorage.getItem('veriCekSecim') || 'null') } catch (e) {}
                setSecenekler(l);
                setSecimHam(Array.isArray(kayitli) ? kayitli.filter(function(k) { return anahtarlar.indexOf(k) >= 0 }) : anahtarlar)
            }).catch(function() {})
        }, []);
        var secili = secim || [];
        var gruplar = [];
        secenekler.forEach(function(x) { if (gruplar.indexOf(x.grup) < 0) gruplar.push(x.grup) });
        // gerekli: ör. Akış Tahtası seçilince İş emirleri de seçilir; İş emirleri kaldırılınca Akış Tahtası da kalkar
        var gerekenler = function(k) {
            return secenekler.filter(function(x) { return x.anahtar === k && x.gerekli }).map(function(x) { return x.gerekli })
        };
        var degistir = function(k, acik) {
            var yeni = secili.filter(function(x) { return x !== k });
            if (acik) {
                yeni.push(k);
                gerekenler(k).forEach(function(g) { if (yeni.indexOf(g) < 0) yeni.push(g) })
            } else yeni = yeni.filter(function(x) { return gerekenler(x).indexOf(k) < 0 });
            setSecim(yeni)
        };
        var bos = secenekler.length > 0 && secili.length === 0;`,
'seçenekleri yükle');

// 4) Gönder: seçim boşsa gönderme; seçimi isteğe ekle
patch(ID,
`            if (calisiyor || !email.trim() || !sifre) return;`,
`            if (calisiyor || !email.trim() || !sifre || bos) return;`,
'gönder: boş seçim');
patch(ID,
`body: JSON.stringify({ email: email.trim(), sifre: sifre }) })`,
`body: JSON.stringify(secim ? { email: email.trim(), sifre: sifre, secim: secim } : { email: email.trim(), sifre: sifre }) })`,
'gönder: secim');

// 5) Bilgi notu
patch(ID,
`'Çekilenler: tüm kayıt listeleri, her iş emrinin Akış Tahtası (kartlar, hareketler, kalite onayları) ve iş emri fotoğrafları/ekleri (Dosya Yönetimi çekilmez). Daha önce inmiş fotoğraflar tekrar indirilmez.`,
`'Çekmek istediğiniz verileri aşağıdan seçin. Yalnızca seçilenler güncellenir; seçilmeyenler test ortamında olduğu gibi kalır. Akış Tahtası seçilirse iş emirleri de çekilir. Dosya Yönetimi çekilmez. Daha önce inmiş fotoğraflar tekrar indirilmez.`,
'bilgi notu');

// 6) Onay kutuları (şifrenin altında) + buton boş seçimde pasif
patch(ID,
`                h('div', null,
                    h('button', { type: 'submit', style: Object.assign({}, C.buton, calisiyor || !email.trim() || !sifre ? C.butonPasif : null), disabled: calisiyor || !email.trim() || !sifre }, calisiyor ? 'Veri çekiliyor…' : 'Veri çek'),`,
`                secenekler.length ? h('div', null,
                    h('div', { style: C.secUst },
                        h('span', { style: Object.assign({}, C.etiket, { margin: 0 }) }, 'Çekilecek veriler (' + secili.length + '/' + secenekler.length + ')'),
                        h('span', null,
                            h('button', { type: 'button', style: C.kucuk, disabled: calisiyor, onClick: function() { setSecim(secenekler.map(function(x) { return x.anahtar })) } }, 'Tümünü seç'),
                            h('button', { type: 'button', style: C.kucuk, disabled: calisiyor, onClick: function() { setSecim([]) } }, 'Hiçbirini seçme'))),
                    gruplar.map(function(g) {
                        return h('div', { key: g },
                            h('div', { style: C.grup }, g),
                            h('div', { style: C.izgara }, secenekler.filter(function(x) { return x.grup === g }).map(function(x) {
                                var acik = secili.indexOf(x.anahtar) >= 0;
                                return h('label', { key: x.anahtar, style: Object.assign({}, C.kutu, acik ? C.kutuAcik : null, calisiyor ? C.butonPasif : null) },
                                    h('input', { type: 'checkbox', checked: acik, disabled: calisiyor, style: { margin: 0, flexShrink: 0 }, onChange: function(ev) { degistir(x.anahtar, ev.target.checked) } }),
                                    h('span', null, x.ad))
                            })))
                    }),
                    bos ? h('div', { style: C.hata }, 'En az bir veri seçin.') : null
                ) : null,
                h('div', null,
                    h('button', { type: 'submit', style: Object.assign({}, C.buton, calisiyor || !email.trim() || !sifre || bos ? C.butonPasif : null), disabled: calisiyor || !email.trim() || !sifre || bos }, calisiyor ? 'Veri çekiliyor…' : 'Veri çek'),`,
'onay kutuları');

fs.writeFileSync(file, s);
console.log('yazıldı.');
