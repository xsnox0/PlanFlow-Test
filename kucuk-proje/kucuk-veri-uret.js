// Küçük proje verisi: yalnızca test iş emri (WO-2026-10161) ve ona bağlı kayıtlar. Kullanıcılarda e-posta vb. yok.
// Kullanım (depo kökünden): node kucuk-proje/kucuk-veri-uret.js test-sunucu/test-veri.json kucuk-proje/test-sunucu/test-veri.json
const fs = require('fs');
const [kaynak, hedef] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(kaynak, 'utf8'));
const WO = '6afc32eb9256fffc3c63ce3b';
const wo = d.workorder.find((w) => w._id === WO);
const ait = (x) => x && (String(x.work_order_id || '') === WO || x.work_order_no === wo.work_order_no);
const kart = d.board_card.filter(ait), olay = (d.board_event || []).filter(ait), ins = (d.inspection || []).filter(ait);
const uids = new Set(['user_admin', 'user_uzak']);
[...kart, ...olay, ...ins].forEach((x) => ['operator_id', 'created_by', 'user_id', 'requested_by', 'claimed_by', 'inspector_id'].forEach((k) => x[k] && uids.add(String(x[k]))));
const ALAN = ['_id', 'id', 'name', 'full_name', 'first_name', 'last_name', 'username', 'role', 'is_active', 'is_admin', 'department_id'];
const kullanici = d.user.filter((u) => uids.has(String(u._id))).map((u) => Object.fromEntries(ALAN.filter((k) => k in u).map((k) => [k, u[k]])));
if (!kullanici.find((u) => u._id === 'user_admin')) kullanici.push({ _id: 'user_admin', id: 'user_admin', name: 'Test Admin', full_name: 'Test Admin', username: 'admin', is_admin: true, is_active: true });
const out = {
  role: d.role, user: kullanici, department: d.department, hall: d.hall, machine: d.machine, operation: d.operation,
  workorder: [wo], order: d.order.filter((o) => String(o._id) === String(wo.order_id)),
  inspection: ins, quality_control: (d.quality_control || []).filter(ait), purchase: (d.purchase || []).filter(ait),
  board_card: kart, board_event: olay, board_quality_approval: (d.board_quality_approval || []).filter(ait),
  board_message: (d.board_message || []).filter(ait), board_plan_date: (d.board_plan_date || []).filter(ait),
  board_snapshot: d.board_snapshot && d.board_snapshot[WO] ? { [WO]: d.board_snapshot[WO] } : {},
  __board_alinan: [WO],
  __kucuk_proje: { olusturma: new Date().toISOString(), is_emri: wo.work_order_no, not: 'Yalnızca test iş emri; ana projeden süzüldü (e-postalar yok)' },
};
fs.writeFileSync(hedef, JSON.stringify(out, null, 2));
console.log('kucuk veri:', Object.entries(out).filter(([, v]) => Array.isArray(v)).map(([k, v]) => k + '=' + v.length).join(' '), '| boyut', (fs.statSync(hedef).size / 1024).toFixed(0) + ' KB');
console.log('e-posta iceren kullanici:', kullanici.filter((u) => u.email).length);
