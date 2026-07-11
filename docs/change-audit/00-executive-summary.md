# Change Audit - Executive Summary

## Analiz metodolojisi

- Bu repository'de `git log` sonucuna gore yalnizca tek bir commit var: `77aa6e1 Initial commit`.
- Bu nedenle "workflow dosyasinin eklendigi commit" ile birebir karsilastirma yapilamadi.
- Kullanilan baz: `HEAD (Initial commit)` ile mevcut working tree arasindaki fark.
- `git diff` yalnizca tracked dosyalari gosterdigi icin, untracked dosyalar ayrica tek tek inventory'e eklendi.
- Is akisi anlami icin harici kaynak olarak `c:\Users\berka\OneDrive\Masaüstü\OmniChannel Kapsamlı başlangıç (1).docx` icerigi kullanildi.
- Harici dokuman daha cok ekran/urun akisi anlattigi icin, backend yansitmasinin bir kismi koddaki uygulamadan ve isimlendirmelerden cikarim yapilarak yorumlandi. Emin olmadigim noktalari ilgili dokumanlarda belirttim.

## Projede genel olarak ne amacla degisiklik yapilmis?

Bu degisiklik paketi MVP seviyesindeki mevcut NestJS CRM backend'ini, dokumanda anlatilan "gercek kullanim" akislarina yaklastirmak icin yapilmis. Ana hedef artik sadece temel CRUD degil; kullanici yasam dongusu, tenant/workspace kurulumu, roller ve yetkiler, kisi yonetimi, segmentleme, kampanya yonetimi, workflow otomasyonu ve bu akislari veri modeli seviyesinde izleyebilmek.

Kodun genel yonu su:

- `register` artik kullanici hesabini olusturuyor, company/workspace kurulumu ayri onboarding adimina ayriliyor.
- Workspace icinde rol ve permission katalogu bootstrap ediliyor.
- "People" icin customer tabani yeniden yorumlanarak, kisi, owner, tag, activity, timeline ve overview katmani ekleniyor.
- Segment ve campaign katmani ile CRM verisi uzerinden hedef kitle secimi ve iletisim akisi kuruluyor.
- Workflow katmani artik yalnizca kural tanimlamiyor; run kaydi ve communication baglantisi da uretiyor.
- Dashboard katmani rol bazli ozet veri donmeye basliyor.

## Bu degisiklikler CRM'in hangi is akislarini destekliyor?

Desteklenen ana akislar:

- Kullanici kaydi
- Login
- Forgot password / reset password
- First login sonrasinda parola degistirme
- Profil tamamlama
- Workspace/company olusturma
- Team setup ile toplu kullanici yaratma
- System administration altinda user CRUD, role CRUD ve audit log listeleme
- People listeleme, olusturma, detay, timeline ve activity ekleme
- Tag ve note yonetimi
- Segment olusturma, preview ve member listeleme
- Campaign olusturma, taslak tutma, zamanlama, launch, cancel ve duplicate
- Workflow rule olusturma, duplicate, run listesi ve run detayi
- Deal stage degisimi veya task overdue gibi domain event'lerden otomatik communication tetikleme
- Rol bazli dashboard ozetleri

## En kritik mimari degisiklikler neler?

### 1. Auth ile workspace kurulumu ayrildi

Ilk versiyonda `register` ayni anda company + owner user olusturuyordu. Yeni yapida:

- `POST /auth/register` sadece kullanici hesabi olusturuyor
- `POST /onboarding/company` ile workspace olusturuluyor
- sonrasinda `POST /onboarding/team-setup` ile ekip kuruluyor

Bu ayrim onboarding akisini dokumandaki UI akisina daha uygun hale getiriyor.

### 2. RBAC veri modeli ve bootstrap katmani genisledi

Sadece basic permission tablosu olmaktan cikmis:

- permission katalogu merkezi dosyaya tasinmis
- default role preset'leri eklenmis
- company olusurken varsayilan roller ve permission baglantilari otomatik kuruluyor
- role'lere `scopePolicy` gibi ileriye donuk veri alanlari eklenmis

### 3. CRM domain modeli buyudu

Prisma schema artik sadece `Company`, `User`, `Customer`, `Deal`, `Task`, `CommunicationRecord`, `WorkflowRule` seviyesinde degil. Ek olarak:

- `WorkflowRun`
- `Segment`
- `Campaign`
- `PasswordResetToken`
- yeni enum'lar ve iliski alanlari

eklenmis. Bu, uygulamayi CRUD'dan operasyonel CRM'e dogru tasiyor.

### 4. Iletisim kayitlari artik kaynak baglamini tutuyor

`CommunicationRecord` artik sadece "mesaj gonderildi mi" tablosu degil. Yeni alanlarla:

- manuel gonderim mi
- workflow tetikledi mi
- campaign tetikledi mi
- hangi template kullanildi
- hangi workflow run veya campaign ile iliskili

bilgileri tutuluyor. Bu degisiklik timeline, log ve audit benzeri ekranlar icin kritik.

### 5. Event ve cron tabanli otomasyon gercekten kullaniliyor

Projede zaten event/cron altyapisi vardi; bu degisikliklerle daha anlamli hale gelmis:

- customer create -> workflow event
- deal stage update -> workflow event
- task overdue cron -> workflow event
- scheduled campaign cron -> campaign launch

Bu nedenle runtime akis artik sadece request-response degil; process icinde calisan event ve zamanlayici davranislari da var.

## Hangi alanlar en cok etkilenmis?

En cok etkilenen alanlar:

1. `prisma/schema.prisma`
2. `src/modules/auth/*`
3. `src/common/rbac/*`
4. `src/workflows/*`
5. `src/communications/message.service.ts`
6. `src/templates/*`
7. yeni eklenen moduller:
   - `onboarding`
   - `system-admin`
   - `people`
   - `notes`
   - `tags`
   - `segments`
   - `campaigns`
   - `dashboard`

## Bu projede bundan sonra kod yazacak biri once nereleri anlamali?

Oncelik sirasi su olmali:

1. `src/main.ts`, global `ValidationPipe`, `AllExceptionsFilter`, `ResponseTransformInterceptor`
2. `RequestContextService`, `JwtAuthGuard`, `TenantContextGuard`, `PermissionsGuard`
3. `prisma/schema.prisma`
4. `src/modules/auth/auth.service.ts` ve `src/modules/auth/jwt.strategy.ts`
5. `src/modules/onboarding/onboarding.service.ts`
6. `src/common/rbac/permission-catalog.ts`, `default-role-presets.ts`, `rbac-provisioning.service.ts`
7. `src/modules/system-admin/system-admin.service.ts`
8. `src/modules/people/people.service.ts`
9. `src/modules/segments/segments.service.ts` ve `src/modules/campaigns/campaigns.service.ts`
10. `src/workflows/workflow-engine.service.ts`, `workflow-rules.service.ts`, `src/communications/message.service.ts`

## Ust seviye sonuc

Bu degisiklik paketi mimariyi bozan bir "tek dosyada buyuk patch" degil; mevcut NestJS moduler yapinin uzerine yeni bounded context'ler ekliyor. Ancak iki kritik not var:

- veri modeli ciddi sekilde genislemis olmasina ragmen buna uygun yeni Prisma migration dosyasi repository'de yok
- `scopePolicy` gibi ileri seviye RBAC verisi schema'ya eklenmis olsa da runtime enforcement henuz tamamlanmamis

Yani kod tabani ciddi sekilde buyumus, fakat bazi production-hardening basliklari hala acik.
