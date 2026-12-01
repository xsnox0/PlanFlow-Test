// PlanFlow paket yaması: uzak "dar mod" (window.__pfDar varken) — yalnızca Akış Tahtası + kalite ekranı
//   window.__pfDar'ı uzak erişim kapısı (test-sunucu/uzak-kapi.js) sayfaya ekler; yerel kullanımda yoktur, hiçbir şey değişmez.
//   - modül 1747 (uygulama kabuğu): kenar menüsü, üst çubuk ve mobil alt çubuk gizlenir
//   - modül 1744 (yönlendirici, R): izinli olmayan adrese geçiş istenirse Akış Tahtası'na gider
// Önce orta-tus-yeni-sekme.js uygulanmış olmalı (sıra: ... 9 -> bu).
// Kullanım: node dar-mod.js <AppEntry.js>  — her eşleşme tam 1 kez olmalı, yoksa hiçbir şey yazılmaz.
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
if (s.includes('pfDarMi')) throw new Error('yama daha önce uygulanmış');

const DAR = `("undefined" != typeof window && !!window.__pfDar)`;

// 1) Kabuk: kenar menüsü yok
patch(1747,
`            }) : null, (0,
            R.jsx)(B.AppShellSidebar, {`,
`            }) : null, /* pfDarMi */ ${DAR} ? null : (0,
            R.jsx)(B.AppShellSidebar, {`,
'kabuk: kenar menüsü');

// 2) Kabuk: üst çubuk yok
patch(1747,
`                children: [he ? null : (0,
                R.jsx)(B.AppShellTopbar, {`,
`                children: [he || ${DAR} ? null : (0,
                R.jsx)(B.AppShellTopbar, {`,
'kabuk: üst çubuk');

// 3) Kabuk: mobil alt çubuk yok
patch(1747,
`            }), null, null, null, oe ? (0,
            R.jsx)(M.MobileBottomBar, {`,
`            }), null, null, null, oe && !${DAR} ? (0,
            R.jsx)(M.MobileBottomBar, {`,
'kabuk: mobil alt çubuk');

// 4) Yönlendirici: yalnızca izinli adresler
patch(1744,
`          , R = (e, t=!1) => {
            if (!t && "undefined" != typeof window && window.__pfYeniSekme)`,
`          , R = (e, t=!1) => {
            ${DAR} && !window.__pfDar.izinli(e) && (e = window.__pfDar.ana);
            if (!t && "undefined" != typeof window && window.__pfYeniSekme)`,
'yönlendirici: dar mod');

fs.writeFileSync(file, s);
console.log('yazıldı.');
