# PlanFlow-Test — proje notları (Claude için)

Son güncelleme: 2026-11-27. Bu dosya projenin **en son halini** anlatır; başka bilgisayarda kaldığın yerden devam etmek için önce bunu oku.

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
| `planflow-web/index.html` | Paketi yükler. Script adresindeki `?v=...` önbellek kırıcı (şu an `?v=20261127-vericek5`). |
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
  - **Uygulama sırası:** 1 → 2 → 3.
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
  | Bekliyor | sarı | ilk gönderildiğinde |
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
- **Dosya Yönetimi:** Klasör ağacı ve dosyaları artık **çekilmiyor** (`klasorler = false`). Menüden de gizlendi. Önceden inen Dosya Yönetimi dosyaları silindi.
- **Veri Çek'i güvenli test etme:**
  - Sahte bir socket.io kaynağı yaz (giriş, `:get_all`, `board:get`, `GET /api/files/download/` cevaplasın).
  - `PLANFLOW_URL=http://localhost:<port>` ile ikinci bir örnek başlat (`API_PORT=5100` vb.).
  - Test sunucusunu kendi kendine kaynak yapma: genel `listPayload` büyük listeleri ~10 kez tekrarlıyor ve takılıyor.

## Yedekler (geri dönüş)

| Dosya | Yedekler (ek) | Not |
|---|---|---|
| `AppEntry-...js` | `1534` (orijinal), `1559` (Görev 2–4 sonrası), `1710`, `1715` (Dosya Yönetimi gizlemeden hemen önce) | |
| `index.html` | `1534`, `1559`, `1618` | |
| `test-sunucu.js` | `1534` (orijinal), `1559`, `1618`, `1635` | |
| `akis-tahtasi.js` | `1559`, `1618`, `1635`, `1720` (hareket sınırı kaldırılmadan önce) | |
| `veri-aktar.js` | `1559` (orijinal), `1618`, `1635`, `1710` | |
| `test-veri.json` | `test-veri.json.yedek-20261127-1534` (Görev 1 öncesi) | "Veri Çek" kendi yedeklerini `test-veri.yedek-<ms>.json` olarak alır. |

Ekler 2026-11-27 tarihli, `yedek-20261127-HHMM` biçiminde. Geri dönmek için sunucuyu durdur, yedeği asıl adın üzerine kopyala, `index.html` `?v=` değerini artır.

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
