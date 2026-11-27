# Son adım: Projenin güncel halini anlatan CLAUDE.md yaz

> Bu promptu, VSCODE-PROMPT.md'deki görevler bittikten SONRA ver.

Bu projede şu ana kadar yapılan tüm işleri bitirdik. Ben bu projeyi iki farklı bilgisayarda geliştiriyorum (iş ve ev). Öbür bilgisayarda Claude'u açtığımda, projenin **en son halini** tek okumada anlayıp kaldığımız yerden devam edebilmesi için proje köküne (`PlanFlow-Test/CLAUDE.md`) bir `CLAUDE.md` dosyası yaz.

Önce gerçek duruma bak: dosyaları, yedekleri, `test-sunucu.js`'teki eklemeleri ve paketteki değişiklikleri oku. Tahmin yazma; doğrulayamadığın bir şeyi "doğrulanmadı" diye işaretle.

## CLAUDE.md'de olması gerekenler

1. **Proje nedir:** PlanFlow ERP'nin yerel test kopyası. Gerçek sistemi bozmamak için değişiklikler önce burada deneniyor.
2. **KESİN KURALLAR** (en üstte, kısa ve net):
   - Gerçek sunucuya (64.226.85.170) asla istek gönderilmez.
   - `VERI-AKTAR` ancak ben açıkça istersem çalıştırılır.
   - Her değişiklikten önce yedek alınır.
   - `test-veri.json` içindeki iş emri adımları değiştirilmez.
3. **Klasör yapısı:** Her önemli dosya ve klasör ne işe yarıyor.
   - `planflow-web/`: derlenmiş Expo paketi; kaynak kod ve source map yok.
   - `test-sunucu/`: sahte arka uç.
   - `cevap-alanlari.json`, `test-veri.json`
   - `tasarim-ornekleri/`, yedek dosyaları.
4. **Yeni bilgisayarda kurulum, adım adım:**
   - Node.js LTS kurulumu
   - `test-sunucu` içinde `npm install`
   - Başlatma: `BASLAT.bat` ya da `node test-sunucu.js`
   - Portlar: 8080 ve 5000
   - Giriş: `admin@test.local` / `1234`
   - Akış Tahtasını açmak için örnek bir iş emri adresi
   - Klasörü bilgisayardan bilgisayara taşırken nelerin kopyalanması gerektiği: `node_modules` gerekmez, `npm install` ile gelir.
   - **Uyarı:** `test-veri.json` gerçek şirket verisi içeriyor; taşırken dikkat edilmeli.
5. **Derlenmiş pakette nasıl çalışılır:**
   - Modüller nasıl bulunur. Önemli modüllerin arama anahtarları:
     - `AkisTahtasiScreen`
     - kart penceresi
     - `SOCKET_EVENTS`
     - `board:*` olayları
   - Türkçe metinlerin `\u0131`, `\xfc` biçiminde aranması gerektiği.
   - Tarayıcı önbelleğini aşma yöntemi.
   - Düzenleme sonrası kontrol adımları.
6. **Yapılan değişiklikler** (en önemli bölüm). Her biri için ne değişti, hangi dosyada, neredeki kod (aranacak metin ya da fonksiyon adı) ve hangi yedekten geri dönülür:
   - Akış Tahtasının açılması: test sunucusuna eklenen `board:*` işleyicileri, `state`'in nasıl üretildiği, kartların nerede saklandığı.
   - Tesviye'den önce Ara Kalite sütunlarının gizlenmesi: kural ve kodun yeri.
   - Kart penceresinin yeni tasarımı.
   - "Kaliteye gönder" butonu: 1 adet ayırma, aynı sütunun KALİTE bölümü, renkler (sarı: bekliyor, mavi: inceleniyor, yeşil: onaylandı, kırmızı: reddedildi), kalite ekranıyla bağlantı.
7. **Test edilenler ve sonuçları:** Neyin çalıştığı doğrulandı, neyin doğrulanmadığı ya da yarım kaldığı açıkça yazılsın.
8. **Bilinen sorunlar, varsayımlar ve sıradaki işler:** Kalan eksikler, emin olunmayan noktalar, benim karar vermem gereken konular.
9. **Benimle çalışma notları:** Türkçe yazarım, sade dil tercih ederim, istediğimi genelde örnek fotoğraflarla gösteririm. Önemli kararlarda önce bana sor.

## Kurallar

- Dosya Türkçe olsun, başlıklar ve maddelerle düzenli yazılsın, gereksiz uzatılmasın.
- Bilgisayara özel yolları (ör. `C:\Users\...`) mutlak yazma; proje köküne göre göreli yol kullan.
- Şifre, token veya gerçek kişilerin bilgilerini yazma.
- Bitince dosyanın yolunu ve kısa bir özetini bana söyle.
