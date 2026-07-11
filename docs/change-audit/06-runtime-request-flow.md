# Change Audit - Runtime Request Flow

Bu dokuman, gercek bir HTTP istegi geldikten sonra sistemin hangi katmanlardan gectigini ve yeni degisikliklerin runtime davranisa nasil yansidigini sequence mantigiyla anlatir.

## Ortak request omurgasi

Yeni eklenen tum endpoint'lerde ortak omurga ayni:

1. HTTP request gelir
2. `RequestIdMiddleware` request id uretir ve `RequestContextService` icine koyar
3. `RequestMetaMiddleware` route/method/ip/user-agent metadata'sini context'e yazar
4. `HttpLoggingMiddleware` request baslangic/bitis loglarini ureter
5. Gerekli endpoint'lerde `JwtAuthGuard` bearer token'i cozer
6. Gerekli endpoint'lerde `TenantContextGuard` `companyId`'yi token veya `x-company-id` header'indan cozer
7. Gerekli endpoint'lerde `PermissionsGuard` role permission kontrolu yapar
8. `ValidationPipe` DTO'yu validate eder
9. Controller ilgili service methodunu cagirir
10. Service business logic + Prisma cagrilarini calistirir
11. Gerekirse audit/event/communication yan etkileri calisir
12. `ResponseTransformInterceptor` response'u sarar
13. Hata varsa `AllExceptionsFilter` standardize eder

## Senaryo 1 - Register -> Create Company

### 1A. `POST /auth/register`

1. Request `AuthController.register` metoduna gelir.
2. Bu endpoint'te auth guard yoktur; onboarding oncesi kullanilir.
3. `RegisterDto` validate edilir:
   - `firstName`
   - `lastName`
   - `email`
   - `password`
4. `AuthService.register` calisir.
5. Service email'i normalize eder.
6. `prisma.user.findUnique({ where: { email } })` ile cakisma kontrolu yapar.
7. `assertStrongPassword` ile parola kurali kontrol edilir.
8. `bcrypt.hash` ile parola hash'lenir.
9. `prisma.user.create` ile user olusturulur.
10. `signAccessToken(user.id, null)` ile company'siz JWT uretilir.
11. Response doner:
   - `accessToken`
   - `user`
   - `company: null`
   - onboarding flag'leri

### Hata durumlari

- email varsa `ConflictException`
- sifre zayifsa `BadRequestException`

### Authorization etkisi

- Bu endpoint public
- Ama donen token company icermedigi icin tenant guard isteyen route'larda tek basina yeterli degil

### 1B. `POST /onboarding/company`

1. Register sonrasi client bu endpoint'i cagirir.
2. `JwtAuthGuard` token'i cozer.
3. `CurrentUser` decorator user id'yi alir.
4. `CreateCompanyDto` validate edilir.
5. `OnboardingService.createCompany` calisir.
6. User bulunur ve aktif membership sayisi cekilir.
7. Kullanici zaten bir workspace'e bagliysa `ConflictException` atilir.
8. `slugify` ve `createUniqueSlug` ile benzersiz slug uretilir.
9. Transaction baslar:
   - `Company` create
   - `UserCompany` owner membership create
   - `User.activeCompanyId` update
   - `RbacProvisioningService.provisionCompanyDefaults` ile permission + role bootstrap
10. Transaction sonrasi `AuthService.switchCompany` cagrilir.
11. Yeni company id'li access token uretilir.
12. Response doner:
   - yeni `accessToken`
   - `company`
   - `defaultRoles`

## Senaryo 2 - Team Setup ile toplu kullanici yaratma

Endpoint: `POST /onboarding/team-setup`

1. Request `JwtAuthGuard`, `TenantContextGuard`, `PermissionsGuard` zincirinden gecer.
2. `Permissions('user:create')` oldugu icin permission guard user'in role permission'larini DB'den toplar.
3. `TeamSetupDto` icindeki nested user listesi validate edilir.
4. `OnboardingService.teamSetup` calisir.
5. Service:
   - request context'ten `companyId` alir
   - ayni payload icindeki duplicate email'leri yakalar
   - role id'lerini toplu olarak DB'den dogrular
6. Her satir icin `createTeamUser` cagrilir.
7. Her satirda transaction acilir:
   - user varsa bulunur, yoksa create edilir
   - `UserCompany` create edilir
   - `UserRole` createMany ile role baglari yazilir
8. Sonuc iki liste halinde toplanir:
   - `created`
   - `failed`
9. Response `summary + created + failed` seklinde doner.

### DB etkisi

- `User`
- `UserCompany`
- `UserRole`

### Hata durumlari

- payload icinde duplicate email
- role secimlerinden biri gecersiz
- kullanici zaten workspace uyesi
- zayif temp password

### Onemli yan etki

- temp password response'a geri doner

## Senaryo 3 - People create -> note/tag baglama

Endpoint: `POST /people`

1. Request auth + tenant + permission guard'lardan gecer.
2. `CreatePersonDto` validate edilir.
3. `PeopleController.create` -> `PeopleService.create`.
4. Service:
   - `companyId` ve `userId` context'ten alir
   - owner id verildiyse ayni company membership'ini dogrular
   - tag id'leri varsa `Tag` count ile gecerliligini kontrol eder
   - `buildFullName` ile `Customer.name` üretir
5. Transaction baslar:
   - `Customer` create edilir (`type = person`, `status = active`)
   - tag secimleri varsa `CustomerTag.createMany`
   - `initialNote` varsa `Note.create`
6. Son olarak olusan kisi tekrar include'larla okunur:
   - owner
   - tags
   - contacts
7. `serializePerson` ile response sekillenir.

### DB etkisi

- `Customer`
- `CustomerTag`
- `Note`

### Authorization etkisi

- `customer:create`

### Yan etkiler

- Bu akis `AuditLog` yazmiyor
- Bu akis `CustomersService.create`'den farkli olarak workflow event publish etmiyor

Bu ayrim gelecekte davranis farki yaratabilecegi icin dikkat edilmesi gereken bir noktadir.

## Senaryo 4 - Deal stage degisimi -> workflow -> communication record

Endpoint: `PATCH /deals/:id/stage`

1. Request auth + tenant + permission guard'lardan gecer.
2. `UpdateDealStageDto` validate edilir.
3. `DealsService.updateStage` calisir.
4. Service mevcut deal'i company scope icinde bulur.
5. Stage ayniysa mevcut kayit geri doner.
6. Stage degistiysa:
   - `Deal` update edilir
   - `EventBus.publish(WorkflowEventKey.deal_stage_changed, payload)` cagrilir
   - `AuditService.log('deal:stage_update', ...)` cagrilir
7. `WorkflowEngineService` daha once `onModuleInit` ile bu event'e subscribe oldugu icin event'i yakalar.
8. Engine ilgili company + eventKey + enabled rule'lari DB'den ceker.
9. Her rule icin:
   - `ConditionEvaluatorService.matches` ile sartlar degerlendirilir
   - uygun rule icin `WorkflowRun.create`
   - `executeAction` cagrilir
10. Action `sendMessage` ise:
    - alici `resolveTo` ile customer email/phone veya raw string olarak cozulur
    - `MessageService.sendManual` cagrilir
11. `MessageService.sendManual`:
    - `CommunicationRecord`'u once `queued` olarak create eder
    - provider'a gonderim yapar
    - basarida `sent`, hatada `failed` update eder
    - kayda `triggerSource = workflow`, `workflowRuleId`, `workflowRunId` yazar
12. Workflow engine:
    - basarida `WorkflowRun.result` ve `status = success`
    - hatada `status = failed`, `errorMessage`
13. HTTP response deal update sonucu olarak doner; workflow tarafindaki yazimlar yan etki seklinde tamamlanmis olur.

### DB etkisi

- `Deal`
- `AuditLog`
- `WorkflowRun`
- `CommunicationRecord`
- `WorkflowRule.runCount`, `WorkflowRule.lastRunAt`

### Hata davranisi

- Workflow aksiyonu hata verirse ilgili `WorkflowRun` failed olur
- Mevcut implementasyonda hata tekrar firlatildigi icin ayni event icindeki sonraki rule'lar calismayabilir

## Senaryo 5 - Scheduled campaign launch

Burada tetikleyici HTTP request degil, cron'dur.

1. Uygulama acilisinda `CampaignSchedulerService.onModuleInit` calisir.
2. Test ortami degilse her dakika cron schedule edilir.
3. Cron, `CampaignsService.launchDueScheduledCampaigns` cagirir.
4. Service su campaign'leri bulur:
   - `status = scheduled`
   - `scheduledAt <= now`
   - `deletedAt = null`
5. Her due campaign icin `launchInternal` cagrilir.
6. `launchInternal`:
   - campaign'i company scope ile bulur
   - audience'i cozer:
     - manual ise `manualAudience.customerIds`
     - segment ise segment rules -> customer where
   - content'i cozer:
     - raw subject/body
     - veya template fallback
7. Campaign `sending` durumuna alinir.
8. Her recipient icin `MessageService.sendManual` cagrilir.
9. Her gonderimde communication record:
   - `triggerSource = campaign`
   - `campaignId`
   - `templateId`
   ile kaydedilir.
10. Dongu sonunda campaign update edilir:
    - `done` veya `failed`
    - `sentCount`
    - `failedCount`
    - `lastError`
    - `completedAt`

### DB etkisi

- `Campaign`
- `CommunicationRecord`

### Hata durumlari

- segment/template/customer secimi gecersiz
- recipient'ta email/phone yok
- provider send error

### Mimari not

- Bu akis queue kullanmiyor
- Her sey process ici ve seri sekilde calisiyor
- Yuksek hacimde timeout/throughput riski yaratir

## Senaryo 6 - Forgot password

Endpoint: `POST /auth/forgot-password`

1. Public endpoint'tir.
2. `ForgotPasswordDto` validate edilir.
3. `AuthService.forgotPassword` email'i normalize eder.
4. User bulunmazsa yine basarili gibi gorunen generic response doner.
5. User bulunursa:
   - random token uretilir
   - hash'lenir
   - mevcut kullanilmamis reset token'lar `usedAt` ile kapatilir
   - yeni `PasswordResetToken` create edilir
6. Kullaniciya aktif company baglaminda `MessageService.sendManual` ile email gonderilmeye calisilir.
7. Non-production ortamda response'a `debugResetToken` eklenir.

### DB etkisi

- `PasswordResetToken`
- opsiyonel `CommunicationRecord`

### Hata davranisi

- user yoksa 404 verilmez; enumeration engellemek icin generic success response doner

## Runtime akisi icin en kritik gozlem

Bu degisikliklerden sonra sistemde iki farkli calisma modu var:

1. klasik request-response akislar
2. process ici event + cron akislar

Elle gelistirme yaparken bir degisiklik yalnizca controller veya service'i degil; ayni anda:

- request context'i
- permission guard'i
- schema relation'larini
- audit'i
- workflow/campaign yan etkilerini

etkileyebilir. Yeni kodun anlasilmasi icin sequence mantigi bu yuzden kritik.
