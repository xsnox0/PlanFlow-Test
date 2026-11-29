// PlanFlow paket yaması: farenin orta tuşu (tekerlek tıklaması) yeni sekmede açsın
//   Arayüzde gerçek bağlantı (<a href>) yok; sayfa geçişleri kendi yönlendiricisiyle (modül 1744, R) yapılıyor.
//   Bu yüzden tarayıcının "orta tuşla yeni sekmede aç" özelliği hiçbir yerde çalışmıyordu.
//
//   Nasıl çalışır:
//   - Orta tuşla tıklanabilir bir öğeye (fare imleci el işareti olan) basılınca, uygulamaya o öğeye
//     normal tıklanmış gibi bir tıklama gönderilir.
//   - Bu tıklama sırasında yönlendirici çağrılırsa sayfa değişmez; adres yeni sekmede açılır.
//   - Tıklama sırasında sunucuya işlem gitmez: socket olayları (modül 1736, socket.io emit) ve
//     GET dışı fetch istekleri engellenir. Yani orta tuş kaydet/sil/kaliteye gönder gibi bir işlem yapamaz.
//   - Gerçek bağlantılarda ve yazı alanlarında tarayıcının kendi davranışı kalır.
//   - Tıklanabilir öğede orta tuşla çıkan otomatik kaydırma simgesi gösterilmez.
// Kullanım: node orta-tus-yeni-sekme.js <AppEntry.js>  — her eşleşme tam 1 kez olmalı, yoksa hiçbir şey yazılmaz.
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
if (s.includes('__pfYeniSekme')) throw new Error('yama daha önce uygulanmış');

// 1) socket.io emit: orta tuş tıklaması sürerken sunucuya olay gönderme
patch(1736,
`        emit(s, ...i) {
            var o, h, c;
            if (n.hasOwnProperty(s))`,
`        emit(s, ...i) {
            var o, h, c;
            if ("undefined" != typeof window && window.__pfYeniSekme && window.__pfYeniSekme.senkron)
                return window.__pfYeniSekme.engellenen = (window.__pfYeniSekme.engellenen || 0) + 1,
                this;
            if (n.hasOwnProperty(s))`,
'socket emit: orta tuşta engelle');

// 2) Yönlendirici: orta tuş tıklamasından gelen sayfa geçişi yeni sekmede açılır
patch(1744,
`          , R = (e, t=!1) => {
            if (y(e),`,
`          , R = (e, t=!1) => {
            if (!t && "undefined" != typeof window && window.__pfYeniSekme)
                return window.__pfYeniSekme.acildi = !0,
                void window.open(e, "_blank");
            if (y(e),`,
'yönlendirici: yeni sekme');

// 3) Orta tuş dinleyicisi (modül 1744 yüklenince bir kez kurulur)
patch(1744,
`      , u = ({children: e}) => {
        const [i,u] = (0,`,
`      , pfOrtaTus = function() {
        if ("undefined" == typeof window || "undefined" == typeof document || window.__pfOrtaTus)
            return;
        window.__pfOrtaTus = !0;
        // tıklanabilir öğe: imleci el işareti olan en yakın üst öğe. Gerçek bağlantı ve yazı alanında null (tarayıcı karar verir)
        var bul = function(el) {
            for (var x = el; x && 1 === x.nodeType && x !== document.body; x = x.parentElement) {
                if ('A' === x.tagName && x.getAttribute('href'))
                    return null;
                if (/^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName) || x.isContentEditable)
                    return null;
                if ('pointer' === getComputedStyle(x).cursor)
                    return x;
            }
            return null
        };
        document.addEventListener('mousedown', function(ev) {
            1 === ev.button && bul(ev.target) && ev.preventDefault()
        }, !0);
        document.addEventListener('auxclick', function(ev) {
            if (1 !== ev.button || !bul(ev.target))
                return;
            ev.preventDefault();
            ev.stopPropagation();
            var d = {
                senkron: !0,
                acildi: !1
            };
            window.__pfYeniSekme = d;
            var f = window.fetch;
            window.fetch = function(u, o) {
                var m = o && o.method || u && u.method || 'GET';
                return /^GET$/i.test(m) ? f.apply(this, arguments) : Promise.reject(new Error('Orta tuş: işlem gönderilmedi'))
            };
            try {
                ev.target.dispatchEvent(new MouseEvent('click', {
                    bubbles: !0,
                    cancelable: !0,
                    view: window,
                    button: 0,
                    clientX: ev.clientX,
                    clientY: ev.clientY,
                    screenX: ev.screenX,
                    screenY: ev.screenY
                }))
            } finally {
                d.senkron = !1;
                window.fetch = f;
                // geç gelen sayfa geçişi de kısa süre yeni sekmeye gider
                setTimeout(function() {
                    window.__pfYeniSekme === d && (window.__pfYeniSekme = null)
                }, 400)
            }
        }, !0)
    }
      , pfOrtaTusKur = pfOrtaTus()
      , u = ({children: e}) => {
        const [i,u] = (0,`,
'orta tuş dinleyicisi');

fs.writeFileSync(file, s);
console.log('yazıldı.');
