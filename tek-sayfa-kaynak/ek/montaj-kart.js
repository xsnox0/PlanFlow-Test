// Çok dallı ürün: parçalı kart + kilit arayüzü (2026-12-08, 2026-12-09 modallar)
// Akış tahtası sütunu (BoardColumn) bu iki işlevi çağırır:
//   __pfMontajSerit(durum, ctx)  -> bağlayıcı adımın üstünde tek satırlık "şu kadar daha oluşturulabilir" şeridi
//   __pfMontajKartEki(kart, ctx) -> kilitli alt kart / montaj kartı altında ince şerit ("Demonte" düğmesi)
// ctx: { T: react/jsx-runtime, dispatch, eylem: tahta eylemleri modülü, woId, seq }
// Hesap sunucuda (pf-sunucu.js: montajDurumu, montajDemonteOnizle, board:montaj_demonte); burada gösterim ve istek var.
// Modallar React dışında, düz DOM ile kurulur (canlı adet güncellemesi için bileşen durumu gerekmesin).
// Kilitli kartın sürüklenmemesi ve menü eylemlerinin kapalı görünmesi uygulama paketinde (AppEntry, "pf-kilit" işaretli satırlar).
(function () {
  'use strict';
  var MOR = '#7C3AED', MOR_ACIK = '#F5F3FF', MOR_KENAR = '#DDD6FE', MOR_KOYU = '#5B21B6';
  var durdur = function (e) { e.stopPropagation(); };
  var tikla = function (f) { return function (e) { e.stopPropagation(); e.preventDefault(); f(); }; };
  var el = function (T, tip, props, cocuklar) {
    var p = Object.assign({}, props || {});
    if (Array.isArray(cocuklar)) { p.children = cocuklar.filter(function (x) { return x != null && x !== false; }); return T.jsxs(tip, p); }
    if (cocuklar != null) p.children = cocuklar;
    return T.jsx(tip, p);
  };
  var sayi = function (n) { return Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 }); };

  // ---------------- stil (bir kez) ----------------
  function stilKur() {
    if (document.getElementById('pf-montaj-stil')) return;
    var s = document.createElement('style');
    s.id = 'pf-montaj-stil';
    s.textContent = [
      // kilitli alt kart: soluk, kilit simgeli, imleç not-allowed (sürükleme paket içinde kapalı)
      '.pf-kart-ekli:has(> .pf-montaj-kilit) > :first-child{position:relative;opacity:.55;filter:saturate(.35);cursor:not-allowed!important}',
      '.pf-kart-ekli:has(> .pf-montaj-kilit) > :first-child *{cursor:not-allowed!important}',
      '.pf-kart-ekli:has(> .pf-montaj-kilit) > :first-child::after{content:"\\1F512";position:absolute;top:5px;right:7px;font-size:12px;line-height:1;pointer-events:none;z-index:2}',
      '.pf-montaj-serit-dugme:hover{background:#6D28D9!important}',
      '.pf-montaj-demonte:hover{background:' + MOR + '!important;color:#fff!important}',
      // modal
      '.pf-modal-arka{position:fixed;inset:0;z-index:2147483100;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;animation:pfMAc .12s ease-out}',
      '@keyframes pfMAc{from{opacity:0}to{opacity:1}}',
      '.pf-modal{background:#fff;border-radius:14px;box-shadow:0 20px 50px rgba(15,23,42,.28);width:min(560px,100%);max-height:calc(100vh - 32px);display:flex;flex-direction:column;overflow:hidden;color:#0F172A}',
      '.pf-modal-bas{padding:14px 18px 12px;border-bottom:1px solid #EDE9FE;background:' + MOR_ACIK + ';display:flex;gap:10px;align-items:flex-start}',
      '.pf-modal-bas h3{margin:0;font-size:15px;font-weight:700;color:#4C1D95}',
      '.pf-modal-bas .alt{font-size:12px;color:#6B7280;margin-top:2px}',
      '.pf-modal-kapat{margin-left:auto;border:0;background:transparent;font-size:18px;line-height:1;color:#64748B;cursor:pointer;padding:2px 4px;border-radius:6px}',
      '.pf-modal-kapat:hover{background:#EDE9FE;color:#4C1D95}',
      '.pf-modal-govde{padding:14px 18px;overflow:auto;display:flex;flex-direction:column;gap:12px}',
      '.pf-adet{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.pf-adet label{font-size:12.5px;font-weight:600;color:#334155;min-width:40px}',
      '.pf-adet .kutu{display:flex;align-items:stretch;border:1px solid #CBD5E1;border-radius:8px;overflow:hidden}',
      '.pf-adet .kutu:focus-within{border-color:' + MOR + ';box-shadow:0 0 0 3px rgba(124,58,237,.15)}',
      '.pf-adet button{border:0;background:#F8FAFC;width:32px;font-size:16px;color:#334155;cursor:pointer}',
      '.pf-adet button:hover:not(:disabled){background:#EDE9FE;color:#4C1D95}',
      '.pf-adet button:disabled{color:#CBD5E1;cursor:not-allowed}',
      '.pf-adet input{width:70px;border:0;border-left:1px solid #E2E8F0;border-right:1px solid #E2E8F0;text-align:center;font-size:14px;font-weight:700;padding:6px 4px;outline:none;color:#0F172A;-moz-appearance:textfield}',
      '.pf-adet input::-webkit-inner-spin-button,.pf-adet input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}',
      '.pf-adet .en{font-size:12px;color:#64748B}',
      '.pf-adet .tum{border:1px solid ' + MOR_KENAR + ';background:#fff;color:' + MOR_KOYU + ';border-radius:6px;font-size:11.5px;font-weight:600;padding:4px 8px;width:auto;cursor:pointer}',
      '.pf-tablo{width:100%;border-collapse:collapse;font-size:12px}',
      '.pf-tablo th{text-align:left;font-weight:600;color:#64748B;font-size:11px;text-transform:uppercase;letter-spacing:.02em;padding:6px 8px;border-bottom:1px solid #E2E8F0;white-space:nowrap}',
      '.pf-tablo td{padding:7px 8px;border-bottom:1px solid #F1F5F9;color:#334155;vertical-align:middle}',
      '.pf-tablo td.s,.pf-tablo th.s{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.pf-modal.genis{width:min(820px,100%)}',
      '.pf-tablo td.kod{color:#64748B;font-size:11px;white-space:nowrap}',
      '.pf-tablo tr.tam td{color:#94A3B8}',
      '.pf-tablo td.k{font-weight:700;color:' + MOR_KOYU + '}',
      '.pf-tablo tr.darbogaz td{background:#FFFBEB}',
      '.pf-tablo .rozet{display:inline-block;margin-left:6px;padding:1px 6px;border-radius:999px;background:#FEF3C7;color:#92400E;font-size:10.5px;font-weight:700}',
      '.pf-tablo .wo{font-weight:600;color:#0F172A;white-space:nowrap}',
      '.pf-bilgi{font-size:12px;color:#475569;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:8px 10px}',
      '.pf-hata{font-size:12px;color:#B91C1C;background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;padding:8px 10px}',
      '.pf-modal-ayak{padding:12px 18px;border-top:1px solid #F1F5F9;display:flex;justify-content:flex-end;gap:8px}',
      '.pf-modal-ayak button{border-radius:8px;padding:8px 14px;font-size:13px;font-weight:600;cursor:pointer}',
      '.pf-modal-ayak .vazgec{border:1px solid #E2E8F0;background:#fff;color:#334155}',
      '.pf-modal-ayak .vazgec:hover{background:#F8FAFC}',
      '.pf-modal-ayak .tamam{border:1px solid ' + MOR + ';background:' + MOR + ';color:#fff}',
      '.pf-modal-ayak .tamam:hover:not(:disabled){background:#6D28D9}',
      '.pf-modal-ayak .tamam:disabled{background:#E2E8F0;border-color:#E2E8F0;color:#94A3B8;cursor:not-allowed}',
    ].join('\n');
    document.head.appendChild(s);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', stilKur, { once: true }); else stilKur();

  // ---------------- modal iskeleti ----------------
  var dom = function (tip, sinif, metin) { var e = document.createElement(tip); if (sinif) e.className = sinif; if (metin != null) e.textContent = metin; return e; };
  var acikModal = null;
  function modalAc(o) {
    if (acikModal) acikModal.kapat();
    stilKur();
    var arka = dom('div', 'pf-modal-arka');
    var kutu = dom('div', 'pf-modal');
    kutu.setAttribute('role', 'dialog'); kutu.setAttribute('aria-modal', 'true'); kutu.setAttribute('aria-label', o.baslik);
    var bas = dom('div', 'pf-modal-bas');
    var basYazi = dom('div');
    basYazi.appendChild(dom('h3', null, o.baslik));
    if (o.altBaslik) basYazi.appendChild(dom('div', 'alt', o.altBaslik));
    var kapatDugme = dom('button', 'pf-modal-kapat', '×'); kapatDugme.type = 'button'; kapatDugme.title = 'Kapat (Esc)'; kapatDugme.setAttribute('aria-label', 'Kapat');
    bas.appendChild(dom('span', null, o.simge || '⧉')).style.cssText = 'font-size:18px;line-height:1.2;color:' + MOR;
    bas.appendChild(basYazi); bas.appendChild(kapatDugme);
    var govde = dom('div', 'pf-modal-govde');
    var ayak = dom('div', 'pf-modal-ayak');
    var vazgec = dom('button', 'vazgec', 'Vazgeç'); vazgec.type = 'button';
    var tamam = dom('button', 'tamam', o.tamamYazi); tamam.type = 'button';
    ayak.appendChild(vazgec); ayak.appendChild(tamam);
    kutu.appendChild(bas); kutu.appendChild(govde); kutu.appendChild(ayak);
    arka.appendChild(kutu);
    // uygulamanın sürükleme / dokunma işleyicilerine gitmesin
    ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown'].forEach(function (t) { arka.addEventListener(t, durdur); });
    var onceki = document.activeElement;
    var m = {
      govde: govde, tamam: tamam, kutu: kutu,
      kapat: function () {
        document.removeEventListener('keydown', tus, true);
        if (arka.parentNode) arka.parentNode.removeChild(arka);
        if (acikModal === m) acikModal = null;
        try { onceki && onceki.focus && onceki.focus(); } catch (e) {}
      },
    };
    var tus = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); m.kapat(); }
      else if (e.key === 'Enter' && !tamam.disabled && e.target && e.target.tagName !== 'BUTTON') { e.preventDefault(); e.stopPropagation(); tamam.click(); }
    };
    document.addEventListener('keydown', tus, true);
    arka.addEventListener('mousedown', function (e) { if (e.target === arka) arka.__disBasildi = true; });
    arka.addEventListener('click', function (e) { if (e.target === arka && arka.__disBasildi) m.kapat(); arka.__disBasildi = false; });
    kapatDugme.addEventListener('click', m.kapat);
    vazgec.addEventListener('click', m.kapat);
    document.body.appendChild(arka);
    acikModal = m;
    return m;
  }
  // adet girişi: − [sayı] +  (1 … en; aralık dışı değer yazılamaz)
  function adetGirisi(en, baslangic, degisti) {
    var sat = dom('div', 'pf-adet');
    var lbl = dom('label', null, 'Adet');
    var kutu = dom('div', 'kutu');
    var eksi = dom('button', null, '−'); eksi.type = 'button'; eksi.setAttribute('aria-label', 'Azalt');
    var giris = dom('input'); giris.type = 'number'; giris.min = '1'; giris.max = String(en); giris.step = '1'; giris.inputMode = 'numeric';
    var arti = dom('button', null, '+'); arti.type = 'button'; arti.setAttribute('aria-label', 'Artır');
    var id = 'pf-adet-' + Math.random().toString(36).slice(2); giris.id = id; lbl.htmlFor = id;
    kutu.appendChild(eksi); kutu.appendChild(giris); kutu.appendChild(arti);
    var enYazi = dom('span', 'en', '/ en fazla ' + sayi(en));
    var tum = dom('button', 'tum', 'Tümü'); tum.type = 'button';
    sat.appendChild(lbl); sat.appendChild(kutu); sat.appendChild(enYazi); sat.appendChild(tum);
    var deger = baslangic;
    var uygula = function (v, yaz) {
      v = Math.floor(Number(v));
      if (!Number.isFinite(v)) v = 1;
      v = Math.max(1, Math.min(en, v));
      deger = v;
      if (yaz !== false) giris.value = String(v);
      eksi.disabled = v <= 1; arti.disabled = v >= en; tum.disabled = v === en; tum.style.visibility = en > 1 ? 'visible' : 'hidden';
      degisti(v);
    };
    giris.addEventListener('input', function () {
      if (giris.value === '') { degisti(null); return; } // yazarken boş kalabilir; Oluştur kapalı
      var v = Number(giris.value);
      if (!Number.isFinite(v) || v < 1 || v > en || !Number.isInteger(v)) uygula(v); else uygula(v, false);
    });
    giris.addEventListener('blur', function () { if (giris.value === '' || Number(giris.value) !== deger) uygula(giris.value === '' ? deger : giris.value); });
    giris.addEventListener('keydown', function (e) { if (e.key === '-' || e.key === 'e' || e.key === 'E' || e.key === '.' || e.key === ',') e.preventDefault(); });
    eksi.addEventListener('click', function () { uygula(deger - 1); });
    arti.addEventListener('click', function () { uygula(deger + 1); });
    tum.addEventListener('click', function () { uygula(en); });
    setTimeout(function () { uygula(baslangic); giris.focus(); giris.select(); }, 0);
    return { satir: sat, deger: function () { return giris.value === '' ? null : deger; } };
  }
  function tablo(basliklar) {
    var t = dom('table', 'pf-tablo');
    var bas = dom('thead'), tr = dom('tr');
    basliklar.forEach(function (b) { var th = dom('th', b[1] || null, b[0]); tr.appendChild(th); });
    bas.appendChild(tr); t.appendChild(bas);
    var gv = dom('tbody'); t.appendChild(gv);
    return { tablo: t, govde: gv };
  }
  var hucre = function (tr, metin, sinif) { var td = dom('td', sinif || null, metin); tr.appendChild(td); return td; };
  // "(ürün başına 4)" gibi ek, Birim sütununda zaten var
  var parcaAdi = function (a) { return String(a.product_name || '').replace(/\s*\((?:ürün|montaj|araba) başına [^)]*\)\s*$/, '') || a.product_code || ''; };

  // ---------------- 1) Montaj kartı oluştur ----------------
  function olusturModali(d, ctx) {
    var en = d.olusturulabilir;
    var m = modalAc({
      baslik: 'Montaj kartı oluştur',
      altBaslik: (d.adim_adi || 'Adım ' + d.step_sequence) + ' · en fazla ' + sayi(en) + ' adet açılabilir',
      tamamYazi: 'Oluştur',
    });
    var cok = (d.altlar || []).length > 6;
    if (cok) m.kutu.classList.add('genis');
    var t = tablo([['İş emri'], ['Parça'], ['Kod'], ['Birim ihtiyaç', 's'], ['Hazır', 's'], ['Kilitlenecek', 's']]);
    var darbogazId = d.darbogaz && (d.darbogaz.work_order_id || d.darbogaz.work_order_no);
    var darMi = function (a) { return d.altlar.length > 1 && darbogazId && (a.work_order_id === darbogazId || a.work_order_no === darbogazId); };
    // set kapasitesi: bu parçayla kaç montaj yapılabilir
    var kapasite = function (a) { return a.birim > 0 ? Math.floor(a.hazir / a.birim + 1e-9) : Infinity; };
    var liste = (d.altlar || []).slice();
    // çok parçalı üründe montajı sınırlayan parçalar üstte: darboğaz, sonra kapasitesi az olanlar
    if (cok) liste.sort(function (x, y) { return (darMi(y) ? 1 : 0) - (darMi(x) ? 1 : 0) || kapasite(x) - kapasite(y); });
    var enAzKapasite = liste.length ? Math.min.apply(null, liste.map(kapasite)) : 0;
    var satirlar = liste.map(function (a) {
      var tr = dom('tr');
      var dar = darMi(a);
      if (cok && !dar && kapasite(a) > enAzKapasite + 1e-9 && kapasite(a) >= d.kalan) tr.className = 'tam';
      if (dar) { tr.className = 'darbogaz'; tr.title = 'Darboğaz: açılabilecek montaj adedini bu parça sınırlıyor'; }
      var wo = hucre(tr, a.work_order_no, 'wo');
      if (dar) wo.appendChild(dom('span', 'rozet', 'darboğaz'));
      hucre(tr, parcaAdi(a));
      hucre(tr, a.product_code || '—', 'kod');
      hucre(tr, '× ' + sayi(a.birim), 's');
      hucre(tr, sayi(a.hazir), 's');
      var kilit = hucre(tr, '', 's k');
      t.govde.appendChild(tr);
      return { a: a, kilit: kilit };
    });
    var giris = adetGirisi(en, en, function (q) {
      satirlar.forEach(function (s) { s.kilit.textContent = q == null ? '—' : sayi(Math.ceil(q * s.a.birim - 1e-9)); });
      m.tamam.disabled = q == null;
    });
    var bilgi = dom('div', 'pf-bilgi', 'Kullanılan parçalar alt iş emirlerinde kilitlenir; montaj kartı demonte edilince serbest kalır. Önce en eski tamamlanan kartlar kullanılır.');
    m.govde.appendChild(giris.satir);
    if (cok) {
      var yetersiz = liste.filter(function (a) { return kapasite(a) < d.kalan; }).length;
      m.govde.appendChild(dom('div', 'pf-bilgi', liste.length + ' alt iş emri · ' + (yetersiz ? yetersiz + ' parça kalan ' + sayi(d.kalan) + ' adede yetmiyor (üstte)' : 'tüm parçalar kalan adede yetiyor') + '. Soluk satırlar: parça yeterli.'));
    }
    m.govde.appendChild(t.tablo);
    m.govde.appendChild(bilgi);
    m.tamam.addEventListener('click', function () {
      var q = giris.deger();
      if (q == null || q < 1 || q > en) return;
      ctx.dispatch(ctx.eylem.boardCardCreateRequest({ work_order_id: ctx.woId, step_sequence: ctx.seq, quantity: q }));
      m.kapat();
    });
  }

  // ---------------- 2) Demonte (kısmi / tamamı) ----------------
  function demonteModali(c, ctx) {
    var qty = Number(c.quantity) || 0;
    if (qty < 1) return;
    var onizle = function (n) { return window.__pfMontajOnizle ? window.__pfMontajOnizle(c._id, n) : null; };
    var ilk = onizle(qty);
    if (ilk && ilk.success === false) { window.alert(ilk.error || 'Demonte edilemez'); return; }
    var m = modalAc({
      baslik: 'Demonte et',
      altBaslik: 'Montaj kartı · ' + sayi(qty) + ' adet' + (c.work_order_no ? ' · ' + c.work_order_no : ''),
      tamamYazi: 'Demonte et',
      simge: '⧉',
    });
    var t = tablo([['İş emri'], ['Parça'], ['Kod'], ['Kilitli', 's'], ['Serbest kalacak', 's']]);
    var bilgi = dom('div', 'pf-bilgi');
    if (window.__pfMontajOnizle) { var on0 = window.__pfMontajOnizle(c._id, qty); if (on0 && (on0.altlar || []).length > 6) m.kutu.classList.add('genis'); }
    var hata = dom('div', 'pf-hata'); hata.style.display = 'none';
    var satirCiz = function (o) {
      t.govde.textContent = '';
      ((o && o.altlar) || []).forEach(function (a) {
        var tr = dom('tr');
        hucre(tr, a.work_order_no, 'wo'); hucre(tr, parcaAdi(a)); hucre(tr, a.product_code || '—', 'kod'); hucre(tr, sayi(a.kilitli), 's'); hucre(tr, sayi(a.serbest), 's k');
        t.govde.appendChild(tr);
      });
    };
    var giris = adetGirisi(qty, qty, function (n) {
      hata.style.display = 'none';
      m.tamam.disabled = n == null;
      if (n == null) return;
      var o = onizle(n);
      satirCiz(o);
      if (n === qty) {
        bilgi.textContent = 'Kartın tamamı: ' + (o && o.geri_adim != null ? 'kart montajdan önceki adıma (' + o.geri_adim_adi + ') döner' : 'montaj kartı kaldırılır') + '; bütün kilitli parçalar serbest kalır.';
      } else {
        bilgi.textContent = 'Kart bölünür: ' + sayi(n) + ' adet demonte edilir' + (o && o.geri_adim != null ? ' (' + o.geri_adim_adi + ' adımına döner)' : '') + ', ' + sayi(qty - n) + ' adet montajda kalır ve kilitleri yerinde durur.';
      }
      m.tamam.textContent = n === qty ? 'Tamamını demonte et' : sayi(n) + ' adet demonte et';
    });
    m.govde.appendChild(giris.satir);
    m.govde.appendChild(t.tablo);
    m.govde.appendChild(bilgi);
    m.govde.appendChild(hata);
    m.tamam.addEventListener('click', function () {
      var n = giris.deger();
      if (n == null || n < 1 || n > qty) return;
      if (window.__pfSunucuIstegi) {
        m.tamam.disabled = true;
        window.__pfSunucuIstegi('board:montaj_demonte', { card_id: c._id, adet: n }).then(function (out) {
          if (out && out.success === false) { hata.textContent = out.error || 'Demonte edilemedi'; hata.style.display = ''; m.tamam.disabled = false; return; }
          m.kapat();
        });
        return;
      }
      // sunucuda montaj_demonte yoksa (gerçek arka uç): yalnız tamamı, eski yoldan
      if (n !== qty) { hata.textContent = 'Bu sürümde yalnız kartın tamamı demonte edilebilir.'; hata.style.display = ''; return; }
      var geri = c.pf_montaj && c.pf_montaj.kaynak_step != null && Number(c.pf_montaj.kaynak_step) < Number(c.step_sequence) ? Number(c.pf_montaj.kaynak_step) : null;
      if (geri != null) ctx.dispatch(ctx.eylem.boardCardMoveRequest({ card_id: c._id, target_step_sequence: geri, divergence_explanation: 'Demonte edildi' }));
      else ctx.dispatch(ctx.eylem.boardCardDeleteRequest({ card_id: c._id }));
      m.kapat();
    });
  }

  // ---------------- bağlayıcı adımın üstündeki şerit (tek satır) ----------------
  window.__pfMontajSerit = function (d, ctx) {
    if (!d || !ctx || !ctx.T) return null;
    var T = ctx.T, var_ = d.olusturulabilir > 0;
    var bekleyen = !var_ && d.kalan > 0 && d.darbogaz ? d.darbogaz.work_order_no + (d.darbogaz.product_code ? ' · ' + d.darbogaz.product_code : '') : null;
    var ozet = var_ ? d.olusturulabilir + ' adet daha oluşturulabilir' : d.kalan > 0 ? 'Montaja hazır set yok' : 'Bütün adet bu adıma ulaştı';
    // ayrıntılar title'da
    var ayrinti = [ozet, 'Hazır set: ' + d.hazir_set + ' · Kalan: ' + d.kalan + ' · ' + d.alt_sayisi + ' alt iş emri']
      .concat((d.altlar || []).map(function (a) {
        return '• ' + a.work_order_no + (parcaAdi(a) ? ' ' + parcaAdi(a) : '') + ': hazır ' + sayi(a.hazir) + ' / birim ' + sayi(a.birim) + ' = ' + a.set + ' set' + (a.kilitli ? ' · kilitli ' + sayi(a.kilitli) : '');
      }))
      .concat(d.darbogaz && (d.altlar || []).length > 1 ? ['Darboğaz: ' + d.darbogaz.work_order_no] : []).join('\n');
    return el(T, 'div', {
      className: 'pf-montaj-serit',
      'data-montaj-adim': ctx.seq,
      title: ayrinti,
      onPointerDown: durdur, onMouseDown: durdur, onTouchStart: durdur,
      style: { display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, background: var_ ? MOR_ACIK : '#F8FAFC', border: '1px solid ' + (var_ ? MOR_KENAR : '#E2E8F0'), borderLeft: '3px solid ' + (var_ ? MOR : '#94A3B8'), borderRadius: 8, padding: '4px 4px 4px 8px', margin: '0 0 6px', fontSize: 11.5, lineHeight: '18px' },
    }, [
      el(T, 'span', { 'aria-hidden': 'true', style: { fontSize: 12, color: var_ ? MOR : '#64748B' } }, var_ ? '⧉' : '🔒'),
      el(T, 'span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: var_ ? '#4C1D95' : '#334155' } }, [
        el(T, 'b', { key: 'o', style: { fontWeight: 700 } }, ozet),
        bekleyen ? el(T, 'span', { key: 'b', style: { color: '#B45309' } }, ' · bekleniyor: ' + bekleyen) : null,
      ]),
      var_ ? el(T, 'button', {
        type: 'button', className: 'pf-montaj-serit-dugme', onClick: tikla(function () { olusturModali(d, ctx); }),
        title: 'Hazır setlerden montaj kartı oluştur; kullanılan alt kartlar kilitlenir',
        style: { border: 0, background: MOR, color: '#fff', borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 600, lineHeight: '18px', cursor: 'pointer', whiteSpace: 'nowrap' },
      }, '+ Kart') : null,
    ]);
  };

  // ---------------- kart altı şerit (tek satır) ----------------
  var seritStil = function (arka, kenar, renk) {
    return { display: 'flex', alignItems: 'center', gap: 5, margin: '-4px 2px 6px', padding: '2px 4px 2px 8px', minHeight: 20, borderRadius: '0 0 7px 7px', background: arka, border: '1px solid ' + kenar, borderTop: 0, fontSize: 10.5, lineHeight: '16px', color: renk, whiteSpace: 'nowrap', overflow: 'hidden' };
  };
  window.__pfMontajKartEki = function (c, ctx) {
    if (!c || !ctx || !ctx.T || (!c.pf_kilit && !c.pf_montaj)) return null;
    var T = ctx.T;
    if (c.pf_kilit) {
      var no = c.pf_kilit.ust_work_order_no || 'üst iş emri';
      return el(T, 'div', {
        className: 'pf-montaj-kilit',
        title: 'Bu parça ' + no + ' montajında kullanıldı ve kilitli: taşınamaz, bölünemez, durumu değiştirilemez.\nKilidi açmak için ' + no + ' akış tahtasındaki montaj kartını demonte edin.',
        style: Object.assign(seritStil('#F1F5F9', '#E2E8F0', '#475569'), { paddingRight: 8 }),
      }, [el(T, 'span', { key: 'i', 'aria-hidden': 'true' }, '🔒'), el(T, 'span', { key: 't', style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, 'Kilitli · ' + no)]);
    }
    var mt = c.pf_montaj, kilitler = mt.kilitler || [];
    if (!kilitler.length) return null;
    var parca = kilitler.reduce(function (t, k) { return t + (Number(k.adet) || 0); }, 0);
    var demonteEdilir = !c.is_fire && !c.kalite_karti;
    var fire = !!c.is_fire;
    return el(T, 'div', {
      className: 'pf-montaj-kart',
      title: (fire ? parca + ' alt parça fireyle gitti' : parca + ' alt parça kilitli (' + kilitler.length + ' kart)') + (demonteEdilir ? '\nDemonte: adet seçerek montajı sökün; o adede düşen parçalar serbest kalır.' : ''),
      onPointerDown: durdur, onMouseDown: durdur, onTouchStart: durdur,
      style: seritStil(fire ? '#FEF2F2' : MOR_ACIK, fire ? '#FECACA' : MOR_KENAR, fire ? '#991B1B' : MOR_KOYU),
    }, [
      el(T, 'span', { key: 'i', 'aria-hidden': 'true' }, '⧉'),
      el(T, 'span', { key: 't', style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' } }, fire ? parca + ' parça fireyle gitti' : parca + ' parça kilitli'),
      demonteEdilir ? el(T, 'button', {
        key: 'd', type: 'button', className: 'pf-montaj-demonte', onClick: tikla(function () { demonteModali(c, ctx); }),
        title: 'Montajı söker: seçilen adede düşen kilitli parçalar serbest kalır',
        style: { border: '1px solid ' + MOR_KENAR, background: '#fff', color: MOR_KOYU, borderRadius: 5, padding: '0 7px', fontSize: 10.5, fontWeight: 600, lineHeight: '16px', cursor: 'pointer' },
      }, 'Demonte') : null,
    ]);
  };
})();
