# PlanFlow Test Ortamı: Akış Tahtası, Kart Penceresi ve "Kaliteye Gönder"

> Bu prompt ile birlikte `tasarim-ornekleri/` klasöründeki iki görseli de ekle:
> - `1-kart-penceresi-hedef.png`: kart penceresinin OLMASI İSTENEN hali (benim tasarımım)
> - `2-akis-tahtasi-gercek-sistem.png`: gerçek sistemdeki Akış Tahtasının şu anki hali (referans)

---

## Bağlam

Bu klasör (`PlanFlow-Test`), şirketimizin PlanFlow ERP sisteminin **yerel bir test kopyası**. Gerçek sistemi bozmamak için değişiklikleri önce burada deniyorum.

- **Arayüz:** `planflow-web/` klasöründe. Sadece **derlenmiş** bir Expo / React Native Web paketi var: `planflow-web/_expo/static/js/web/AppEntry-145370556c156103eb725767540a0898.js` (yaklaşık 19,7 MB). Kaynak kod ve source map **yok**. Kod küçültülmüş (değişken adları kısa) ama okunabilir biçimde. Türkçe metinler JS kaçış biçiminde yazılı (`ı`, `\xfc` gibi); metin ararken buna dikkat et.
- **Sahte arka uç:** `test-sunucu/test-sunucu.js` (Express + socket.io). Arayüz 8080, API 5000 portunda çalışıyor. Veriler `test-sunucu/test-veri.json` dosyasında; içinde gerçek sistemden aktarılmış 1102 iş emri var.
- `test-sunucu/cevap-alanlari.json`: her socket cevabında arayüzün beklediği alan adları.
- **Çalıştırma:** `test-sunucu` klasöründe `node test-sunucu.js`, ya da `BASLAT.bat`. Giriş bilgisi: `admin@test.local` / `1234` (her hesap admin açılır).

### KESİN KURALLAR
1. Gerçek sunucuya (**64.226.85.170**) hiçbir istek gönderme. `VERI-AKTAR.bat` / `veri-aktar.js` dosyalarını çalıştırma.
2. Herhangi bir dosyayı değiştirmeden önce yedeğini al (ör. `AppEntry-...js.yedek-YYYYMMDD-HHMM`, `test-sunucu.js.yedek-...`).
3. Derlenmiş pakette yalnızca gereken modülleri değiştir. Her düzenlemeden sonra dosyanın hâlâ çalıştığını tarayıcıda kontrol et. Tarayıcı önbelleği yüzünden eski dosya gelebilir; sert yenileme yap ya da `index.html`'deki script adresine `?v=...` ekle.
4. `test-veri.json` içindeki iş emirlerinin adımlarını (steps) **silme veya değiştirme**. "Ara Kalite" kuralı yalnızca görüntüyle ilgili (aşağıya bak).

---

## GÖREV 1: Akış Tahtası test ortamında açılmıyor, düzelt

**Belirti:** `http://localhost:8080/akis-tahtasi/<iş emri _id>` adresi açılıyor ama ekran "Akış tahtası yükleniyor..." yazısında sonsuza kadar kalıyor. Örnek iş emri: `6b09451e9a2832b96cff2a1a` (WO-2026-10339).

**Neden:** Arayüz `board:get` olayını gönderiyor ve cevapta bir `state` nesnesi bekliyor (`cevap-alanlari.json` → `"board:get_response": {"state":"obj"}`). Test sunucusundaki genel `handle()` fonksiyonu bunu sıradan bir "get" sanıyor: boş `board` koleksiyonunda arıyor, `fitFields` de `state: {}` döndürüyor. Gerçek arka uç bu `state`'i iş emrinin adımlarından, kartlardan ve metriklerden hesaplıyor. Test sunucusunda bu hesap hiç yok.

**Yapılacaklar:**
1. Paketteki `AkisTahtasiScreen` modülünü oku: `Object.defineProperty(_e, "AkisTahtasiScreen"` araması, dosyada yaklaşık 18.022.262. karakter civarı, modül yaklaşık 80 KB. Arayüzün `state` içinde hangi alanları okuduğunu çıkar: sütunlar/adımlar, kartlar, metrikler (hedef, hammadde, işlemde, üretilen, fire, tahmini bitiş), presence, ticker vb.
2. `test-sunucu.js`'e, genel işleyiciden **önce** çalışan özel `board:*` işleyicileri ekle. Tüm board olayları paketteki `SOCKET_EVENTS` nesnesinde `BOARD_...` adlarıyla tanımlı. En azından şunlar çalışmalı:
   - `board:get`, `board:join`, `board:leave`, `board:metrics_refresh`
   - `board:card_create`, `board:card_move`, `board:card_reorder`, `board:card_edit`, `board:card_delete`, `board:card_status_toggle`
   - `board:card_partial_complete`, `board:card_split`, `board:card_merge`, `board:fire_add`
   - `board:quality_check`, `board:quality_approval_record`, `board:quality_approval_list`
   - Kalanlar (`message_*`, `raw_material_*`, `machine_downtime_*`, `set_plan_date` vb.) arayüzü kilitlemeyecek, mantıklı boş cevaplar dönsün.
3. Kartları kalıcı tut (ör. `db.board_card` koleksiyonu, iş emri `_id`'sine bağlı). `state`'i her istekte iş emrinin `steps` dizisinden ve bu kartlardan hesapla. Cevap alan adları `cevap-alanlari.json` ile uyumlu olsun. Kart değişince aynı iş emri odasındaki diğer soketlere yayın yap (`board:join` ile odaya alınıyorlar).
4. Kontrol: Akış Tahtası açılsın. Sütunlar iş emrinin adımlarıyla eşleşsin ve şu işlemler hatasız çalışsın: kart oluşturma, taşıma, bölme, birleştirme, kısmi tamamlama, fire, düzenleme, silme.

---

## GÖREV 2: Tesviye'den önce "Ara Kalite" sütunu gösterilmeyecek

- Kural: **Tesviye'den önce hiçbir zaman Ara Kalite sütunu olmayacak.** Kalite adımı yalnızca Tesviye'den **sonra** olabilir.
- Mevcut iş emirlerinde Tesviye'den önce tanımlı "Ara Kalite" adımları var (görsel 2'de Talaşlı İmalat sütunlarının arasında). Bunlar **Akış Tahtasında gösterilmesin**, ne sütun ne de üstteki operasyon şeridinde. Veri değiştirilmeyecek, sadece görüntüden gizlenecek.
- Tesviye adımını operasyon adından bul (büyük/küçük harf ve Türkçe `İ/ı` farkını gözet: "Tesviye", "TESVİYE"). Kalite adımını adım tipinden (`qc`/kalite tipi) ya da operasyon adında "Kalite" geçmesinden bul.
- Tesviye'den **sonraki** kalite adımı/sütunu olduğu gibi kalsın.
- İş emrinde Tesviye adımı hiç yoksa hiçbir şeyi gizleme ve bu durumu bana raporla.
- Gizleme mantığını tek yerde uygula (tercihen tahtanın sütun listesinin üretildiği yerde) ve bana nerede yaptığını söyle.

---

## GÖREV 3: Kart penceresinin yeni tasarımı (görsel 1)

Akış Tahtasında bir karta tıklanınca açılan pencere, `1-kart-penceresi-hedef.png` görselindeki gibi olacak:

- **Başlık:** `Kart · {adet} adet · #{kart kısa id}`. Altında küçük gri yazıyla `{operasyon adı} (#{adım sırası})`. Sağ üstte kapatma (×) butonu.
- **Bilgi kutusu** (açık gri zemin, etiket-değer satırları): Kartı açan (ör. "Kısmi tamamlama"), Üretildiği kart (`#992e · adım 1`, monospace yazı). Mevcut diğer bilgi satırları da aynı stilde kalsın.
- **ATAMA bölümü:** küçük gri başlık "ATAMA", altında "KİŞİ" etiketi ve tam genişlikte kişi seçme listesi.
- **ÜRETİM AKSİYONLARI bölümü:** 2 sütunlu ızgara. Her buton bir kutucuk: solda ikon, sağda kalın başlık ve altında küçük gri açıklama.
  - **Tamamlanan adet** (vurgulu, mor dolgu, beyaz yazı, onay ikonu): "{adet}'in tümünü veya bir kısmını işaretle"
  - **Böl:** "iki ayrı kart"
  - **Birleştir:** "diğer kartları al"
  - **Fire ekle:** "hurdaya ayır"
  - **Düzenle:** "adet, tezgah, notlar"
  - **Kaliteye gönder:** "sadece 1 adet gider" (YENİ, Görev 4)
- **HAREKETLER ({sayı}) bölümü:** kartın hareket geçmişi. Kayıt yoksa ortada italik gri "Bu karta ait kayıt yok."
- **Alt çubuk:** solda turuncu "Sil" butonu, sağda kenarlıklı "Kapat" butonu.
- İçerik uzunsa orta kısım kaydırılabilir olsun; başlık ve alt çubuk sabit kalsın.
- Mevcut butonların işlevleri **değişmeyecek**, sadece görünüm ve yerleşim yenilenecek.

---

## GÖREV 4: "Kaliteye gönder" butonu ve işleyişi (YENİ)

- Buton, kart penceresinin ÜRETİM AKSİYONLARI ızgarasında, **tüm operasyon sütunlarındaki** kartlarda görünecek.
- Karttaki adet kaç olursa olsun, basınca **yalnızca 1 adet** ayrılır:
  - Kaynak kartın adedi 1 azalır.
  - Ayrılan 1 adet, yeni bir kart olarak **aynı operasyon sütunundaki "KALİTE" bölümüne** düşer (görsel 2'de "Talaşlı İmalat 5 Eksen 3. Operasyon" sütunundaki KALİTE bölümü gibi). Ayrı bir sütun açılmaz.
  - Kartta zaten 1 adet varsa kartın tamamı KALİTE bölümüne geçer.
  - Paketteki mevcut `board:quality_check` akışı uygunsa onu kullan. Cevabı `created_cards`, `source_card_id`, `source_remaining`, `event` alanlarını içeriyor.
- Kalite kartı, kalite ekranında (muayene/inspection listesi) kalitecinin görebileceği bir görev oluşturur. Test sunucusunda bunu `inspection` / `quality_control` koleksiyonuna bağlı bir kayıtla yap.
- **Durum renkleri:** kalite kartı sonuç girildikten sonra da **aynı yerde kalır**, sadece rengi ve etiketi değişir:
  - 🟡 **Sarı / "Bekliyor":** ilk gönderildiğinde
  - 🔵 **Mavi / "İnceleniyor":** kaliteci görevi kalite ekranında üzerine aldığında
  - 🟢 **Yeşil / "Onaylandı":** onaylanınca
  - 🔴 **Kırmızı / "Reddedildi":** reddedilince
- Kalite ekranındaki durum değişikliği tahtadaki kartın rengini anında güncellesin (socket yayını).
- Kalite sonucu girilmesi kartın adetlerini otomatik değiştirmesin (fireye yazma, sonraki adıma geçirme yok). Sadece durum ve renk değişir.

---

## Bitince bana şunları raporla

1. Hangi dosyaların hangi kısımlarını değiştirdin, aldığın yedeklerin adları.
2. Akış Tahtasının açıldığını ve her işlemin çalıştığını nasıl test ettin; çalışmayan bir şey kaldıysa açıkça yaz.
3. Görev 2'deki gizleme kuralının hangi iş emirlerinde etkili olduğuna bir örnek; Tesviye adımı olmayan iş emri varsa onu da yaz.
4. Kaliteye gönder akışının dört renk durumunu nasıl denedin.
5. Emin olamadığın ya da varsayım yaptığın her nokta.
