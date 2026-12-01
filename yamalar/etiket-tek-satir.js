// PlanFlow paket yaması: kart etiketleri (tezgah, kişi, hol) tek satırda (modül 4398, BoardCard stilleri)
//   Kişi etiketi otomatik dolunca (en son işlem yapan) tezgah + kişi dar sütuna sığmayıp ikinci satıra kırılıyor,
//   kartlar kalınlaşıyordu (kullanıcı: "kartların kalınlığı çok artmış", 2026-11-29).
//   Şimdi: etiket satırı kırılmaz; etiketler daralır, yazı "…" ile kısalır. Bütün kartlar için geçerli.
// Kullanım: node etiket-tek-satir.js <AppEntry.js>  — her eşleşme tam 1 kez olmalı, yoksa hiçbir şey yazılmaz.
const fs = require('fs');
const file = process.argv[2];
let s = fs.readFileSync(file, 'utf8');
const CRLF = s.includes('\r\n');
const nl = (t) => (CRLF ? t.replace(/\r?\n/g, '\r\n') : t);
const ID = 4398;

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

patch(ID,
`        tagsRow: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 4,`,
`        tagsRow: {
            flexDirection: 'row',
            flexWrap: 'nowrap',
            overflow: 'hidden',
            gap: 4,`,
'etiket satırı kırılmaz');

patch(ID,
`        tag: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,`,
`        tag: {
            flexDirection: 'row',
            alignItems: 'center',
            flexShrink: 1,
            minWidth: 0,
            gap: 4,`,
'etiket daralabilir');

patch(ID,
`        tagText: {
            color: f.BOARD_THEME.text2,
            fontSize: 10,`,
`        tagText: {
            flexShrink: 1,
            minWidth: 0,
            color: f.BOARD_THEME.text2,
            fontSize: 10,`,
'etiket yazısı kısalır');

fs.writeFileSync(file, s);
console.log('yazıldı.');
