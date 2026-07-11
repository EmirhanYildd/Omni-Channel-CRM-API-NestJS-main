# Change Audit - Architecture Impact

## Mevcut mimariyi nasil degistirdi?

Mimari tamamen degismemis; hala klasik NestJS moduler yapi kullaniliyor:

- `module`
- `controller`
- `service`
- Prisma ile dogrudan data access

Ama bu degisiklikler uygulamayi yatay olarak buyutmus:

- auth lifecycle buyumus
- tenant onboarding ayri bounded context olmus
- admin/RBAC katmani guclenmis
- CRM ana domaini `people/segments/campaigns/dashboard` ile genislemis
- workflow ve communication katmanlari birbirine daha siki baglanmis

Yani ana pattern korunmus, fakat sistem artik daha fazla bounded context ve daha fazla cross-cutting concern tasiyor.

## Moduler yapi degisti mi?

Evet. `AppModule` icine yeni module import'lari eklenmis:

- `OnboardingModule`
- `SystemAdminModule`
- `TagsModule`
- `NotesModule`
- `PeopleModule`
- `SegmentsModule`
- `CampaignsModule`
- `DashboardModule`

Bu moduller yeni route yuzeyi olusturuyor ama mevcut module yapisini kirmiyor.

## Yeni module/provider bagimliliklari

### Yeni bagimlilik desenleri

- `OnboardingModule` -> `RbacModule`, `AuthModule`
- `SystemAdminModule` -> `RbacModule`
- `CampaignsModule` -> `CommunicationsModule`
- `AuthModule` -> `CommunicationsModule`
- `WorkflowsModule` -> `CommunicationsModule`, `EventsModule`

### Yeni provider'lar

- `RbacProvisioningService`
- `CampaignSchedulerService`
- `DashboardService`
- `PeopleService`
- `SegmentsService`
- `SystemAdminService`
- `OnboardingService`
- `NotesService`
- `TagsService`

## Circular dependency riski var mi?

Acik bir NestJS circular dependency tespit edilmedi. Ancak dikkat edilmesi gereken hatlar var:

- `OnboardingService` -> `AuthService`
- `AuthModule` -> `CommunicationsModule`
- `CampaignsService` -> `MessageService`
- `WorkflowEngineService` -> `MessageService`

Bugun icin bunlar dogrudan dongu olusturmuyor. Ama ileride `AuthService`'in onboarding veya campaigns'e bakmaya baslamasi gibi degisiklikler kolayca circular dependency dogurabilir.

## Yeni abstraction'lar eklendi mi?

Evet, ama repository abstraction degil.

Eklenen soyutlamalar:

- permission katalogu
- role preset katalogu
- RBAC provisioning servisi
- password policy yardimcilari
- token hashing/uretim yardimcilari
- slug util

Eklenmeyen ama ihtiyac olabilecek abstraction:

- ayrik repository katmani
- transaction orchestration helper
- background job dispatcher
- role scope enforcement helper

## Controller -> service -> data access akisinda ne degisti?

Eski pattern korunuyor: controller sadece service cagiriyor, business logic service'te, Prisma cagrilari da service'te.

Yeni farklar:

- service'ler artik daha fazla transaction kullaniyor
- service'ler `RequestContextService` uzerinden `userId`, `companyId`, `requestId` cekiyor
- service'ler event bus publish ediyor
- service'ler audit yaziyor
- service'ler communication record olusturabiliyor

Bu da service katmanini hem business logic hem orchestration merkezi haline getiriyor.

## Event-driven / queue / cron / outbox / transaction / domain event durumu

### Event-driven

Var, ama in-memory seviyede:

- `EventBus` process ici subscriber listesiyle calisiyor
- `CustomersService` customer create sonrasi event publish ediyor
- `DealsService` stage degisince event publish ediyor
- `WorkflowEngineService` bu event'leri dinleyip rule calistiriyor

Bu yapinin arti:

- basit
- external broker gerektirmiyor
- gelistirme hizli

Eksisi:

- process restart'ta event dayaniksiz
- multi-instance ortamda dagitik event garantisi yok

### Cron / scheduler

Var:

- task overdue cron
- scheduled campaign cron
- communications retry/delivery sim job'lari zaten mevcut

Bu cron'lar da process ici.

### Queue

Yok.

Campaign launch ve workflow message send islemleri queue yerine sync/service icinde donuyor.

### Outbox

Yok.

DB write + event publish veya DB write + external provider cagrisi atomik garanti altinda degil.

### Transaction

Var ama secici kullaniliyor:

- onboarding create company
- password reset token rotation
- people create
- system admin user create/update

Ancak campaign send veya workflow action dis dunyaya cikan islemlerde distributed transaction yok.

## Middleware, guard, pipe, interceptor, filter degisiklikleri

### Middleware

Bu degisiklik paketinde middleware dosyasi degismedi. Ama yeni modullerin hepsi mevcut chain'den geciyor:

- `RequestIdMiddleware`
- `RequestMetaMiddleware`
- `HttpLoggingMiddleware`

Yani yeni endpoint'ler otomatik olarak request-id, route, method, ip ve user-agent bilgisi tasiyor.

### Guards

Guard dosyalari bu paketle dogrudan guncellenmedi; ama yeni modullerin tamaminda aktif kullaniliyor:

- `JwtAuthGuard`
- `TenantContextGuard`
- `PermissionsGuard`

Ek olarak `JwtStrategy` degistigi icin auth guard davranisi dolayli olarak degisti:

- disabled user bloke ediliyor
- membership kontrolu yapiliyor
- company id token'da opsiyonel olabiliyor

### Pipes

Yeni custom pipe eklenmedi.

Global `ValidationPipe` hala tek dogrulama mekanizmasi:

- `whitelist: true`
- `transform: true`
- `forbidNonWhitelisted: true`

Yeni DTO'lar bu pipe sayesinde otomatik calisiyor.

### Interceptor

Yeni interceptor eklenmedi.

Ama `ResponseTransformInterceptor` tum yeni endpoint response'larini da su forma sariyor:

```json
{
  "success": true,
  "data": {},
  "meta": {
    "timestamp": "...",
    "path": "/..."
  }
}
```

### Filter

Yeni filter yok.

Ama yeni service'ler daha fazla `BadRequestException`, `ConflictException`, `NotFoundException`, `UnauthorizedException` throw ettigi icin `AllExceptionsFilter` artik daha genis bir API yuzeyinde calisiyor.

## Config / env bagimliliklari

Bu degisikliklerin direkt veya dolayli kullandigi env/config alanlari:

- `DATABASE_URL`
- `JWT_SECRET`
- `NODE_ENV`
- `COMMUNICATIONS_MODE`
- `COMMUNICATIONS_ALLOW_FAKE_FALLBACK`
- provider bazli email/SMS/push credential'lari

Onemli davranis farklari:

- non-production ortamda forgot-password response'u `debugResetToken` donebiliyor
- test ortaminda cron/scheduler'larin bir kismi durduruluyor
- communication provider secimi `demo` veya real/fallback moduna gore degisiyor

## Guvenlik etkileri

### Auth

Guclenen yonler:

- disabled user bloke ediliyor
- password strength kontrolu var
- password reset token hashlenerek saklaniyor
- active company membership dogrulaniyor

Riskli yonler:

- non-production'da reset token response'a donuyor
- temp password'ler API response'unda donuyor

### Role / permission

Guclenen yonler:

- permission katalogu merkezilesti
- default role bootstrap var
- role CRUD eklendi

Eksik yon:

- `scopePolicy` DB'de var ama query enforcement yok

### Input validation

DTO coverage arti ama tum alanlarda esit derinlikte degil:

- email/uuid/enum alanlarinda iyi
- phone, text length, subject/body size gibi alanlarda kismen
- nested segment/workflow rule semantigi zayif

### Rate limit

Rate limit ozellikle auth tarafinda uygulanmis:

- login
- forgot-password

Genel API icin `ThrottlerGuard` zaten global.

### Idempotency

Yok.

Ozellikle riskli alanlar:

- campaign launch
- workflow execution
- cron ile ayni campaign'in tekrar launch edilmesi

### Data leakage

Risk alanlari:

- temp password response'ta donuyor
- debug reset token response'ta donuyor
- campaign communication detaylari ve workflow run payload'lari hassas veri tasiyabilir

### Tenancy / company scoping

Genel olarak iyi uygulanmis:

- yeni servislerin buyuk kismi `companyId` ile query yapiyor
- `TenantContextGuard` + `RequestContext` standardi korunuyor

Ama risk:

- scope policy enforcement yok, sadece company scope var

## Performans etkileri

### Query karmasikligi

Artan alanlar:

- people timeline: notes + communications + tasks + deals + audit birlestiriyor
- dashboard summary: role varyantina gore birden fazla aggregate query
- system admin listeleri: include ve count kombinasyonlari

### N+1 riski

Belirgin riskli yerler:

- campaign send loop'u recipient bazli sirali send yapiyor
- onboarding/system-admin toplu user create loop'u satir satir transaction cagiriyor
- workflow run icinde her kural icin ayri create/update yapiliyor

### Caching

Yok.

Permission katalogu, role listeleri, dashboard aggregate'lari icin cache katmani eklenmemis.

### Pagination

Yeni listelerin cogu paginated:

- people
- roles
- users
- campaigns
- segments
- tags
- notes

Ama detail endpoint'lerinde timeline ve run detaylari fixed `take` limitleri kullaniyor.

### Background job ihtiyaci

Yuksek.

Ozellikle:

- campaign send
- workflow action fan-out
- retry / delivery simulation zaten background

Gercek production'da queue tabanli bir is modeli daha guvenli olur.

### Transaction maliyeti

Makuldur, ama toplu create akislari buyudukce onemli hale gelir.

Ozellikle:

- `teamSetup`
- `createUser`
- password reset rotation
- people create

Bu transaction'lar islevsel ama bulk operasyonlarda batch stratejisi gerekebilir.

## Mimari sonuc

Bu degisiklikler mevcut yapinin ustune "production'a dogru buyuyen CRM katmanlari" ekliyor. En guclu tarafi, moduler yapinin korunmasi. En zayif tarafi ise su:

- data scope enforcement tamamlanmamis
- job/queue/outbox yok
- schema ile migration senkronu eksik

Dolayisiyla mimari artik daha zengin ama halen tam production-hardening safhasina gelmemis.
