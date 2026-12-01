// PlanFlow paket yaması: Akış Tahtası'ndaki "🔬 Kalite x/y" düğmesi doğrudan kalite ekranına gitsin (modül 4381)
//   Önceden sağ tarafta yavaş açılan "kalite kayıtları" panelini (gt('kalite_kayitlari')) açıyordu.
//   Kullanıcı isteği (2026-11-29): kaliteye kolay geçiş; sağdaki yavaş/gereksiz veri gösterilmesin.
//   Kalite ekranından tahtaya tarayıcının Geri tuşuyla ya da kalite kaydındaki "Akış tahtası" bağlantısıyla dönülür.
// Kullanım: node kalite-gecis.js <AppEntry.js>  — eşleşme tam 1 kez olmalı, yoksa hiçbir şey yazılmaz.
const fs = require('fs');
const file = process.argv[2];
let s = fs.readFileSync(file, 'utf8');
const CRLF = s.includes('\r\n');
const ID = 4381;

function modRange(id) {
  const tail = (CRLF ? '\r\n' : '\n') + `}, ${id}, [`;
  const i = s.indexOf(tail);
  if (i < 0) throw new Error('modül yok: ' + id);
  if (s.indexOf(tail, i + 1) >= 0) throw new Error('modül iki kez: ' + id);
  return [s.lastIndexOf('__d(function', i), i];
}
function patch(id, find, repl, label) {
  const [a, b] = modRange(id);
  const body = s.slice(a, b);
  const first = body.indexOf(find);
  if (first < 0) throw new Error(`[${label}] bulunamadı`);
  if (body.indexOf(find, first + 1) >= 0) throw new Error(`[${label}] birden fazla eşleşme`);
  s = s.slice(0, a) + body.slice(0, first) + repl + body.slice(first + find.length) + s.slice(b);
  console.log('tamam:', label);
}

patch(ID,
  "onKaliteKapsamPress: () => gt('kalite_kayitlari'),",
  "onKaliteKapsamPress: () => o('/inspection'),",
  'Kalite düğmesi -> kalite ekranı');

fs.writeFileSync(file, s);
console.log('yazıldı.');
