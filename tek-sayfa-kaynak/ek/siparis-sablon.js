// Sipariş şablonu arayüzü (2026-12-09)
// - Sipariş detayı (OrderViewModal) başlığında "Şablon olarak kaydet": __pfSiparisSablonDugme(siparis, T)
// - Yeni sipariş formu (OrderFormScreen) üstünde şablon paneli: __pfSiparisSablonPanel({ T, z, setZ, P, setP })
//   Şablon uygulanınca başlık + kalemler doldurulur; iş emirleri TASLAK olarak burada tutulur, düzenlenebilir.
// - Form gönderilirken __pfSiparisSablonGonder(istek): taslak iş emirleri isteğe (pf_is_emirleri) eklenir;
//   sunucu (pf-sunucu.js: sablonIsEmirleriniAc) sipariş oluşunca bunları açar. Kaydedilmezse hiçbiri açılmaz.
// Veri / kayıt: pf-sunucu.js -> window.__pfSiparisSablon. Modal görünümü montaj-kart.js'teki .pf-modal stillerini kullanır.
(function () {
  'use strict';
  var MOR = '#7C3AED';
  var S = function () { return window.__pfSiparisSablon; };
  var dom = function (tip, sinif, metin) { var e = document.createElement(tip); if (sinif) e.className = sinif; if (metin != null) e.textContent = metin; return e; };
  var sayi = function (n) { return Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 }); };
  var kopya = function (v) { return v == null ? v : JSON.parse(JSON.stringify(v)); };
  // sayı ya da Türkçe yazılmış metin ("1.250,5")
  var num = function (v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    var s = String(v == null ? '' : v).trim();
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var n = Number(s); return Number.isFinite(n) ? n : 0;
  };
  var uid = function () { return Math.random().toString(36).slice(2, 10); };
  var durdur = function (e) { e.stopPropagation(); };

  function stilKur() {
    if (document.getElementById('pf-sablon-stil')) return;
    var s = document.createElement('style');
    s.id = 'pf-sablon-stil';
    s.textContent = [
      '.pf-ss{border:1px dashed #C4B5FD;background:#F5F3FF;border-radius:10px;padding:10px 12px;margin:0 0 14px;font-family:inherit;color:#0F172A}',
      '.pf-ss-ust{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.pf-ss-ust b{font-size:13px;color:#4C1D95}',
      '.pf-ss select,.pf-ss-mod select,.pf-ss-mod input[type=text],.pf-ss-mod input[type=number],.pf-ss-mod textarea{border:1px solid #CBD5E1;border-radius:7px;padding:6px 8px;font-size:12.5px;background:#fff;color:#0F172A;font-family:inherit}',
      '.pf-ss select{min-width:220px;max-width:100%}',
      '.pf-ss-d{border:1px solid ' + MOR + ';background:' + MOR + ';color:#fff;border-radius:7px;padding:6px 12px;font-size:12.5px;font-weight:600;cursor:pointer;font-family:inherit}',
      '.pf-ss-d:disabled{background:#E2E8F0;border-color:#E2E8F0;color:#94A3B8;cursor:not-allowed}',
      '.pf-ss-d.ikincil{background:#fff;color:#5B21B6;border-color:#DDD6FE}',
      '.pf-ss-d.kucuk{padding:3px 8px;font-size:11.5px}',
      '.pf-ss-d.sil{background:#fff;color:#B91C1C;border-color:#FECACA}',
      '.pf-ss-d.sil:disabled,.pf-ss-d.ikincil:disabled{background:#fff;color:#CBD5E1;border-color:#E2E8F0;cursor:not-allowed}',
      '.pf-ss-not{font-size:11.5px;color:#64748B;margin-top:6px}',
      '.pf-ss-tablo{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px;background:#fff;border-radius:8px;overflow:hidden}',
      '.pf-ss-tablo th{text-align:left;font-size:10.5px;text-transform:uppercase;color:#64748B;font-weight:600;padding:6px 8px;border-bottom:1px solid #E2E8F0;white-space:nowrap}',
      '.pf-ss-tablo td{padding:6px 8px;border-bottom:1px solid #F1F5F9;vertical-align:middle}',
      '.pf-ss-tablo td.s{text-align:right;font-variant-numeric:tabular-nums}',
      '.pf-ss-tablo tr.kapali td{opacity:.45}',
      '.pf-ss-tablo .alt td{background:#FAFAFF;font-size:11.5px}',
      '.pf-ss-uyari{font-size:11.5px;color:#B45309;margin-top:6px}',
      // düzenleme modalı
      '.pf-ss-genis .pf-modal{width:min(1000px,100%)}',
      '.pf-ss-mod label.onay{flex-direction:row;align-items:center;gap:6px;font-size:12px;color:#334155;font-weight:500;padding-top:16px}',
      '.pf-ss-op td input[type=number].kisa{width:60px}',
      '.pf-ss-op td.o{text-align:center}',
      '.pf-ss-mod label{display:flex;flex-direction:column;gap:3px;font-size:11px;color:#64748B;font-weight:600}',
      '.pf-ss-izgara{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px 12px}',
      '.pf-ss-izgara label{display:flex;flex-direction:column;gap:3px;font-size:11px;color:#64748B;font-weight:600}',
      '.pf-ss-bolum{border:1px solid #E2E8F0;border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}',
      '.pf-ss-bolum h4{margin:0;font-size:12.5px;color:#334155;display:flex;align-items:center;gap:8px}',
      '.pf-ss-op td input[type=number]{width:72px}',
      '.pf-ss-op td select{width:100%;min-width:130px}',
      '.pf-ss-op td input[type=text]{width:100%}',
      '.pf-ss-op .ik{display:flex;gap:2px}',
      '.pf-ss-op .ik button{border:1px solid #E2E8F0;background:#fff;border-radius:5px;width:24px;height:24px;cursor:pointer;color:#475569;font-size:12px}',
      '.pf-ss-op .ik button:hover:not(:disabled){background:#EDE9FE;color:#4C1D95}',
      '.pf-ss-op .ik button:disabled{opacity:.35;cursor:not-allowed}',
      '.pf-ss-otom{font-size:11px;color:#7C3AED;cursor:pointer;border:0;background:none;padding:0;text-align:left;font-weight:600}',
    ].join('\n');
    document.head.appendChild(s);
  }

  // ---------------- modal (montaj-kart.js ile aynı görünüm) ----------------
  var acik = null;
  function modalAc(o) {
    if (acik) acik.kapat();
    stilKur();
    var arka = dom('div', 'pf-modal-arka pf-ss-mod' + (o.genis ? ' pf-ss-genis' : ''));
    var kutu = dom('div', 'pf-modal');
    kutu.setAttribute('role', 'dialog'); kutu.setAttribute('aria-modal', 'true'); kutu.setAttribute('aria-label', o.baslik);
    var bas = dom('div', 'pf-modal-bas');
    var ik = dom('span', null, '⧉'); ik.style.cssText = 'font-size:18px;line-height:1.2;color:' + MOR;
    var by = dom('div'); by.appendChild(dom('h3', null, o.baslik)); if (o.alt) by.appendChild(dom('div', 'alt', o.alt));
    var kap = dom('button', 'pf-modal-kapat', '×'); kap.type = 'button'; kap.setAttribute('aria-label', 'Kapat');
    bas.appendChild(ik); bas.appendChild(by); bas.appendChild(kap);
    var govde = dom('div', 'pf-modal-govde');
    var ayak = dom('div', 'pf-modal-ayak');
    var vaz = dom('button', 'vazgec', 'Vazgeç'); vaz.type = 'button';
    var tam = dom('button', 'tamam', o.tamam || 'Kaydet'); tam.type = 'button';
    ayak.appendChild(vaz); ayak.appendChild(tam);
    kutu.appendChild(bas); kutu.appendChild(govde); kutu.appendChild(ayak); arka.appendChild(kutu);
    ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown', 'input', 'change'].forEach(function (t) { arka.addEventListener(t, durdur); });
    var m = {
      govde: govde, tamam: tam,
      kapat: function () { document.removeEventListener('keydown', tus, true); if (arka.parentNode) arka.parentNode.removeChild(arka); if (acik === m) acik = null; },
    };
    var tus = function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); m.kapat(); } };
    document.addEventListener('keydown', tus, true);
    arka.addEventListener('mousedown', function (e) { if (e.target === arka) arka.__dis = true; });
    arka.addEventListener('click', function (e) { if (e.target === arka && arka.__dis) m.kapat(); arka.__dis = false; });
    kap.addEventListener('click', m.kapat); vaz.addEventListener('click', m.kapat);
    document.body.appendChild(arka);
    acik = m;
    return m;
  }
  var alan = function (etiket, girdi) { var l = dom('label'); l.appendChild(document.createTextNode(etiket)); l.appendChild(girdi); return l; };
  var metinKutu = function (deger, tip) { var i = dom('input'); i.type = tip || 'text'; i.value = deger == null ? '' : String(deger); return i; };

  // ---------------- 1) Sipariş detayı: Şablon olarak kaydet ----------------
  function kaydetModali(sip) {
    if (!S()) return;
    var oz = S().ozet(sip._id);
    var cari = (sip.contractor && (sip.contractor.name || sip.contractor.code)) || '';
    var m = modalAc({ baslik: 'Şablon olarak kaydet', alt: 'Sipariş ' + (sip.external_order_no || sip.order_no || '') + (cari ? ' · ' + cari : ''), tamam: 'Şablonu kaydet' });
    var ad = metinKutu((cari ? cari + ' · ' : '') + ((sip.items || [])[0] ? (sip.items[0].part_number || sip.items[0].description || '') : 'Sipariş şablonu'));
    ad.style.width = '100%';
    m.govde.appendChild(alan('Şablon adı', ad));
    var t = dom('table', 'pf-tablo');
    t.innerHTML = '<thead><tr><th>İş emri</th><th>Ürün</th><th>Kalem</th><th class="s">Adet</th><th class="s">Operasyon</th></tr></thead>';
    var tb = dom('tbody');
    oz.isler.forEach(function (w) {
      var tr = dom('tr');
      [w.no, w.urun, w.kalem == null ? '—' : String(w.kalem), sayi(w.adet), String(w.adim)].forEach(function (v, i) { tr.appendChild(dom('td', i >= 3 ? 's' : (i === 0 ? 'wo' : null), v)); });
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    var bilgi = dom('div', 'pf-bilgi', (sip.items || []).length + ' kalem, ' + oz.ana + ' iş emri' + (oz.alt ? ' (+' + oz.alt + ' alt iş emri)' : '') + ' şablona kopyalanır. Sipariş no ve iş emri no’ları kopyalanmaz; yeni siparişte yeniden verilir. Operasyonların ilerlemesi sıfırlanır.');
    m.govde.appendChild(bilgi);
    if (oz.isler.length) m.govde.appendChild(t);
    var hata = dom('div', 'pf-hata'); hata.style.display = 'none'; m.govde.appendChild(hata);
    var kontrol = function () { m.tamam.disabled = !ad.value.trim(); };
    ad.addEventListener('input', kontrol); kontrol();
    ad.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !m.tamam.disabled) m.tamam.click(); });
    setTimeout(function () { ad.focus(); ad.select(); }, 0);
    m.tamam.addEventListener('click', function () {
      var r = S().kaydet(sip._id, ad.value);
      if (!r || r.success === false) { hata.textContent = (r && r.error) || 'Kaydedilemedi'; hata.style.display = ''; return; }
      m.govde.textContent = '';
      m.govde.appendChild(dom('div', 'pf-bilgi', '“' + r.template.ad + '” kaydedildi. Yeni sipariş oluştururken formun üstündeki “Şablondan oluştur” alanından seçebilirsiniz.'));
      m.tamam.style.display = 'none';
      m.govde.parentNode.querySelector('.vazgec').textContent = 'Kapat';
    });
  }
  window.__pfSiparisSablonDugme = function (sip, T) {
    if (!sip || !T || !S()) return null;
    return T.jsx('button', {
      type: 'button', className: 'ovm-action-btn outline', title: 'Bu siparişin kalemlerini ve iş emirlerini (operasyonlarıyla) şablon olarak kaydet',
      onClick: function (e) { e.stopPropagation(); kaydetModali(sip); },
      children: '⧉ Şablon olarak kaydet',
    });
  };

  // ---------------- 2) Yeni sipariş formu: şablon paneli ----------------
  // durum: açık formun şablon seçimi ve taslak iş emirleri (form kapanıp yeniden açılınca sıfırlanır)
  var d = { host: null, ctx: null, sablon: null, taslaklar: [], secili: '' };
  var bugun = function () { var t = new Date(); return String(t.getDate()).padStart(2, '0') + '/' + String(t.getMonth() + 1).padStart(2, '0') + '/' + t.getFullYear(); };
  // gg/aa/yyyy + gün → gg/aa/yyyy
  var tarihEkle = function (ggaa, gun) {
    var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(ggaa || '').trim());
    var t = m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date();
    t.setDate(t.getDate() + Math.round(+gun || 0));
    return String(t.getDate()).padStart(2, '0') + '/' + String(t.getMonth() + 1).padStart(2, '0') + '/' + t.getFullYear();
  };
  var kalemOf = function (items, line) { return (items || []).find(function (k) { return String(k.line_number) === String(line); }) || null; };
  var kalemAdet = function (k) { return k ? (k._ham_quantity != null && String(k._ham_quantity).trim() !== '' ? num(k._ham_quantity) : num(k.quantity)) : 0; };
  // kalem adedine bağlı otomatik adetler (elle girilmediyse)
  function adetleriHesapla(items) {
    d.taslaklar.forEach(function (t) {
      if (!t.adetElle) {
        var k = kalemOf(items, t.line_number);
        t.adet = k && t.oran != null ? Math.round(kalemAdet(k) * t.oran) : t.sablonAdet;
      }
      t.alt.forEach(function (a) { if (!a.adetElle) a.adet = a.oran_ust != null ? Math.round(t.adet * a.oran_ust) : a.sablonAdet; });
    });
  }
  function taslakYap(w, ust) {
    var t = kopya(w);
    t.uid = uid(); t.dahil = true; t.adetElle = false; t.sablonAdet = w.adet;
    t.alt = ust ? undefined : (w.alt || []).map(function (a) { return taslakYap(a, t); });
    return t;
  }
  function uygula(sablon) {
    var c = d.ctx;
    if (!c || !sablon) return;
    var b = sablon.baslik || {};
    c.setZ(function (onceki) {
      var y = Object.assign({}, onceki);
      Object.keys(b).forEach(function (k) { if (k in onceki) y[k] = b[k] == null ? '' : b[k]; });
      if (!y.order_date) y.order_date = bugun();
      return y;
    });
    // teslim tarihi: şablondaki gün farkı, formdaki sipariş tarihine (boşsa bugüne) eklenir
    var taban = (c.z && c.z.order_date) || bugun();
    c.setP((sablon.kalemler || []).map(function (k, i) {
      var y = Object.assign({ line_number: i + 1, part_number: '', description: '', quantity: 0, unit_price: 0, delivery_date: '', revision: '', quality_conditions: [], attachments: [], seri_kafile_no: '', notes: '', requires_fai: false, customer_wo_no: '' }, kopya(k));
      if (k.teslim_gun != null && isFinite(k.teslim_gun)) y.delivery_date = tarihEkle(taban, k.teslim_gun);
      delete y.teslim_gun;
      return y;
    }));
    d.sablon = sablon;
    d.taslaklar = (sablon.is_emirleri || []).map(function (w) { return taslakYap(w, null); });
    adetleriHesapla(sablon.kalemler);
    ciz();
  }
  var adimAdi = function (s, ops) {
    if (!s) return '';
    var ad = s.operation_name || s.name;
    if (!ad && s.operation_type_id) { var o = ops.find(function (x) { return x._id === s.operation_type_id; }); ad = o && o.name; }
    if (!ad) { var t = String(s.type || '').toLowerCase(); ad = t === 'quality' || t === 'kalite' || s.qc_type ? 'Kalite' : 'Adım ' + s.sequence; }
    return ad;
  };

  function ciz() {
    var h = d.host;
    if (!h || !S()) return;
    stilKur();
    h.textContent = '';
    var kutu = dom('div', 'pf-ss');
    var ust = dom('div', 'pf-ss-ust');
    ust.appendChild(dom('span', null, '⧉')).style.color = MOR;
    ust.appendChild(dom('b', null, 'Şablondan oluştur'));
    var liste = S().liste();
    if (!liste.length) {
      ust.appendChild(dom('span', 'pf-ss-not', 'Kayıtlı sipariş şablonu yok. Sipariş detayında “Şablon olarak kaydet” ile oluşturabilirsiniz.')).style.margin = '0';
      kutu.appendChild(ust); h.appendChild(kutu); return;
    }
    var sec = dom('select');
    sec.appendChild(new Option('Şablon seçin…', ''));
    liste.forEach(function (s) { sec.appendChild(new Option(s.ad + ' · ' + (s.kalemler || []).length + ' kalem · ' + (s.is_emirleri || []).length + ' iş emri', s._id)); });
    sec.value = d.secili && liste.some(function (s) { return s._id === d.secili; }) ? d.secili : '';
    var uyg = dom('button', 'pf-ss-d', d.sablon ? 'Yeniden uygula' : 'Uygula'); uyg.type = 'button';
    var sil = dom('button', 'pf-ss-d sil kucuk', 'Şablonu sil'); sil.type = 'button'; sil.title = 'Seçili şablonu kalıcı olarak siler';
    var guncel = function () { uyg.disabled = !sec.value; sil.disabled = !sec.value; };
    sec.addEventListener('change', function () { d.secili = sec.value; guncel(); });
    uyg.addEventListener('click', function () { var s = liste.find(function (x) { return x._id === sec.value; }); if (s) uygula(s); });
    sil.addEventListener('click', function () {
      var s = liste.find(function (x) { return x._id === sec.value; });
      if (!s) return;
      sil.textContent === 'Emin misiniz?' ? (S().sil(s._id), d.secili = '', d.sablon && d.sablon._id === s._id ? (d.sablon = null, d.taslaklar = []) : 0, ciz()) : (sil.textContent = 'Emin misiniz?');
    });
    guncel();
    ust.appendChild(sec); ust.appendChild(uyg); ust.appendChild(sil);
    if (d.sablon) {
      var kaldir = dom('button', 'pf-ss-d ikincil kucuk', 'İş emirlerini çıkar'); kaldir.type = 'button';
      kaldir.title = 'Şablondan gelen taslak iş emirlerini bırak (kalemler formda kalır)';
      kaldir.addEventListener('click', function () { d.sablon = null; d.taslaklar = []; ciz(); });
      ust.appendChild(kaldir);
    }
    kutu.appendChild(ust);
    if (d.sablon) {
      var items = d.ctx ? d.ctx.P : [];
      var ops = S().operasyonlar();
      if (!d.taslaklar.length) kutu.appendChild(dom('div', 'pf-ss-not', '“' + d.sablon.ad + '” uygulandı: kalemler dolduruldu. Bu şablonda iş emri yok.'));
      else {
        var t = dom('table', 'pf-ss-tablo');
        t.innerHTML = '<thead><tr><th></th><th>Kalem</th><th>İş emri (taslak)</th><th class="s">Adet</th><th>Operasyonlar</th><th></th></tr></thead>';
        var tb = dom('tbody');
        var eksik = 0;
        d.taslaklar.forEach(function (w) {
          var k = kalemOf(items, w.line_number);
          if (w.dahil && w.line_number != null && !k) eksik++;
          var satir = function (x, altMi) {
            var tr = dom('tr', (altMi ? 'alt' : '') + (x.dahil && (!altMi || w.dahil) ? '' : ' kapali'));
            var c0 = dom('td'); var cb = dom('input'); cb.type = 'checkbox'; cb.checked = x.dahil; cb.title = 'Sipariş kaydedilince bu iş emri açılsın';
            cb.addEventListener('change', function () { x.dahil = cb.checked; ciz(); });
            c0.appendChild(cb); tr.appendChild(c0);
            tr.appendChild(dom('td', null, altMi ? '' : (k ? k.line_number + ' · ' + (k.part_number || k.description || '') : (w.line_number == null ? '—' : w.line_number + ' (kalem yok)'))));
            tr.appendChild(dom('td', null, (altMi ? '↳ alt · ' : '') + (x.product_code || x.product_name || '—') + (x.product_name && x.product_code ? ' · ' + x.product_name : '')));
            tr.appendChild(dom('td', 's', sayi(x.adet) + (x.adetElle ? ' ✎' : '')));
            var opMetin = (x.steps || []).map(function (s) { return adimAdi(s, ops); }).join(' → ');
            var c4 = dom('td', null, (x.steps || []).length + ' operasyon'); c4.title = opMetin; tr.appendChild(c4);
            var c5 = dom('td');
            if (!altMi) { var dz = dom('button', 'pf-ss-d ikincil kucuk', 'Düzenle'); dz.type = 'button'; dz.addEventListener('click', function () { duzenleModali(w); }); c5.appendChild(dz); }
            tr.appendChild(c5);
            tb.appendChild(tr);
          };
          satir(w, false);
          w.alt.forEach(function (a) { satir(a, true); });
        });
        t.appendChild(tb);
        kutu.appendChild(t);
        if (eksik) kutu.appendChild(dom('div', 'pf-ss-uyari', eksik + ' iş emrinin kalemi formda yok; sipariş kaydedilince bu iş emirleri kalem bağı olmadan açılır.'));
        var acilacak = d.taslaklar.filter(function (w) { return w.dahil && w.adet > 0; }).length;
        kutu.appendChild(dom('div', 'pf-ss-not', 'Taslak: sipariş kaydedilince ' + acilacak + ' iş emri (alt iş emirleriyle) açılır. Kaydetmezseniz hiçbiri açılmaz. Adetler kalem miktarına bağlıdır (✎ = elle girildi).'));
      }
    }
    h.appendChild(kutu);
  }

  // ---------------- taslak iş emri düzenleme ----------------
  function operasyonTablosu(x, ops, degisti) {
    var kap = dom('div');
    var tezgahlar = S().tezgahlar ? S().tezgahlar() : [];
    var t = dom('table', 'pf-tablo pf-ss-op');
    t.innerHTML = '<thead><tr><th>#</th><th>Operasyon</th><th>Tezgah</th><th class="s">Süre (dk)</th><th class="o" title="Kalite kontrol gerekli">KK</th><th>Not</th><th></th></tr></thead>';
    var tb = dom('tbody'); t.appendChild(tb);
    var ekle = dom('button', 'pf-ss-d ikincil kucuk', '+ Operasyon ekle'); ekle.type = 'button';
    var yenile = function () {
      tb.textContent = '';
      x.steps.forEach(function (s, i) {
        s.sequence = i + 1;
        var tr = dom('tr');
        tr.appendChild(dom('td', null, String(i + 1)));
        var c1 = dom('td'); var sec = dom('select');
        var mevcut = s.operation_type_id || s.operation_id || '';
        if (!mevcut) sec.appendChild(new Option(adimAdi(s, ops) + ' (adım)', ''));
        else if (!ops.some(function (o) { return o._id === mevcut; })) sec.appendChild(new Option(adimAdi(s, ops), mevcut));
        ops.forEach(function (o) { sec.appendChild(new Option(o.name, o._id)); });
        sec.value = mevcut;
        sec.addEventListener('change', function () {
          var o = ops.find(function (q) { return q._id === sec.value; });
          s.operation_type_id = s.operation_id = sec.value || null; s.name = o ? o.name : s.name; s.operation_name = o ? o.name : s.operation_name; if (o) s.type = 'operation';
          degisti();
        });
        c1.appendChild(sec); tr.appendChild(c1);
        var cT = dom('td'); var tz = dom('select');
        tz.appendChild(new Option('—', ''));
        if (s.machine_id && !tezgahlar.some(function (m) { return m._id === s.machine_id; })) tz.appendChild(new Option(s.planned_machine_code || 'kayıtlı tezgah', s.machine_id));
        tezgahlar.forEach(function (m) { tz.appendChild(new Option(m.name, m._id)); });
        tz.value = s.machine_id || '';
        tz.addEventListener('change', function () { s.machine_id = tz.value || null; var m = tezgahlar.find(function (q) { return q._id === tz.value; }); s.planned_machine_code = m ? m.name.split(' · ')[0] : null; });
        cT.appendChild(tz); tr.appendChild(cT);
        var c2 = dom('td', 's'); var sure = metinKutu(s.planned_duration_min || 0, 'number'); sure.min = '0'; sure.className = 'kisa';
        sure.addEventListener('input', function () { s.planned_duration_min = Math.max(0, num(sure.value)); });
        c2.appendChild(sure); tr.appendChild(c2);
        var cK = dom('td', 'o'); var kk = dom('input'); kk.type = 'checkbox'; kk.checked = !!s.qc_required; kk.title = 'Bu operasyondan sonra kalite kontrol';
        kk.addEventListener('change', function () { s.qc_required = kk.checked; });
        cK.appendChild(kk); tr.appendChild(cK);
        var c3 = dom('td'); var nt = metinKutu(s.notes || ''); nt.addEventListener('input', function () { s.notes = nt.value; }); c3.appendChild(nt); tr.appendChild(c3);
        var c4 = dom('td'); var ik = dom('div', 'ik');
        var b = function (y, baslik, dis, f) { var q = dom('button', null, y); q.type = 'button'; q.title = baslik; q.disabled = dis; q.addEventListener('click', f); ik.appendChild(q); };
        b('↑', 'Yukarı', i === 0, function () { x.steps.splice(i - 1, 0, x.steps.splice(i, 1)[0]); yenile(); degisti(); });
        b('↓', 'Aşağı', i === x.steps.length - 1, function () { x.steps.splice(i + 1, 0, x.steps.splice(i, 1)[0]); yenile(); degisti(); });
        b('✕', 'Kaldır', false, function () { x.steps.splice(i, 1); yenile(); degisti(); });
        c4.appendChild(ik); tr.appendChild(c4);
        tb.appendChild(tr);
      });
      if (!x.steps.length) { var tr = dom('tr'); var td = dom('td', null, 'Operasyon yok'); td.colSpan = 7; td.style.color = '#94A3B8'; tr.appendChild(td); tb.appendChild(tr); }
    };
    ekle.addEventListener('click', function () {
      var o = ops[0];
      x.steps.push({ type: 'operation', sequence: x.steps.length + 1, name: o ? o.name : null, operation_name: o ? o.name : null, operation_type_id: o ? o._id : null, operation_id: o ? o._id : null, planned_duration_min: 0, notes: '', qc_required: false, qc_type: null });
      yenile(); degisti();
    });
    yenile();
    kap.appendChild(t); kap.appendChild(ekle);
    return { el: kap, yenile: yenile };
  }
  function isEmriAlanlari(x, otomatikAdet, adetDegisti) {
    var iz = dom('div', 'pf-ss-izgara');
    var kod = metinKutu(x.product_code); kod.addEventListener('input', function () { x.product_code = kod.value; });
    var ad = metinKutu(x.product_name); ad.addEventListener('input', function () { x.product_name = ad.value; });
    var rev = metinKutu(x.revision); rev.addEventListener('input', function () { x.revision = rev.value; });
    var adet = metinKutu(x.adet, 'number'); adet.min = '1';
    var otom = dom('button', 'pf-ss-otom', x.adetElle ? '↺ kalem miktarına bağla' : 'kalem miktarına bağlı'); otom.type = 'button';
    adet.addEventListener('input', function () { x.adet = Math.max(0, Math.round(num(adet.value))); x.adetElle = true; otom.textContent = '↺ kalem miktarına bağla'; adetDegisti && adetDegisti(); });
    otom.addEventListener('click', function () { if (!x.adetElle) return; x.adetElle = false; x.adet = otomatikAdet(); adet.value = String(x.adet); otom.textContent = 'kalem miktarına bağlı'; adetDegisti && adetDegisti(); });
    var adetKutu = alan('Adet', adet); adetKutu.appendChild(otom);
    iz.appendChild(alan('Ürün kodu', kod)); iz.appendChild(alan('Ürün adı', ad)); iz.appendChild(alan('Revizyon', rev)); iz.appendChild(adetKutu);
    var on = dom('select');
    var oncelikler = ['Düşük', 'Normal', 'Yüksek', 'Acil'];
    if (x.priority && oncelikler.indexOf(x.priority) < 0) oncelikler.push(x.priority);
    oncelikler.forEach(function (o) { on.appendChild(new Option(o, o)); });
    on.value = x.priority || 'Normal';
    on.addEventListener('change', function () { x.priority = on.value; });
    iz.appendChild(alan('Öncelik', on));
    var hol = dom('select');
    var holler = S().holler ? S().holler() : [];
    hol.appendChild(new Option('—', ''));
    if (x.hall_id && !holler.some(function (h) { return h._id === x.hall_id; })) hol.appendChild(new Option(x.hall_name || 'kayıtlı hol', x.hall_id));
    holler.forEach(function (h) { hol.appendChild(new Option(h.name, h._id)); });
    hol.value = x.hall_id || '';
    hol.addEventListener('change', function () { var h = holler.find(function (q) { return q._id === hol.value; }); x.hall_id = hol.value || null; x.hall_name = h ? h.name : (hol.value ? x.hall_name : null); });
    iz.appendChild(alan('Hol', hol));
    var onay = function (etiket, anahtar, baslik) {
      var l = dom('label', 'onay'); var c = dom('input'); c.type = 'checkbox'; c.checked = !!x[anahtar]; if (baslik) l.title = baslik;
      c.addEventListener('change', function () { x[anahtar] = c.checked; });
      l.appendChild(c); l.appendChild(document.createTextNode(etiket)); return l;
    };
    iz.appendChild(onay('FAI gerekli', 'requires_fai', 'İlk parça muayenesi'));
    iz.appendChild(onay('Sadece satın alma', 'is_purchase_only', 'Üretim yok, ürün satın alınır'));
    var nt = metinKutu(x.notes); nt.addEventListener('input', function () { x.notes = nt.value; });
    var ntK = alan('İş emri notu', nt); ntK.style.gridColumn = '1 / -1';
    iz.appendChild(ntK);
    return { el: iz, adetKutu: adet };
  }
  // ek satın almalar (malzeme, sarf vb.): yeni iş emrinde "Satın Alma Bekliyor" olarak açılır
  function ekSatinAlmaTablosu(x, ops) {
    if (!Array.isArray(x.extra_purchases)) x.extra_purchases = [];
    var kap = dom('div');
    var t = dom('table', 'pf-tablo pf-ss-op');
    t.innerHTML = '<thead><tr><th>Malzeme / kalem</th><th class="s">Miktar</th><th>Birim</th><th>Bağlı operasyon</th><th>Not</th><th></th></tr></thead>';
    var tb = dom('tbody'); t.appendChild(tb);
    var ekle = dom('button', 'pf-ss-d ikincil kucuk', '+ Ek satın alma'); ekle.type = 'button';
    var yenile = function () {
      tb.textContent = '';
      x.extra_purchases.forEach(function (e, i) {
        var tr = dom('tr');
        var c0 = dom('td'); var ad = metinKutu(e.name || e.description || ''); ad.placeholder = 'ör. Ø40 çubuk';
        ad.addEventListener('input', function () { e.name = ad.value; e.description = ad.value; }); c0.appendChild(ad); tr.appendChild(c0);
        var c1 = dom('td', 's'); var mk = metinKutu(e.quantity == null ? 1 : e.quantity, 'number'); mk.min = '0'; mk.className = 'kisa';
        mk.addEventListener('input', function () { e.quantity = Math.max(0, num(mk.value)); }); c1.appendChild(mk); tr.appendChild(c1);
        var c2 = dom('td'); var br = dom('select');
        var birimler = ['adet', 'metre', 'kg', 'litre', 'takım'];
        if (e.unit && birimler.indexOf(e.unit) < 0) birimler.push(e.unit);
        birimler.forEach(function (b) { br.appendChild(new Option(b, b)); }); br.value = e.unit || 'adet';
        br.addEventListener('change', function () { e.unit = br.value; }); c2.appendChild(br); tr.appendChild(c2);
        var c3 = dom('td'); var bg = dom('select');
        bg.appendChild(new Option('—', ''));
        (x.steps || []).forEach(function (s, j) { bg.appendChild(new Option((j + 1) + '. ' + adimAdi(s, ops), String(j + 1))); });
        bg.value = e.linked_step_sequence != null && e.linked_step_sequence <= (x.steps || []).length ? String(e.linked_step_sequence) : '';
        bg.addEventListener('change', function () { e.linked_step_sequence = bg.value ? Number(bg.value) : null; }); c3.appendChild(bg); tr.appendChild(c3);
        var c4 = dom('td'); var nt = metinKutu(e.notes || ''); nt.addEventListener('input', function () { e.notes = nt.value; }); c4.appendChild(nt); tr.appendChild(c4);
        var c5 = dom('td'); var ik = dom('div', 'ik'); var sl = dom('button', null, '✕'); sl.type = 'button'; sl.title = 'Kaldır';
        sl.addEventListener('click', function () { x.extra_purchases.splice(i, 1); yenile(); }); ik.appendChild(sl); c5.appendChild(ik); tr.appendChild(c5);
        tb.appendChild(tr);
      });
      if (!x.extra_purchases.length) { var tr = dom('tr'); var td = dom('td', null, 'Ek satın alma yok'); td.colSpan = 6; td.style.color = '#94A3B8'; tr.appendChild(td); tb.appendChild(tr); }
    };
    ekle.addEventListener('click', function () { x.extra_purchases.push({ name: '', description: '', item_type: 'other', quantity: 1, unit: 'adet', notes: '', linked_step_sequence: null }); yenile(); });
    yenile();
    kap.appendChild(t); kap.appendChild(ekle);
    return { el: kap, yenile: yenile };
  }
  function duzenleModali(asil) {
    var w = kopya(asil); // Kaydet'e kadar asıl taslak değişmez
    var ops = S().operasyonlar();
    var items = d.ctx ? d.ctx.P : [];
    var m = modalAc({ baslik: 'Taslak iş emrini düzenle', alt: 'Kalem ' + (w.line_number == null ? '—' : w.line_number) + ' · şablon: ' + (w.kaynak_no || '') + ' · sipariş kaydedilince açılır', tamam: 'Uygula', genis: true });
    var otomAna = function () { var k = kalemOf(items, w.line_number); return k && w.oran != null ? Math.round(kalemAdet(k) * w.oran) : w.sablonAdet; };
    var altBloklar = [];
    var anaBolum = dom('div', 'pf-ss-bolum');
    anaBolum.appendChild(dom('h4', null, 'Ana iş emri'));
    var ana = isEmriAlanlari(w, otomAna, function () { altBloklar.forEach(function (b) { b.anaAdetDegisti(); }); });
    anaBolum.appendChild(ana.el);
    anaBolum.appendChild(dom('h4', null, 'Operasyonlar'));
    var anaEk;
    var anaOp = operasyonTablosu(w, ops, function () { altBloklar.forEach(function (b) { b.adimlarDegisti(); }); anaEk && anaEk.yenile(); });
    anaBolum.appendChild(anaOp.el);
    anaBolum.appendChild(dom('h4', null, 'Ek satın almalar'));
    anaEk = ekSatinAlmaTablosu(w, ops);
    anaBolum.appendChild(anaEk.el);
    m.govde.appendChild(anaBolum);
    w.alt.forEach(function (a) {
      var b = dom('div', 'pf-ss-bolum');
      var h = dom('h4'); var cb = dom('input'); cb.type = 'checkbox'; cb.checked = a.dahil; cb.addEventListener('change', function () { a.dahil = cb.checked; b.style.opacity = a.dahil ? '1' : '.5'; });
      h.appendChild(cb); h.appendChild(document.createTextNode('Alt iş emri · ' + (a.product_code || a.product_name || '') + (a.kaynak_no ? ' (şablon: ' + a.kaynak_no + ')' : '')));
      b.appendChild(h); b.style.opacity = a.dahil ? '1' : '.5';
      var otomAlt = function () { return a.oran_ust != null ? Math.round(w.adet * a.oran_ust) : a.sablonAdet; };
      var al = isEmriAlanlari(a, otomAlt);
      // bağlı adım: ana iş emrinin hangi operasyonunda birleşir
      var bag = dom('select');
      var bagYenile = function () {
        var v = a.parent_step_sequence == null ? '' : String(a.parent_step_sequence);
        bag.textContent = '';
        bag.appendChild(new Option('— (ilk adım)', ''));
        w.steps.forEach(function (s, i) { bag.appendChild(new Option((i + 1) + '. ' + adimAdi(s, ops), String(i + 1))); });
        bag.value = Number(v) <= w.steps.length ? v : '';
      };
      bag.addEventListener('change', function () { a.parent_step_sequence = bag.value ? Number(bag.value) : null; });
      bagYenile();
      al.el.appendChild(alan('Bağlı olduğu ana operasyon', bag));
      b.appendChild(al.el);
      b.appendChild(dom('h4', null, 'Operasyonlar'));
      var altEk;
      b.appendChild(operasyonTablosu(a, ops, function () { altEk && altEk.yenile(); }).el);
      b.appendChild(dom('h4', null, 'Ek satın almalar'));
      altEk = ekSatinAlmaTablosu(a, ops);
      b.appendChild(altEk.el);
      m.govde.appendChild(b);
      altBloklar.push({
        anaAdetDegisti: function () { if (!a.adetElle) { a.adet = otomAlt(); al.adetKutu.value = String(a.adet); } },
        adimlarDegisti: bagYenile,
      });
    });
    m.tamam.addEventListener('click', function () {
      // ana iş emrinin adım sırası değiştiyse alt iş emirlerinin bağlı adımı seçili adıma göre zaten güncel
      var i = d.taslaklar.indexOf(asil);
      if (i >= 0) d.taslaklar[i] = w;
      adetleriHesapla(d.ctx ? d.ctx.P : []);
      m.kapat();
      ciz();
    });
  }

  // React kancası: formun her çiziminde çağrılır; panel düz DOM ile host içinde yaşar
  var hostRef = function (el) {
    if (!el || el === d.host) return;
    d.host = el; d.sablon = null; d.taslaklar = []; d.secili = ''; // yeni form açıldı
    ciz();
  };
  var imza = '';
  window.__pfSiparisSablonPanel = function (ctx) {
    if (!ctx || !ctx.T || !S()) return null;
    d.ctx = ctx;
    if (d.sablon) {
      // kalem miktarları değişince otomatik adetler yenilenir
      var y = JSON.stringify((ctx.P || []).map(function (k) { return [k.line_number, kalemAdet(k), k.part_number]; }));
      if (y !== imza) { imza = y; adetleriHesapla(ctx.P); Promise.resolve().then(ciz); }
    }
    return ctx.T.jsx('div', { ref: hostRef, className: 'pf-ss-host', onClick: durdur });
  };
  // form gönderilirken: taslak iş emirleri isteğe eklenir (sunucu sipariş oluşunca açar)
  window.__pfSiparisSablonGonder = function (istek) {
    if (!d.sablon || !d.taslaklar.length) return istek;
    adetleriHesapla(istek.items);
    var temiz = function (x) { var y = kopya(x); delete y.uid; delete y.adetElle; delete y.sablonAdet; delete y.oran; delete y.oran_ust; delete y.kaynak_no; return y; };
    istek.pf_is_emirleri = d.taslaklar.filter(function (w) { return w.dahil && w.adet > 0; }).map(function (w) {
      var y = temiz(w);
      y.alt = w.alt.filter(function (a) { return a.dahil && a.adet > 0; }).map(temiz);
      return y;
    });
    d.sablon = null; d.taslaklar = []; d.secili = '';
    return istek;
  };
})();
