# Change Audit - Diff Teaching Notes

Bu dokuman, yapilan degisiklikleri "neden boyle yapildi, alternatif ne olabilirdi, neden bu katmanda cozuldu?" mantigiyla ogretici sekilde anlatir.

## 1. Neden register akisi company create'den ayrildi?

### Neden yapildi?

Dokumandaki UI akisi:

- account create
- sonra company/workspace create
- sonra team setup

Ilk kodda ise register ayni anda company ve owner user olusturuyordu. Bu hem dokumana uymuyordu hem de onboarding adimlarini siskinlestiriyordu.

### Alternatif ne olabilirdi?

- register yine company olusturabilir, onboarding step'leri sadece ek metadata toplayabilirdi

### Neden simdiki cozum daha mantikli?

- auth ile tenant bootstrap ayrildi
- kullanici account lifecycle ile workspace lifecycle farkli kavramlar oldu
- ileride "davetle katilan user" veya "birden fazla workspace'e uye user" gibi senaryolar daha kolay desteklenir

### Neden service katmaninda cozulmus?

Cunku bu yalnizca endpoint shape degisikligi degil; DB write sirasi, JWT payload'i ve onboarding state'i de degisiyor.

## 2. Neden permission katalogu ve role preset'leri dosyalara tasindi?

### Neden yapildi?

Eski seed dosyasi icinde hard-coded permission listesi vardi. Bu buyudukce surdurulemez hale gelir.

### Alternatif ne olabilirdi?

- permission'lari DB migration ile seedlemek
- config JSON/YAML dosyasinda tutmak

### Neden simdiki cozum makul?

- TypeScript icinde typed kalsin
- hem seed hem onboarding hem admin katmani ayni kaynagi kullansin
- compile-time referans ve refactor kolay olsun

### Dikkat edilmesi gereken sey

Katalog tek kaynak olunca guzel; ama runtime query scope'u burada tanimlanip enforcement edilmedigi surece yalnizca metadata olarak kalir.

## 3. Neden `scopePolicy` schema'ya eklendi?

### Neden yapildi?

Dokumanda role matrix ve own/team/all scope mantigi var. Bunu UI veya admin paneli ileride okuyabilsin diye role seviyesinde saklama yapilmis.

### Alternatif ne olabilirdi?

- hic saklamayip sadece permission key'lerle gitmek
- ayrik `RoleScope` tablosu acmak

### Neden bu katmanda cozulmus?

Scope kalici bir role ozelligi oldugu icin DB'de saklanmasi dogru. Ama runtime enforcement henuz yok. Yani bu degisiklik "altyapiyi hazirlama" adimi.

## 4. Neden People icin yeni tablo yerine mevcut Customer genisletildi?

### Neden yapildi?

MVP'de zaten `Customer` tablosu vardi. Sifirdan `Person` tablosu acmak:

- migration maliyetini artirirdi
- mevcut relation'lari ikiye bolerdi

### Alternatif ne olabilirdi?

- ayrik `Person` tablosu
- `Customer` ile `Lead` gibi iki farkli tablo

### Neden simdiki cozum pragmatik?

- mevcut data model tekrar kullaniliyor
- deals/tasks/communications relation'lari bozulmuyor
- `type = person` ile ayrim yapilabiliyor

### Bedeli ne?

- `CustomersService` ve `PeopleService` kavramsal olarak ust uste biniyor
- bu da ileride refactor gerektirebilir

## 5. Neden WorkflowRun modeli eklendi?

### Neden yapildi?

Eski workflow yapisi "kural var ve aksiyon calisiyor" seviyesindeydi. Production'da su sorular gelir:

- hangi rule ne zaman calisti?
- basarili mi, failed mi?
- hangi communication kaydini uretti?

`WorkflowRun` bu sorularin cevabi.

### Alternatif ne olabilirdi?

- sadece log satiri yazmak
- audit log'u workflow icin yeniden kullanmak

### Neden ayri tablo daha dogru?

Cunku workflow execution kendi basina bir domain olayi. Result, error ve record relation'i tutuyor.

## 6. Neden Campaign modeli communication record'lara baglandi?

### Neden yapildi?

Campaign ekraninda sadece "campaign create edildi" yetmez. Su lazim:

- kac kisiye gitti
- hangileri fail oldu
- ilgili communication record'lar neler

### Alternatif ne olabilirdi?

- campaign bazli aggregate sayi tutup tek tek record baglamamak

### Neden simdiki cozum daha iyi?

Detay ekraninda drill-down yapilabilir. Ayrica timeline ve communication log ekranlari daha tutarli olur.

## 7. Neden MessageService'e `triggerSource` ve relation meta'si eklendi?

### Neden yapildi?

Manuel, workflow ve campaign kaynakli gonderimler artik ayni altyapiyi kullaniyor. Kaynagi record ustunde saklamadan bu akislari ayirt etmek zor.

### Alternatif ne olabilirdi?

- uc farkli message create methodu yazmak
- baska tabloda event mapping tutmak

### Neden bu katmanda cozulmus?

Iletisim kaydi olusurken kaynagi en iyi bilen yer `MessageService.sendManual` cagrisini yapan katman. Bu nedenle meta parametresi dogru abstraction.

## 8. Neden auth servisi bu kadar buyudu?

### Neden yapildi?

Yeni is akislarinin cogu dogrudan auth lifecycle ile ilgili:

- register
- login
- forgot/reset
- me
- update profile
- change password
- switch company

### Alternatif ne olabilirdi?

- auth'i `identity`, `password`, `profile`, `session` gibi alt service'lere bolmek

### Neden simdilik tek service'te tutulmus?

Pragmatik olarak hizli. Kod hacmi artsa da tum user lifecycle tek yerde gorulebiliyor.

### Ne zaman bolmek gerekir?

- test sayisi artinca
- domain daha da buyuyunce
- invite/verify MFA/session revocation gibi yeni akislar gelince

## 9. Neden queue yerine cron + in-memory event bus kullanilmis?

### Neden yapildi?

Bu yaklasim:

- kurulum kolay
- ekstra altyapi gerektirmez
- MVP'den bir ust seviyeye hizli gecis saglar

### Alternatif ne olabilirdi?

- BullMQ / Redis queue
- outbox + worker
- Kafka / RabbitMQ event broker

### Neden production icin sinirli?

Cunku:

- duplicate execution riski var
- idempotency yok
- retry kontrolu sinirli
- multi-instance ortam zor

Yani bu secim gelistirme hizi icin mantikli, ama hacim artarsa tasinmasi gerekir.

## 10. Neden DTO validation ile service validation ayrilmis?

### Neden yapildi?

Bu NestJS projelerinde dogru ayrimdir:

- DTO: veri formati
- service: is kurali

### Ornek

- `email` formatini DTO kontrol eder
- "bu role ayni company'de mi" sorusunu service kontrol eder

### Alternatif ne olabilirdi?

- tum validation'lari custom validator'lara dagitmak

### Neden mevcut cozum daha okunabilir?

Service'i okuyan kisi, business rule'u tek yerde gorur. DTO ise request kontratini netlestirir.

## 11. Neden role permission senkronizasyonu ayri service'e alindi?

### Neden yapildi?

Ayri ayri:

- seed
- onboarding
- system-admin

icinde role/permission yazmak tekrarli olurdu.

### Alternatif ne olabilirdi?

- static SQL seed
- her serviste kopya mantik

### Neden bu katmanda?

`RbacProvisioningService`, transaction client ile de calisabildigi icin dogru reusable abstraction.

## 12. Bu projede neden repository katmani yok?

### Muhtemel sebep

Kod tabani MVP kokenli. NestJS + Prisma ikilisinde bircok ekip ilk asamada repository acmadan ilerler.

### Avantaji

- hizli gelisim
- daha az soyutlama
- Prisma'nin gucunu dogrudan kullanma

### Dezavantaji

- ayni query mantigi tekrar edebilir
- service siniflari kalinlasir
- test ve refactor zorlasir

### Buradaki dogru yorum

Bu "yanlis" degil; ama bu degisiklik setinden sonra repository veya en azindan query helper ihtiyaci daha gorunur hale gelmis.

## 13. Neden global response ve global exception standardi onemli?

### Neden yapildi?

Endpoint sayisi buyudukce istemci suyu ister:

- tum basarili response'lar ayni kalipta gelsin
- tum hatalar ayni kalipta gelsin

### Neden Nest seviyesinde cozulmus?

Controller icinde tek tek response sekillendirmek yerine:

- interceptor
- filter

ile merkezi cozum daha dogru.

Bu yeni moduller eklenirken ekstra is yukunu da azaltmis.

## 14. Elle geliştirirken hangi zihniyetle bakilmali?

Bu kod tabanini okurken su mental modeli kullan:

- bir request sadece controller -> service degildir
- request context, tenant, permission, audit, event, communication ve schema birlikte calisir

Yani "tek endpoint degisikligi" diye baslayan is, aslinda 6-7 katmani etkileyebilir.

Bu proje icin junior-mid seviye backend gelistiricinin almasi gereken ana ders budur.
