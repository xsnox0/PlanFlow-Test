// PlanFlow paket yaması: "Dosya Yönetimi" kenar çubuğundan kaldırılır (rota modülü 1745'te hidden: true)
// Kullanım: node dosya-yonetimi-gizle.js <AppEntry.js>  — eşleşme tam 1 kez olmalı, yoksa hiçbir şey yazılmaz.
const fs = require('fs');
const file = process.argv[2];
let s = fs.readFileSync(file, 'utf8');
const CRLF = s.includes('\r\n');
const nl = (t) => (CRLF ? t.replace(/\r?\n/g, '\r\n') : t);
const tail = (CRLF ? '\r\n' : '\n') + '}, 1745, [';
const b = s.indexOf(tail);
if (b < 0) throw new Error('modül 1745 yok');
const a = s.lastIndexOf('__d(function', b);
const body = s.slice(a, b);
const find = nl(String.raw`                name: "Dosya Y\xf6netimi",
                path: "/file-manager",`);
const repl = nl(String.raw`                name: "Dosya Y\xf6netimi",
                path: "/file-manager",
                hidden: !0,`);
if (body.includes(repl)) { console.log('zaten uygulanmış'); process.exit(0); }
const i = body.indexOf(find);
if (i < 0 || body.indexOf(find, i + 1) >= 0) throw new Error('Dosya Yönetimi rotası tam 1 kez bulunamadı');
s = s.slice(0, a) + body.slice(0, i) + repl + body.slice(i + find.length) + s.slice(b);
fs.writeFileSync(file, s);
console.log('tamam: Dosya Yönetimi kenar çubuğundan kaldırıldı');
