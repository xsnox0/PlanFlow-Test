# PlanFlow-Test — proje notları (Claude için)

Son güncelleme: 2026-12-03 (en alttaki "2026-12-03 değişiklikleri" bölümüne bak). Bu dosya projenin **en son halini** anlatır; başka bilgisayarda kaldığın yerden devam etmek için önce bunu oku.

## KESİN KURALLAR

1. **Gerçek sunucuya (64.226.85.170) Claude hiçbir istek göndermez.** Test ederken gerçek sunucunun yerine sahte bir kaynak kullan (aşağıda "Veri Çek'i güvenli test etme").
2. **Veri aktarımı (`VERI-AKTAR.bat`, `veri-aktar.js` ya da arayüzdeki "Veri Çek" butonu) yalnızca kullanıcı açıkça isterse çalıştırılır.** Claude kendisi başlatmaz.
3. **Her değişiklikten önce yedek al:** `dosya.yedek-YYYYMMDD-HHMM`.
4. **`test-veri.json` içindeki iş emri adımları (`workorder[].steps`) asla değiştirilmez.** Gizleme/ekleme gibi işler yalnızca görüntüde ya da ayrı koleksiyonlarda yapılır.
5. **Güncellemeyi devreye almadan önce kullanıcıya haber ver.** Kullanıcı "at" deyince devreye al. Değişikliği önce hazırlık kopyasında dene (aşağıya bak). Sunucuyu yeniden başlatmak, sürmekte olan "Veri Çek"i yarıda keser; önce durumuna bak.

## Proje nedir

Şirketin PlanFlow ERP sisteminin **yerel test kopyası**. Değişiklikler gerçek sistemi bozmamak için önce burada denenir. Arayüzün kaynak kodu yok; derlenmiş paket doğrudan yamalanıyor. Arka uç ise sahte bir Node sunucusu.

## Klasör yapısı (proje köküne göre)

| Yol | Ne işe yarar |
|---|---|
| `planflow-web/` | Derlenmiş Expo / React Native Web arayüzü. **Kaynak kod ve source map yok.** |
| `planflow-web/_expo/static/js/web/AppEntry-145370556c156103eb725767540a0898.js` | Tek paket dosyası (~19,7 MB). Tüm düzenlemeler burada. |
| `planflow-web/index.html` | Paketi yükler. Script adresindeki `?v=...` önbellek kırıcı (şu an `?v=20261201-kop3`). |
| `test-sunucu/test-sunucu.js` | Sahte arka uç (Express + socket.io). API 5000, arayüz 8080. Genel `handle()` işleyicisi + özel eklemeler. |
| `test-sunucu/akis-tahtasi.js` | **Yeni.** Akış Tahtası (`board:*`) ve kalite kararı (`inspection:claim/approve/...`) işleyicileri. |
| `test-sunucu/veri-aktar.js` | Gerçek sunucudan **yalnızca okuyarak** veri çeker (`aktar()` fonksiyonu). Hem `VERI-AKTAR.bat` hem "Veri Çek" ekranı kullanır. |
| `test-sunucu/cevap-alanlari.json` | Her socket cevabında arayüzün beklediği alan adları (paketten çıkarılmış). |
| `test-sunucu/test-veri.json` | Tüm veriler (~100 MB). **Gerçek şirket verisi içerir.** |
| `test-sunucu/dosyalar/` | "Veri Çek" ile inen iş emri fotoğrafları/ekleri (~1,3 GB). `/api/files/download/*` buradan sunulur. |
| `test-sunucu/yuklemeler/` | Test ortamında yüklenen dosyalar (multer). |
| `yamalar/` | Paketi yamalayan betikler (aşağıda). |
| `tasarim-ornekleri/` | Kullanıcının hedef tasarım görselleri (kart penceresi, gerçek sistemin Akış Tahtası). |
| `VSCODE-PROMPT.md` | Bu çalışmanın ilk görev tanımı (Görev 1–4). |
| `*.yedek-*` | Yedekler (liste aşağıda). |

## Yeni bilgisayarda kurulum

1. **Node.js LTS** kur (https://nodejs.org). Geliştirme makinesinde v26 çalışıyor; LTS yeterli olmalı (LTS ile **doğrulanmadı**).
2. Komut satırında: `cd test-sunucu` → `npm install`
3. Başlat: kökte `BASLAT.bat` (Windows) ya da `test-sunucu` içinde `node test-sunucu.js`.
4. Tarayıcı: http://localhost:8080 (API: http://localhost:5000).
5. Giriş: `admin@test.local` / `1234`. Her hesap admin açılır, şifre kontrol edilmez.
6. Örnek Akış Tahtası: http://localhost:8080/akis-tahtasi/6b0937d09a2832b96cff263e (WO-2026-10338: Tesviye'li; Ara Kalite gizleme burada görülür).

**Taşırken kopyalanacaklar:**
- Gerekli: `planflow-web/`, `test-sunucu/` (`node_modules` hariç), `yamalar/`, kökteki `.bat`/`.md` dosyaları.
- `node_modules` gerekmez, `npm install` ile gelir.
- `test-sunucu/dosyalar/` isteğe bağlı (büyük). Kopyalanmazsa "Veri Çek" eksik fotoğrafları yeniden indirir.
- Eski yedekler (`*.yedek-*`) isteğe bağlı; toplamı birkaç yüz MB.
- **Uyarı:** `test-veri.json`, yedekleri ve `dosyalar/` gerçek şirket verisi içerir: müşteri adları, kişiler, parça görselleri, e-postalar. Bulut/USB ile taşırken dikkat et, paylaşma.

## İki proje: ana proje ve küçük proje (2026-12-01, kullanıcı isteği)
- **GitHub:** `xsnox0/PlanFlow-Test` **gizli** depo. Kullanıcı isteğiyle `test-sunucu/test-veri.json` (gerçek veri, ~86 MB) ve `ekran-goruntuleri/` da depoda. **Depo herkese açık yapılmamalı.** Yedekler, `dosyalar/`, `node_modules`, `araclar/` gitmez.
  - Başka bilgisayarda: `git clone` → `cd test-sunucu` → `npm install` → `BASLAT.bat`: sizde nasıl görünüyorsa öyle (aynı veri).
- **Ana proje** = depo kökü (bu dosyanın anlattığı her şey). Yerelde `http://localhost:8080`.
- **Küçük proje** = `kucuk-proje/`: yalnızca test iş emri WO-2026-10161 (Akış Tahtası + kalite ekranı), giriş ekranı yok (dar mod). Uzak link olarak açılan sürüm.
  - İçerik: `planflow-web/` (ana projenin paketi — kopya), `test-sunucu/` (ana projenin sunucu kodu — kopya) + **süzülmüş veri** `test-sunucu/test-veri.json` (~2 MB: test iş emri, kartları, hareketleri, muayeneleri, siparişi, makine/hol/operasyon/departman/rol tanımları; kullanıcılar e-postasız) + `uzak-ayar.json`.
  - Yerelde: `kucuk-proje/KUCUK-BASLAT.bat` → `http://localhost:8090`.
  - **Bulut (bilgisayar kapalıyken de açık):** kökteki `render.yaml` (Render Blueprint, ücretsiz plan). `rootDir: kucuk-proje`; dışarıya yalnızca kapı açılır: `UZAK_PORT=$PORT UZAK_HOST=0.0.0.0` (`uzak-kapi.js` `UZAK_HOST` desteği). API (5000) ve arayüz (8080) içeride. Ücretsiz plan 15 dk boşta kalınca uyur; yapılan değişiklikler yeniden başlayınca sıfırlanır. Render hesabını kullanıcı açar.
  - **Güncelleme:** küçük proje kendiliğinden güncellenmez. Ana projede paket/sunucu değişince `planflow-web/` ve `test-sunucu/*.js` kopyalanır; veri ana projeden süzülerek yeniden üretilir (betik: `node kucuk-proje/kucuk-veri-uret.js test-sunucu/test-veri.json kucuk-proje/test-sunucu/test-veri.json` — test iş emrine `work_order_id`/`work_order_no` ile ait kayıtlar, kullanıcılardan yalnızca `_id,name,full_name,first_name,last_name,username,role,is_active,is_admin,department_id`).
  - Bulut benzeri yerel deneme yapıldı (`API_PORT=5200 WEB_PORT=8280 UZAK_PORT=8290 UZAK_HOST=0.0.0.0`): yönlendirme, Veri Çek 403, yerel ağ IP'sinden erişim, socket (10 kart, 24 muayene), tarayıcıda tahta.

**Ortam değişkenleri (isteğe bağlı, `test-sunucu.js`):**
- `API_PORT`, `WEB_PORT`, `TEST_VERI` (veri dosyası yolu): ikinci bir deneme örneği çalıştırmak için.
- `PLANFLOW_URL`: veri çekme kaynağı (varsayılan gerçek sunucu). Testte sahte kaynağa çevir.

## Derlenmiş pakette çalışma

- **Modül biçimi (Metro):** `__d(function(g, r, i, a, m, e, d) { ... }, <ID>, [bağımlılıklar]);`
  - Bir modülü bulmak için `\r\n}, <ID>, [` metnini ara, geriye doğru `__d(function`'a git.
  - Dosya **CRLF** satır sonlu.
- **Önemli modüller:**

  | ID | İçerik | Arama anahtarı |
  |---|---|---|
  | 4381 | `AkisTahtasiScreen` (sütun listesi `Xr`) | `Object.defineProperty(_e, "AkisTahtasiScreen"` |
  | 4408 | `CardDetailModal` (kart penceresi) | `"CardDetailModal"` |
  | 4397 | `BoardColumn` (sütun bölümleri) | `"BoardColumn"` |
  | 4398 | `BoardCard` (kart, kalite rozeti) | `}, 4398, [` |
  | 1709 | board redux slice | `boardGetSuccess` |
  | 1711 | socket middleware (emit) | `BOARD_GET, {` |
  | 1686 | `SOCKET_EVENTS` | `BOARD_GET: 'board:get'` |
  | 3976 | `BOARD_THEME`, `KALITE_STEP_TYPES`, `stepDisplayName` | `"KALITE_STEP_TYPES"` |
  | 1745 | rota/menü listesi | `name: "Kaynaklar"` |
  | 1746 | ekran kaydı | `UretimHolleriScreen: ye.UretimHolleriScreen` |
  | 3950 | kenar çubuğu | `'/procurement': 'TEDAR` |
  | 4661 | **Yeni:** `VeriCekScreen` | `"VeriCekScreen"` |
- **Türkçe metinler kaçışlı yazılı:** `ı` → `ı`, `ü` → `\xfc`, `İ` → `İ`, `ş` → `ş`. Aramayı buna göre yap.
- **Yama betiği yazarken dikkat:**
  - Claude'un dosya yazma aracı `\uXXXX` kaçışlarını gerçek harfe çeviriyor. Betiklerde kaçışı kodla üret: `String.fromCharCode(92)` ya da `yamalar/` içindeki `@uXXXX` → `\uXXXX` yöntemi.
  - PowerShell 5.1 `Get-Content`/`Set-Content` UTF-8'i bozuyor; metin dosyalarını Edit aracıyla değiştir.
- **Önbellek:** Paket değişince `planflow-web/index.html`'deki `?v=` değerini artır, sonra sert yenile (Ctrl+F5).
- **Düzenleme sonrası kontrol:**
  1. `node --check <AppEntry.js>`
  2. Tarayıcıda ilgili ekranı aç, konsolda `EXCEPTION` olmadığını gör.
  - Başsız Chrome + DevTools ile otomatik kontrol yapıldı. O betikler geçici klasördeydi, projede yok.
- **Yama betikleri** (`yamalar/`; her biri eşleşme tam 1 değilse hiçbir şey yazmaz):
  1. `akis-tahtasi-paket-yamasi.js`: Görev 2–4 (19 düzenleme: modül 4381, 4397, 4398, 4408).
  2. `veri-cek-yamasi.js`: "Veri Çek" sayfası (1745, 1746, yeni 4661).
  3. `dosya-yonetimi-gizle.js`: "Dosya Yönetimi"ni menüden gizler (1745).
  4. `veri-cek-secim-yamasi.js`: "Veri Çek" sayfasına onay kutuları (4661). 2'den sonra uygulanır.
  5. `kalite-karti-kucult.js`: Akış Tahtası kalite kartı normal üretim kartı tasarımında (4398).
     - Durum rozeti adet satırının sağında ("PLAN DIŞI" yeri). Etiket satırı (tezgah yok / tezgah / kişi) normal karttaki gibi.
     - Sarı/mavi/yeşil zemin kaldırıldı. Düz çerçeve, "bekliyor" kesik çizgisi yok. Sol şerit rozet renginde (sarı → turuncu, mavi, yeşil, kırmızı).
     - "Kalite ← operasyon" satırı ve not gizli. Diğer kartlar değişmez.
     - Yeniden işlem kartı (`yeniden_islem: true`) da aynı: "Yeniden işlem" rozeti adet satırında, "Kalite ← …" satırı ve not ("Yeniden işlem · INS-…") gizli. Zemin ve şerit normal kart gibi.
     - 5 değişince zincir yeniden kurulur: `yedek-20261129-1310` → 5 → 6. Önceki hal: `yedek-20261129-1325`.
  6. `orta-tus-yeni-sekme.js`: Farenin orta tuşu yeni sekmede açar (1744 yönlendirici + dinleyici, 1736 socket.io emit).
     - Arayüzde gerçek `<a href>` yok, bu yüzden orta tuş hiçbir yerde çalışmıyordu.
     - Orta tuş, imleci el işareti olan öğeye uygulama içinde sahte bir sol tıklama gönderir (`window.__pfYeniSekme` işareti açıkken). Yönlendirici (`R`) çağrılırsa adres `window.open(_blank)` ile açılır, sekme yerinde kalır. İşaret 400 ms açık kalır.
     - Bu tıklama sürerken (eşzamanlı kısım) socket emit ve GET dışı fetch engellenir; orta tuş işlem yapamaz.
     - Gerçek bağlantı ve yazı alanlarında tarayıcı davranışı korunur. Tıklanabilir öğede otomatik kaydırma simgesi çıkmaz.
     - Denendi: kenar çubuğu (Siparişler → `/orders`), Akış Tahtası geri butonu (`/uretim-holleri`) yeni sekmede açıldı. Kart "tamamlandı" noktasında sunucuya olay gitmedi, kart değişmedi.
     - Sınır: Bir butonun işleyicisi sunucuya göndermeden önce ekranda bir şey açıyorsa (pencere, menü), orta tuşta da açılır. Sayfa geçişi 400 ms'den geç olursa mevcut sekmede olur.
  7. `tezgah-kalite-fire.js`: Kalitede tezgah yok, firede tezgah var (4398, 4408).
     - Kalite kartı: "tezgah yok" uyarısı yok; tezgah atanmışsa etiketi GÖRÜNÜR (2026-11-29 kullanıcı isteğiyle geri açıldı). Pencerede Tezgah satırı salt okunur; Hol satırı ve Atama'daki Tezgah seçimi yok (değiştirilemez).
     - Kalite kartı tezgahı, gönderildiği karttan gelir. Mevcut test kalite kartları tezgahsız kartlardan gönderildiği için tezgah boş.
     - Fire kartı: etiket satırı görünür (tezgah adı + hol, kişi). Tezgah yoksa "tezgah yok".
     - Sunucu (`akis-tahtasi.js`): kalite kartında `board:card_edit` `machine_id` yok sayılır. Kısmi tamamlamada açılan fire kartı tezgah/kişiyi kaynak karttan alır.
     - Gerçek sistemden gelen 4 fire kartından 3'ünde tezgah bilgisi yok; bunlarda "tezgah yok" görünür.
     - Fire kartında "⇄ <hol> holünde" etiketi gizli (hol zaten tezgah etiketinde; iki kez görünüyordu).
  8. `kaliteye-gonder-sebep.js`: "Kaliteye gönder"de isteğe bağlı sebep (4408).
     - Buton artık hemen göndermez. Pencerede sarı bir alan açılır: sebep kutusu (en çok 300 karakter), "Vazgeç" / "Kaliteye gönder". Enter gönderir, Esc kapatır. Boş bırakılırsa sebepsiz gider.
     - İstek `board:quality_check { ..., kaliteye_gonder: true, sebep }`.
     - Sunucu (`akis-tahtasi.js`): sebep muayeneye (`issue_description` sonuna "· Sebep: …", ayrıca `sebep` alanı, ilk log), kalite kartına (`kalite_sebep`, notu) ve hareket olayına yazılır.
     - Kalite kartının penceresinde "Sebep" satırı görünür (kalite durumunun altında).
     - Gönderme veri kopyasıyla hazırlık sunucusunda denendi (sebepli/sebepsiz). Gerçek ekranda yalnızca alan açıldı ve Vazgeç denendi.
  9. `uzak-adres.js`: Sunucu adresi girilen adrese göre (uzaktan erişim için). Paketin başına `__pfApi()` eklenir; 14 sabit `'http://localhost:5000'` ve `http://<ad>:5000` biçimleri buna bağlanır.
     - `localhost`/`127.0.0.1` → `http://localhost:5000`; 8080 portu (yerel ağ IP'si) → `<aynı ad>:5000`; diğer (uzak kapı/tünel) → `location.origin`.
  10. `dar-mod.js`: Uzak "dar mod" (`window.__pfDar` varken; yerelde yok, etkisiz). 1747 kabuk: kenar menüsü, üst çubuk, mobil alt çubuk gizli. 1744 yönlendirici: izinli olmayan adres → Akış Tahtası.
  11. `kalite-gecis.js`: Akış Tahtası'ndaki "🔬 Kalite x/y" düğmesi doğrudan kalite ekranına (`/inspection`) gider (4381). Önceden sağda yavaş açılan "kalite kayıtları" panelini açıyordu.
  12. `etiket-tek-satir.js`: Kart etiketleri (tezgah, hol, kişi) tek satırda; sığmayan yazı "…" ile kısalır (4398 stilleri `tagsRow`, `tag`, `tagText`). Bütün kartlar. Otomatik kişi etiketiyle kartlar 100 px'e çıkmıştı, 77 px'e indi.
  13. `kart-ferah.js`: Kart bilgileri ferah (4398). Adet satırı (`ee.row`) kırılabilir: "PLAN DIŞI" + durum rozeti sığmazsa rozet alt satıra iner, taşmaz. Tezgah etiketindeki hol kodu yalnızca fire kartında ve hol sütundan farklıysa (sütun başlığı holü zaten gösteriyor). Etiket boşluğu 6. Sonuç: "CNC-4-27", "Test Admin" kısalmadan sığıyor.
  14. `kalite-operasyon.js`: "Kaliteye gönder" kalite OPERASYONUNA (4408, 4397, 4398). Ayrıntı: "### 7. Kaliteye gönderme — kalite operasyonu + referans".
  - **Uygulama sırası:** 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13 → 14. 14'ten önceki hal (ve `akis-tahtasi.js`, `index.html`): `yedek-20261201-2216`. 13'ten önceki hal: `yedek-20261129-1643`. 12'den önceki hal: `yedek-20261129-1621`. 11'den önceki hal: `yedek-20261129-1618`. 5'ten önceki hal: `AppEntry...js.yedek-20261129-1310`. 6'dan önceki hal: `yedek-20261129-1317`. 7'den önceki hal (ve `akis-tahtasi.js`): `yedek-20261129-1336`. 8'den önceki hal (ve `akis-tahtasi.js`): `yedek-20261129-1537`. 9'dan önceki hal (ve `test-sunucu.js`, `.gitignore`): `yedek-20261129-1544`. 10'dan önceki hal (ve `test-sunucu.js`, `uzak-kapi.js`, `UZAK-ERISIM.bat`): `yedek-20261129-1556`.
  - **Zinciri yeniden kurma:** `AppEntry...js.yedek-20261129-1310` → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13 → 14 (bu sırayla). 2026-12-01'de 1310 → 5..13 zincirinin `yedek-20261201-2216` ile birebir aynı çıktığı doğrulandı.
  - `AppEntry...js.yedek-20261127-1559` = 1. yama uygulanmış hal. 2 ve 3 bunun üstüne uygulandı (doğrulandı).
  - Orijinal pakete (`.yedek-20261127-1534`) baştan 1→2→3 zinciri olarak **doğrulanmadı**.

## Yapılan değişiklikler

### 1. Akış Tahtası açılıyor (`board:*`)
- **Sorun:** Test sunucusunun `board:get`'e boş `state` dönmesi yüzünden ekran "yükleniyor"da kalıyordu.
- **Kodun yeri:** `test-sunucu/akis-tahtasi.js`.
  - `handleBoard()`: board olaylarını işler.
    - Çalışanlar: `get`, `join`, `leave`, `metrics_refresh`, `card_create/move/reorder/edit/delete/status_toggle`, `card_partial_complete/split/merge`, `fire_add`, `quality_check`, `quality_approval_record/list`, `message_*`, `set_plan_date`, `link_toggle`.
    - Diğerleri kilitlemeyen boş cevap döner.
  - `test-sunucu.js` içinde `require('./akis-tahtasi')` ile genel `handle()`'dan önce çağrılır.
- **`state` nasıl üretiliyor:** `buildState()`.
  - Adımlar iş emrinin `steps` dizisinin **kopyası** (`stepsOf()`). Kopyaya şunlar eklenir: `operation_name` (`operation` koleksiyonundan), `is_tesviye`, plan tarihi.
  - Kartlar `db.board_card` koleksiyonundan gelir.
  - Metrikler `metricsOf()` ile hesaplanır. Gerçek sistemden alınmış `board_snapshot[woId].metrics` varsa onu temel alır, adetleri kartlardan hesaplar.
- **Saklama** (`test-veri.json`):
  - `board_card`, `board_event` (hareketler), `board_quality_approval`, `board_message`, `board_plan_date`.
  - `board_snapshot`: gerçek sistemin hammadde, duruş, plan durumu ve metrik bilgileri.
- **Yayın:** Değişiklikler aynı iş emri odasına `board:state_patch` ile gider (`broadcast()`). Katılım bilgisi `board:presence_tick` ile yayılır.
- **Kişi etiketi = en son işlem yapan (2026-11-29, kullanıcı isteği):** `handle()` işlemi yapanı `islemYapan`'a koyar; `broadcast()` oluşan/değişen kartlara `operator_id/operator_name` olarak yazar (`sonIslemYapan()`). Kalite kartında "Kaliteye gönder"en kişi, kalite kararından sonra kaliteci görünür.
  - Hariç: `board:card_reorder` (sıralama) ve `board:card_edit` ile elle kişi seçimi (seçilen kişi kalır). Bağlantı kartları (`is_link`) hariç.
  - Uzak (dar mod) bağlantıda herkes "Uzak Kullanıcı" olduğu için orada isimler ayırt edilmez.
  - Hazırlık kopyasında denendi: A kaliteye gönderdi → kalite kartı A; B durum değiştirdi → kaynak kart B; sıralama değiştirmedi; elle seçim korundu.
- **Ek düzeltme:** Üretim Holleri'nde iş emri kartına tıklayınca çökme düzeltildi. `workorder:get_by_hall` cevabına doğru biçimli `hall_machines` eklendi (`test-sunucu.js`, `hallMachines()`).

### 2. Tesviye'den önce "Ara Kalite" gizleniyor
- **Kodun yeri:** Tek yer; paket modül 4381, `AkisTahtasiScreen` içindeki `Xr` useMemo. Hem üst operasyon şeridi (`BoardPlanBar`) hem sütunlar (`BoardColumns`) buradan beslenir.
- **Kural:**
  - Adım adında (`operation_name`/`name`) "tesviye" geçen ilk adımdan **önceki** kalite adımları gizlenir.
  - Karşılaştırma Türkçe İ/ı farkını yok sayar.
  - Kalite adımı: tip `KALITE_STEP_TYPES` içinde olan ya da adında "kalite"/"ara kontrol" geçen adım.
  - **Giriş Kalite (`qc_type: input`) ve Son Kontrol (`final`) gizlenmez.**
  - Tesviye yoksa hiçbir şey gizlenmez.
- **Veri:** Değişmez.
- **Örnekler:**
  - WO-2026-10338: 4. adım gizli, 6. adım görünür.
  - WO-2026-10339: Tesviye yok, gizleme yok.

### 3. Kart penceresi yeni tasarım (`tasarim-ornekleri/1-kart-penceresi-hedef.png`)
- **Kodun yeri:** Modül 4408 (`CardDetailModal`). Butonların işlevleri değişmedi.
- **Değişenler:**
  - ATAMA alanları alt alta, tam genişlik, KİŞİ üstte. Tesviye adımında Tezgah alanı yok, çünkü sunucu adıma `is_tesviye` ekliyor.
  - Aksiyonlar 2 sütunlu sabit ızgarada.
  - "Üretildiği kart" satırındaki çift `#` düzeltildi.
  - Kalite kartında "Kalite durumu" satırı var.

### 4. "Kaliteye gönder" ve kalite akışı
- **Buton:**
  - Operasyon ve fason sütunlarındaki kartlarda görünür. Kalite sütunlarında, fire kartında ve kalite kartında görünmez.
  - İkon tasarımdaki gibi "K" harfi. Onay sormadan çalışır.
- **İşleyiş:** `board:quality_check { source_card_id, kaliteye_gonder: true }`.
  - Kaynak karttan **1 adet** ayrılır ve **aynı sütunun KALİTE bölümüne** kalite kartı (`kalite_karti: true`) düşer.
  - Kartta 1 adet varsa kartın tamamı geçer.
  - `inspection` koleksiyonuna görev eklenir (`createInspection()`). Görev, kalite ekranında (`/inspection`) "İnceleme Bekliyor"da görünür.
- **Renkler:** `qc_inspection.tone` ile belirlenir; `syncKaliteCards()`, `applyKaliteDurum()`.

  | Durum | Renk | Ne zaman |
  |---|---|---|
  | İnceleme Bekliyor | sarı | ilk gönderildiğinde (yazı 2026-11-29'da "Bekliyor"dan değişti; `KALITE_DURUM`, `syncKaliteCards()` eski yazılı kartları da yeniler) |
  | İnceleniyor | mavi | kaliteci görevi üzerine alınca (claim) |
  | Onaylandı | yeşil | onaylanınca |

- **Kalite kararları** (`handleInspection()`, 2026-11-27 16:35'te devreye alındı):
  - **Onay:** Kart yerinde kalır, yeşil olur.
  - **Hurda:** Kart aynı sütunun **FİRE (HURDA)** bölümüne geçer. Aynı adımdaki kalite hurdaları tek kartta toplanır. İş emri `scrap_quantity` artar.
  - **Yeniden işlem (rework):** Kart kaliteden çıkar ve parçanın geldiği operasyon sütununa "Üretime hazır" olarak döner; üzerinde turuncu "Yeniden işlem" etiketi olur. İş emri `rework_quantity` artar. Hedef iş emri seçilirse kart o iş emrinin tahtasına geçer.
  - **Kısmi karar:** Kalan adet ayrı bir muayene olarak (`<no>-K`) incelemede kalır. Muayeneye bağlı kart varsa o da bölünür.
  - Kırmızı/Reddedildi rengi artık kartta kalıcı değil: hurdada fireye, yeniden işlemde üretime geçer.
- **Paket tarafı:**
  - Modül 4397: KALİTE bölümü (bu paket sürümünde yoktu, eklendi).
  - Modül 4398: kalite kartı zemin/kenar renkleri ve sarı rozet tonu.
  - Modül 4408: buton.

### 5. "Veri Çek" (menü: SİSTEM → Veri Çek)
- **Sayfa:** Modül 4661. E-posta ve şifre alır, ilerlemeyi gösterir, Durdur butonu var. Şifre saklanmaz.
- **Sunucu:** `test-sunucu.js` içinde:
  - `POST /test/veri-cek`: başlatır.
  - `GET /test/veri-cek/durum`: ilerleme.
  - `POST /test/veri-cek/durdur`: durdurur.
- **Okunanlar** (`veri-aktar.js`, `aktar()`):
  - Tüm `…:get_all/list` listeleri.
  - Her iş emri için `board:get`: kartlar, hareketler, kalite onayları, `board_snapshot`.
  - Kayıtlarda geçen fotoğraf/ekler: `GET /api/files/download/...` → `test-sunucu/dosyalar/`.
- **Güvenlik filtresi:** `safeEmit()` yalnızca `OKUMA_LISTESI` + `OKUMA_EK` (`board:get`, `file:list_folders`) olaylarını gönderebilir. REST'te yalnızca GET yapılır.
- **Bağlantı koparsa:** 8 kereye kadar bekleyip yeniden bağlanır (`baglan()`, `oku()`).
- **Birleştirme:**
  - Gerçek sistemden okunan iş emirlerinde test kartlarının yerini gerçek kartlar alır.
  - Okunamayanlarda test kartları korunur.
  - Eski veri `test-veri.yedek-<zaman>.json` olarak yedeklenir.
  - Durdur indirme aşamasında basılırsa o ana kadar çekilen veri yazılır. Daha erken basılırsa hiçbir şey yazılmaz.
- **Seçerek çekme (2026-11-29):** Sayfada onay kutuları var. Kullanıcı hangi listelerin ve ek verilerin (Akış Tahtası, fotoğraflar, diğer ekran verileri) çekileceğini seçer.
  - Seçenekler: `veri-aktar.js` → `SECENEKLER`. Sunucu `GET /test/veri-cek/secenekler` ile verir. `POST /test/veri-cek` gövdesinde `secim` dizisi gelir; gelmezse hepsi çekilir.
  - **Yalnızca çekilen koleksiyonlar değişir.** Seçilmeyenler ve okunamayanlar eski haliyle kalır (`{ ...db, ...cekilen }`). Önceden tam çekişte eski koleksiyonlar silinirdi.
  - Akış Tahtası seçilirse İş emirleri de çekilir (sayfada otomatik işaretlenir, sunucu da zorlar).
  - Fotoğraf yolları mevcut veri + çekilen veride aranır.
  - Seçim tarayıcıda hatırlanır (`localStorage.veriCekSecim`).
  - Sahte kaynakla hazırlık kopyasında denendi (yalnız sipariş, yalnız Akış Tahtası, seçimsiz, boş seçim). Gerçek sunucuyla denenmedi.
- **Dosya Yönetimi:** Klasör ağacı ve dosyaları artık **çekilmiyor** (`klasorler = false`). Menüden de gizlendi. Önceden inen Dosya Yönetimi dosyaları silindi.
- **Veri Çek'i güvenli test etme:**
  - Sahte bir socket.io kaynağı yaz (giriş, `:get_all`, `board:get`, `GET /api/files/download/` cevaplasın).
  - `PLANFLOW_URL=http://localhost:<port>` ile ikinci bir örnek başlat (`API_PORT=5100` vb.).
  - Test sunucusunu kendi kendine kaynak yapma: genel `listPayload` büyük listeleri ~10 kez tekrarlıyor ve takılıyor.

### 7. Kaliteye gönderme — kalite operasyonu + referans (2026-12-01, ekip kararı)
- **Neden:** Ekip (Cevdet abi, Mertkan) eski görselleştirmeyi yetersiz buldu: kalite parçası üretim operasyonunun (ör. "torna 2.op") içinde gösterilince planlama/PDF'teki kalite operasyonuyla karışıyor; kaliteye ne zaman gönderileceği anlaşılmıyor. Fikir: kalite hem operasyon (rotadaki "Ara Kalite") hem üretim operasyonunda bir FAZ; faz, operasyona referans verir. Herhangi bir operasyondan göndermenin kapısı kapanmaz, parça üretildiği operasyonla ilişkili kalır.
- **Akış:**
  1. Kart penceresi → "Kaliteye gönder": gerçek sistemdeki "Ara Kalite Kontrol" sorusu (paket modül 4445 `AraKontrolAyarModal`'ın metni): "Hedef adım: Ara Kalite", tezgah durdurulmalı/bekletilmeli mi? → **Hayır, gönder** / **Evet, tezgah bekliyor** (+ isteğe bağlı sebep).
  2. 1 adet (kartta 1 varsa tamamı) **kalite operasyonu sütununa** gider (`step_sequence` = kalite adımı, `source_step_sequence` = üretildiği operasyon). Kartta "← <üretildiği operasyon>" satırı; ayar kontrolünde "· ⏸ tezgah bekliyor" (kırmızı).
  3. Üretildiği operasyonun **KALİTE fazında referans** (kesik çizgili satır, ekstra kart değil): "🔍 1 adet → Ara Kalite ⏸ İnceleme Bekliyor". Tıklayınca kalite kartı açılır. Yalnızca kart bir kalite tipli (`quality`/`kalite`) sütundaysa gösterilir (eski sürüklenmiş kartlar için yanlış referans çıkmasın).
  4. Muayene: `step_name` kalite adımı, `prev_step_*` üretildiği operasyon, `ayar_kontrolu` (kalite ekranı en üstte yanıp sönerek gösterir — gerçek sistem özelliği), adet = gönderilen adet.
  5. **Onay** → kart kalite sütununda yeşil kalır, referans "Onaylandı · teslim al". Kart penceresinde **"Teslim al"** (`board:quality_check { kalite_teslim_al }`) → kart üretildiği operasyona, gönderilmeden önceki durumuyla (`kalite_gonderen_status`, yoksa hazır) döner; `kalite_onayli: true`. Referans kaybolur.
  6. **Hurda** → kart üretildiği operasyonun FİRE bölümüne. **Yeniden işlem** → üretildiği operasyona "üretime hazır".
  7. Ara kalite sütununa **sürüklenen** üretim kartı da aynı işlevle gönderilir (tamamı; `card_move` + ayar sorusu gerçek sistemdeki gibi paketten gelir).
- **Hedef seçimi (sunucu `kaliteHedefi`, pencere `kgHedef` aynı kural):** iş emrinin ara kalite adımı (tip `KALITE_STEP_TYPES`; `qc_type` final/input hariç); Tesviye'den önceki kalite adımları arayüzde gizli olduğundan hariç; kaynaktan sonraki ilk, yoksa ilk. **Hiç yoksa eski davranış:** aynı sütunun KALİTE bölümü.
- **Adlar:** adı olmayan kalite adımı `stepDisplayName` kuralıyla adlanır (process → "Ara Kalite", final → "Son Kontrol", input → "Giriş Kalite"); sunucu `stepName()` de aynısını yapar.
- **Kod:** sunucu `akis-tahtasi.js` → `araKaliteMi`, `kaliteHedefleri`, `kaliteHedefi`, `kaynakAdimi`, `kaliteyeGonder()`, `quality_check` içinde `kaliteye_gonder` / `kalite_teslim_al`, `card_move` başı, hurda/yeniden işlem `kaynakAdimi`. Paket: yama 14.
- **Denendi (veri kopyasıyla, 5000/8080'de kopya `TEST_VERI`):** WO-2026-10161: 2. sütundan gönder (Evet, tezgah bekliyor) → Ara Kalite (#9) kalite kartı + 2. sütunda referans; muayene adım "Ara Kalite", önceki "Talaşlı İmalat 3 Eksen 1. Operasyon", ayar ✓; claim + onay → referans "Onaylandı · teslim al"; Teslim al → kart 2. sütuna "hazır" döndü, referans kalktı. Sürükleme (3. sütun 2 adet → #9) → kalite kartı (kaynak 3); hurda → 3. sütun FİRE. Görseller: `ekran-goruntuleri/kalite-op-1..4-*.png`.
- **Açık sorular (ekiple netleşecek):** Teslim al'da kart yerine mi dönmeli, yoksa onayla birlikte bir sonraki operasyona mı geçmeli? Kısmi onayda (bir kısmı hurda) referans nasıl görünmeli? Birden fazla ara kalite adımı varsa kullanıcı seçsin mi?

### 6. Uzaktan erişim — dar mod, şifresiz (internet tüneli, 2026-11-29)
- **Kullanıcı kararı:** şifre ve giriş ekranı yok; tünelden yalnızca test iş emrinin Akış Tahtası + kalite ekranı. (Önce şifreli kapı yapılmıştı; kullanıcı şifresizi seçti, `uzak-sifre.txt` silindi.)
- **Kapı:** `test-sunucu/uzak-kapi.js`, `test-sunucu.js` içinde `io.on('connection')` öncesinde kurulur, her zaman açılır. Yalnızca `127.0.0.1:8090` (`UZAK_PORT`) dinler.
  - Sayfalar: yalnızca `/akis-tahtasi/<is_emri>` ve `/inspection`; diğer her adres (`/`, `/login` dahil) Akış Tahtası'na yönlenir. İş emri: `test-sunucu/uzak-ayar.json` `{ "is_emri": … }`, yoksa WO-2026-10161 (`6afc32eb9256fffc3c63ce3b`).
  - Sayfaya `<head>` başında betik eklenir: `window.__pfDar` (izinli adresler) + "Uzak Kullanıcı" oturumu `persist:root`'a yazılır (giriş ekranı çıkmaz) + altta "Akış Tahtası | Kalite" geçiş çubuğu.
  - REST: yalnızca `GET /api/files/download/*`. `/test/*` (Veri Çek) ve diğer `/api/*` → 403.
  - Socket: kapıdan geçen istekler `x-pf-uzak: 1` ile işaretlenir (dışarıdan gelen aynı başlık silinir); `test-sunucu.js` bunu `uzak.darMi(socket)` ile tanır.
    - **Kural (kullanıcı, 2026-11-29): test iş emri dışında hiçbir şey görünmez/yapılamaz; kalite ekranında da yalnızca o iş emri.**
    - İzinli: `auth:*` (hep "Uzak Kullanıcı", `user_uzak`); `inspection:get_*` (çıktı süzülür) ve kimlikli `inspection:*` yalnızca test iş emrinin muayenesinde; `quality_control:get_*` (çıktı süzülür); `board:*` yalnızca test iş emri (`work_order_id`/`wo_id` ve kart kimlikleri kontrol edilir); okumalar `machine/hall/workorder/user/order/shipment/purchase:get_all`, `notification:get_all/join`, `activity:log_view`. Gerisi (quality_control yazma dahil) → `success:false`.
    - Çıktı süzme (`uzak.suz`, `total/count/pagination` da düzeltilir): `workorder:get_all` → test iş emri; `inspection:*`/`quality_control:*` → test iş emrine ait (`work_order_id` ya da `work_order_no`); `order:get_all` → test iş emrinin siparişi; `shipment/purchase:get_all` → test iş emrine ait; `user:get_all` → e-posta vb. yok; `notification:get_all` → boş. Kalite ekranı 1657 yerine 17 muayene alır (hızlı).
    - Yayınlar: uzak bağlantılar `uzak` odasında. `io.emit` sarılı (`uzak.yayinlariSuz`): odaya yalnızca test iş emrine ait yayın gider (ör. `inspection:updated`). Genel `:created/:updated` yayınları (`socket.broadcast.except('uzak')`) uzak odaya hiç gitmez.
  - Hız: dosyalar bir kez gzip'lenip bellekte tutulur (paket 19,7 MB → 2,6 MB); sürümlü dosyalara 1 yıl önbellek.
- **Paket:** yama 9 (`uzak-adres.js`) + yama 10 (`dar-mod.js`).
- **Tünel:** `UZAK-ERISIM.bat` → `araclar/cloudflared.exe tunnel --url http://localhost:8090` (Cloudflare quick tunnel, hesap gerekmez). Adres (`https://….trycloudflare.com`) her açılışta değişir. `araclar/` GitHub'a gitmez. cloudflared 2026.11.2, imza: Cloudflare, Inc.
- **Denendi:** kapı yönlendirmeleri, 403'ler, gzip; socket kısıtları (başka iş emri tahtası/kartı, stok, sipariş silme reddedildi; e-posta yok; iş emri listesi 1); tünel adresinde giriş ekranı olmadan Akış Tahtası ve kalite ekranı (1657 muayene, tünelden birkaç saniyede yüklenir). Yerel (5000/8080) kullanım değişmedi.
- **Uyarı:** Tünel açıkken adresi bilen herkes bu iki ekrana (gerçek kalite verisi dahil) "Uzak Kullanıcı" olarak girer ve kalite/Akış Tahtası işlemi yapabilir. İş bitince tünel penceresini kapat.

## Yedekler (geri dönüş)

| Dosya | Yedekler (ek) | Not |
|---|---|---|
| `AppEntry-...js` | `1534` (orijinal), `1559` (Görev 2–4 sonrası), `1710`, `1715` (Dosya Yönetimi gizlemeden hemen önce) | |
| `index.html` | `1534`, `1559`, `1618` | |
| `test-sunucu.js` | `1534` (orijinal), `1559`, `1618`, `1635` | |
| `akis-tahtasi.js` | `1559`, `1618`, `1635`, `1720` (hareket sınırı kaldırılmadan önce) | |
| `veri-aktar.js` | `1559` (orijinal), `1618`, `1635`, `1710` | |
| `test-veri.json` | `test-veri.json.yedek-20261127-1534` (Görev 1 öncesi) | "Veri Çek" kendi yedeklerini `test-veri.yedek-<ms>.json` olarak alır. |

Ekler 2026-11-27 tarihli, `yedek-20261127-HHMM` biçiminde. Yeni bilgisayarda (2026-11-29) seçerek çekme öncesi: `AppEntry`, `index.html`, `test-sunucu.js`, `veri-aktar.js` için `yedek-20261129-1255`. Eski yedekler repoda yok. Geri dönmek için sunucuyu durdur, yedeği asıl adın üzerine kopyala, `index.html` `?v=` değerini artır.

## Test edilenler

- **Doğrulandı:**
  - Socket testleri (iki bağlantı, yayın dahil): kart oluştur, taşı, sırala, durum, kısmi tamamla, böl, birleştir, fire, düzenle, sil, kaliteye gönder, dört renk durumu, hurda→FİRE, rework→üretim, rework hedef iş emri, kısmi karar.
  - Başsız Chrome'da:
    - Akış Tahtası açılıyor; Tesviye öncesi Ara Kalite gizli.
    - Kart penceresi tasarıma uygun.
    - "Kaliteye gönder" tıklaması ve canlı renk değişimi çalışıyor.
    - Görev kalite ekranında görünüyor.
    - Üretim Holleri tıklaması çökmüyor.
    - Fotoğraflar görünüyor.
    - Veri Çek sayfası çalışıyor (sahte kaynakla).
    - Dosya Yönetimi menüde yok.
  - Gerçek veri çekme kullanıcı tarafından çalıştırıldı. 16:13 ve 17:09 çekişleri başarılı; 17:09'da 1103 iş emri ve ~1470 kart geldi.
- **Doğrulanmadı / yarım:**
  - Böl, Birleştir, Fire, Düzenle, Sil, Tamamlanan adet pencerelerinin formları tarayıcıda tıklanarak denenmedi; yalnızca aynı alanlarla socket üzerinden denendi.
  - Hurda/rework sonrası kart görünümü tarayıcıda görsel olarak kontrol edilmedi; mevcut bileşenlerle çiziliyor.
  - 17:12'de başlatılan üçüncü "Veri Çek", Akış Tahtası aşamasında (625/1104) kullanıcı tarafından durduruldu. Bu aşamada durdurmak hiçbir şey yazmaz; test verisi 17:09 çekişindeki haliyle duruyor.
  - Fotoğraflar: 850 iş emri fotoğrafından ~600'ü indi. Gerçek sunucuda da olmayan ~129 dosya hiç gelmiyor.

## Bilinen sorunlar, varsayımlar, sıradaki işler

- **Hareket kaydı sınırı kaldırıldı (17:20):** Önceden `mkEvent()` `board_event`'i 20.000 ile sınırlıyordu. Gerçek sistemden gelen 21.284 kaydın en eski 1.284'ü bu yüzden silindi; şu an dosyada 20.000 var. Bir sonraki tam "Veri Çek" ile hepsi geri gelir.
- **Bekleyen küçük değişiklik (devreye alınmadı):**
  - `test-sunucu.js`'teki `if (!yeni.__dosya_agaci && db.__dosya_agaci) yeni.__dosya_agaci = db.__dosya_agaci;` satırı silinmeli.
  - Ayrıca `test-veri.json`'dan `__dosya_agaci` anahtarı kaldırılmalı (sunucu kapalıyken).
  - Menü gizlendiği için etkisi yok, temizlik işi. Hazırlık kopyası geçici klasördeydi, bu makinede yok.
- **Varsayımlar:**
  - Kısmi tamamlama: tamamlanan adet aynı sütunda TAMAMLANDI'ya düşer, sonraki adıma geçmez.
  - Taşınan kart hedefte "Üretime hazır" olur.
  - Rework'te hedef iş emri boşsa yeni iş emri **açılmaz**, aynı iş emrinde kalır. Gerçek verideki 61 rework kaydı böyle; kalite ekranındaki "boş bırakılırsa yeni iş emri" yazısıyla çelişiyor.
  - Birden fazla Tesviye varsa ilki esas alınır.
- **Metrikler:** "Tahmini bitiş" gerçek sistemden gelmişse onu, yoksa kaba bir hesabı gösterir.
- **`material_density:get_all`:** Gerçek sunucu tarafında hata veriyor, liste boş.
- **Boş kalan ekranlar:** Gerçek iş kuralları (stok düşme, PDF/Excel, CAM/CMM analizleri) test sunucusunda yok; bu ekranlar boş/taklit sonuç döner.
- **Tek tek açılan ekranlar:** Sunucuda tek tek açılan bazı ekran verileri aktarılmıyor; test sunucusu elindeki listelerden üretiyor. Farklı görünen ekran olursa tek tek eklenmeli.

## Kullanıcıyla çalışma notları

- Kullanıcı Türkçe yazar. Sade dil tercih eder, teknik ayrıntıyı az tut.
- İstediğini genelde örnek fotoğraflarla gösterir; tasarımı görsele göre yap.
- ERP'nin geliştiricisi değil, kullanıcısı. Kaynak kodu yok.
- Önemli kararlarda önce sor. Değişikliği hazırla → haber ver → "at" deyince devreye al.
- Kullanıcı arada "Veri Çek" çalıştırıyor olabilir. Sunucuyu yeniden başlatmadan önce `GET /test/veri-cek/durum` ile kontrol et.
- Birkaç dakika yeni ilerleme satırı gelmemesi takıldığı anlamına gelmez; gerçek sunucu bazı iş emirlerinde yavaş.


## 2026-12-03 değişiklikleri

Ayrıntılı günlük: `xsnox0/coskun-abi-mbom` deposundaki `planflow-test-yama/OKU-BENI.md` (ve o deponun `CLAUDE.md`'si).
Test verisini değiştiren betikler de orada: `scripts/pf_*.js up|down test-sunucu/test-veri.json`.

- **Yeni yama `yamalar/siparis-bagli-agac.js`** (uygulama: `node yamalar/siparis-bagli-agac.js planflow-web/_expo/static/js/web/AppEntry-….js`):
  - Sipariş Detayı'nda "Sipariş Kalemleri" ürün ağacı: # kolonu 1 / 1.1 / 1.1.1, aç/kapat oku (› / ⌄), Reddit tarzı çizgiler,
    alt kalemlerde "Alt İş Emri Ekle", parça no altında "SAS: n". Ağaç eşleşmezse eski düz liste.
  - `kalemAnaIsEmirleri`: kalemin ana iş emri yoksa alt iş emirleri gösterilir.
  - Akış Tahtası: alt iş emri olan her iş emrinin üretim kartlarında "⧉ N alt kalem k/N" butonu + ilerleme çubuğu;
    tıklayınca alt kalem listesi (arama, % çubukları, karta tıklayınca o iş emrinin akış tahtası).
- **`planflow-web/bom-agac.js`** (yeni): EBOM'dan üretilen sipariş kalemi ağacı. `index.html` bunu AppEntry'den önce yükler.
  Önbellek: `bom-agac.js?v=20261203-17`, AppEntry `?v=20261203-agac27`.
- **`test-sunucu/test-sunucu.js`**: iş emri kaydı gerçek sunucu gibi (WO-YYYY-N / -k numara, MAIN/SUB tip, is_deleted, kalemde planlanan adet artışı);
  silinmiş kayıtlar listelenmez; yeni iş emrine hedef adedi kadar ilk kart (`hedefKarti`); iş emri listesine `pf_uretilen`, `pf_ilerleme`,
  `pf_genel` (alt iş emirleri dahil özyinelemeli ilerleme) eklenir. Gerçek sunucu bu alanları göndermez.
- **`test-sunucu/test-veri.json`** (yalnız yerel test kopyası): 19746202630 siparişine GE070101 (469 parça) + GE070102 (81 parça) kalemleri,
  eski 26Y00244KE / 26Y00235KE `is_deleted` + `merged_into`; 519 yeni iş emri (WO-2026-10344 / 10345 ve altları), ARM altına 21 alt iş emri,
  ÖRNEK rotalar, 363 rastgele örnek kart, ara montajlarda Mekanik Montaj → Son Kontrol → Mekanik Montaj.
  Geri alma dosyaları (`test-veri.json.*-geri.json`) .gitignore yüzünden depoda yok; iş bilgisayarında duruyor.
  UYARI: "Veri Çek" yapılırsa bu değişiklikler kaybolur.
- `test-sunucu/workorder-silinen-ARM-20261203-1554.json`: kullanıcı onayıyla silinen iki deneme ARM iş emrinin kopyası.
- **17:20 sonrası:** GE070101 altındaki 470 iş emri test verisinde TAMAMLANDI gösteriliyor (`coskun-abi-mbom/scripts/pf_urun_tamamla.js up|down`).
  Butonda artık "k/N" yerine genel yüzde; iş emri listesi her Akış Tahtası açılışında tazelenir.
- **Günlük rapor (Word, ekran görüntüleriyle):** `belgeler/PLANFLOW_GUNCELLEME_20261203.docx`.
- İş bilgisayarındaki yerel klasör 2026-12-03 17:30'da bu deponun git kopyası yapıldı (önceden zip'ti): `git pull` / `git push` doğrudan çalışır.

## 2026-12-09: Her dosyada ağaç (Öğe No notundan)
- `planflow-web/bom-agac.js` ve `tek-sayfa/bom-agac.js` içindeki `__pfAgacKur` artık şu sırayla dener: `parent_line_number` → kalem notundaki `Öğe No: 1.2.1` satırı → EBOM eşleşmesi (GE070101/GE070102).
- Not yolu: kalemlerin en az %80'inde Öğe No olmalı ve en az biri noktalı (alt kalem) olmalı; üst öğe yoksa en yakın mevcut üst öğeye bağlanır (1.2.1 → 1.2 yoksa 1). Koşul tutmazsa düz liste.
- Console kodu v5.6 (`ENG-HAVACILIK-ERP/eng-havacilik/console-snippets/COSKUN_ABİ_BAGLAYICI_v5.6*`) Öğe No satırını her zaman nota yazar; bu yüzden v5.6 ile girilen her sipariş burada ağaç görünür.
- Denendi (Node, gerçek test verisiyle): 26Y00244KE (469 kalem) ve 26Y00235KE (81 kalem) için nottan kurulan ağaç EBOM eşleşmesiyle birebir aynı; hiç görülmemiş bir ürün doğru seviyelendi; Öğe No'suz sipariş düz kaldı. Tarayıcıda görsel kontrol yapılamadı (bulut ortamında sunucu yavaş açıldı).
- Paket (`AppEntry`) değişmedi; `bom-agac.js?v=` 20261209-oge yapıldı (Ctrl+F5).
