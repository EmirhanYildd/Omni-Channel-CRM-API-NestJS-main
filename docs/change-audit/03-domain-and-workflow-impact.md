# Change Audit - Domain and Workflow Impact

## Kaynak workflow dokumaninda tanimlanan ana akislar

Harici dokuman asagidaki ana alanlari tarifliyor:

1. Auth
2. First login / complete profile
3. Onboarding
4. System administration
5. Rol bazli dashboard
6. People
7. Segments
8. Campaigns
9. Deals
10. Tasks
11. Communications
12. Templates
13. Workflows

Bu degisiklikler backend tarafinda bunlarin hepsini ayni derinlikte tamamlamiyor; ama MVP tabanina gore ciddi kapsama genislemesi sagliyor.

## Workflow -> backend yansimasi

| Dokuman workflow'u | Backend yansimasi | Ana dosyalar | Coverage durumu |
| --- | --- | --- | --- |
| Register | Sadece user account olusuyor | `src/modules/auth/auth.service.ts`, `register.dto.ts` | Uygulandi |
| Login | Email + password ile login, aktif company secimi, onboarding flag'leri | `auth.service.ts`, `jwt.strategy.ts` | Uygulandi |
| Forgot / reset password | Reset token create + hash + expiration + mark used | `auth.service.ts`, `password-policy.ts`, `token.util.ts`, `schema.prisma` | Uygulandi |
| First login change password | Ayrik endpoint ve `firstLoginRequired` flag'i | `auth.controller.ts`, `change-password.dto.ts`, `schema.prisma` | Uygulandi |
| Complete profile | `PATCH /auth/me/profile` ile user profil alanlari dolduruluyor | `auth.service.ts`, `update-profile.dto.ts`, `schema.prisma` | Uygulandi |
| Create company/workspace | Register sonrasi onboarding adimi | `onboarding.service.ts`, `slug.util.ts`, `rbac-provisioning.service.ts` | Uygulandi |
| Team setup | Bulk user create + role assignment + temp password | `onboarding.service.ts`, `team-setup.dto.ts` | Uygulandi |
| Users list/create/edit/disable | System admin API | `system-admin.service.ts` | Uygulandi |
| Roles list/create/edit/duplicate/delete | System admin API | `system-admin.service.ts`, `permission-catalog.ts` | Uygulandi |
| Admin audit log | Audit log filtreli listeleme | `system-admin.service.ts`, `audit.service.ts` | Uygulandi |
| Dashboard varyantlari | Role name'e gore ozet response | `dashboard.service.ts` | Kismen uygulandi |
| People list/create/detail/overview/timeline | Customer tablosu uzerinden person projection | `people.service.ts`, `notes.service.ts`, `message.service.ts` | Uygulandi |
| Segments | Rule saklama, preview, members | `segments.service.ts`, `schema.prisma` | Uygulandi |
| Campaigns | Segment/manual audience, template/body, schedule, launch, cancel | `campaigns.service.ts`, `campaign-scheduler.service.ts` | Uygulandi |
| Deals / tasks | Mevcut modul uzerine event/automation entegrasyonu | `deals.service.ts`, `tasks.service.ts`, `workflow-engine.service.ts` | Kismen guclendirildi |
| Communication logs/detail | CommunicationRecord zaten vardi, artik trigger ve relation baglamini tutuyor | `message.service.ts`, `schema.prisma` | Uygulandi |
| Templates | Name + auto key mantigi eklendi | `templates.service.ts`, `create-template.dto.ts` | Guclendirildi |
| Workflows list/create/duplicate/runs | Workflow CRUD + workflow run loglari | `workflow-rules.service.ts`, `workflow-engine.service.ts` | Uygulandi |

## Hangi use-case'ler desteklenmis?

Desteklenen use-case'ler:

- Kullanici kaydolur, ama hemen company kurulmaz
- Kullanici ilk login oncesi/sirasi company kurulumuna yonlendirilir
- Workspace olusunca default roller ve permission'lar otomatik bootstrap edilir
- Super admin toplu ekip kurabilir
- Super admin rol ve kullanici yonetebilir
- Kullanici kisi olusturabilir, owner atayabilir, tag baglayabilir, ilk not girebilir
- Kisi icin timeline ve overview cekilebilir
- Tag ve note CRUD islemleri company scope icinde yapilabilir
- Segment kurallari ile hedef kitle cikarilabilir
- Bu kitle uzerinden campaign olusturulup gonderim yapilabilir
- Workflow kurali domain event'lere baglanabilir ve iletisim aksiyonu tetikleyebilir
- Workflow run ve campaign communication kayitlari izlenebilir

## Hangi use-case'ler dokumanda var ama kodda tam karsiligi yok?

Eksik veya kismen uygulanmis basliklar:

- Reports modulu yok
- Settings modulu yok
- Notifications modulu yok
- Workflow aksiyonlari yalnizca `sendMessage`; dokumandaki `create task`, `add tag` yok
- Workflow trigger'lari dokumanda "no contact" gibi ek olaylar da anlatiyor; kodda sadece `customer_created`, `deal_stage_changed`, `task_overdue` var
- Role scope matrisi veri olarak var ama runtime enforcement yok
- Campaign wizard'daki detayli validation ve review davranislari backend'de tam kural seti halinde yok
- Deal pipeline konfigurasyonu/stage settings yok

## Domain modellerinde yapilan temel degisiklikler

### User domain

User artik sadece email/fullName/password tutan basit bir nesne degil. Yeni alanlar:

- `firstName`, `lastName`
- `phone`, `title`, `department`
- `status`
- `firstLoginRequired`
- `profileCompletedAt`
- `passwordChangedAt`
- `lastLoginAt`, `lastActiveAt`
- `disabledAt`
- `passwordResetTokens`

Bu alanlar auth, profile completion ve admin user lifecycle akislarini tasiyor.

### Company domain

Company artik sadece slug/name degil:

- `phone`
- `industry`
- onboarding ile ilgili `onboardingCompletedAt`
- campaign / segment / workflowRun iliskileri

ile daha operasyonel hale gelmis.

### Customer domain

MVP'deki customer modeli "kisi" odakli kullanima genisletilmis:

- `ownerId`
- `status`
- `firstName`, `lastName`
- `source`
- `lastActivityAt`

People modulu bu modelin `type = person` subset'i uzerinden calisiyor.

### Automation domain

Yeni automation katmani:

- `Segment`
- `Campaign`
- `WorkflowRun`

Bu uc model, hedef kitle tanimi, gonderim operasyonu ve workflow execution izi icin eklenmis.

## CRM kullanicilari acisindan anlami ne?

Bu degisikliklerden sonra sistem kullanicisi artik:

- kendi hesabini olusturup sonra workspace kurabilir
- ekip daveti/temp password ile sisteme alinabilir
- kisi, etiket, not, aktiviteler ve son iletisim baglamini gorebilir
- kural bazli hedef kitle tanimlayabilir
- manual veya segment tabanli campaign baslatabilir
- hangi workflow'un hangi mesaji gonderdigini gorebilir
- super admin olarak rol ve izin altyapisini yonetebilir

Yani sistemin kullanim modeli "CRUD API" olmaktan cikip "operasyonel CRM backend"e yaklasmis durumda.

## Request geldiginde business flow nasil ilerliyor?

Genel akista yeni eklenen mantik su katmanlarda isliyor:

1. Middleware request id ve request metadata'yi `RequestContextService` icine koyuyor
2. `JwtAuthGuard` token'i cozer
3. `TenantContextGuard` `companyId`'yi token veya header'dan cozup context'e yazar
4. `PermissionsGuard` role -> permission cagrisi yapar
5. DTO `ValidationPipe` ile validate edilir
6. Controller ilgili service'i cagirir
7. Service dogrudan Prisma ile yazar/okur
8. Gerekirse:
   - audit log yazar
   - event bus publish eder
   - message kaydi olusturur
   - workflow veya campaign yan etkisi tetikler
9. Response interceptor sonucu `{ success, data, meta }` zarfina sarar

## Ana senaryolarin detayli etkisi

### 1. Lead / person olusumu

- Tetikleyici: `POST /people`
- Giris verisi: `CreatePersonDto`
- Kullanilan servisler: `PeopleService`, `PrismaService`
- DB etkisi:
  - `Customer` create
  - opsiyonel `CustomerTag` createMany
  - opsiyonel `Note` create
- Yan etkiler:
  - `lastActivityAt` set edilir
- Hata durumlari:
  - owner ayni company'de degilse hata
  - tag secimlerinden biri gecersizse hata
- Authorization etkisi:
  - `customer:create` gerekli

Not: Bu akis eski `CustomersService.create` ile paralel bir kavram yaratiyor. Biri generic customer, digeri person-specific projection gibi calisiyor.

### 2. Musteri / kisi atama

- Tetikleyici: `PATCH /people/:id` veya admin user/role guncellemeleri
- Giris verisi: `UpdatePersonDto`
- Kullanilan servisler: `PeopleService`
- DB etkisi:
  - `Customer.ownerId` update
  - gerekiyorsa tag baglari yeniden yazilir
- Yan etkiler:
  - kayit active/archived durumuna gore `deletedAt` null veya timestamp olabilir
- Hata durumlari:
  - owner ayni workspace icinde degilse `BadRequestException`
- Authorization etkisi:
  - `customer:update`

### 3. Task uretimi

Bu degisiklik paketinde workflow aksiyonu olarak task create yok. Task uretimi hala esas olarak mevcut `TasksService.create` uzerinden gidiyor.

- Tetikleyici: `POST /tasks`
- Giris verisi: `CreateTaskDto`
- Kullanilan servisler: `TasksService`, `AuditService`
- DB etkisi:
  - `Task` create
  - `AuditLog` create
- Authorization etkisi:
  - `task:create`

Dokumandaki "workflow create task" veya "save and create task" UX'lerinin backend karsiligi kismen var; ancak otomasyon aksiyonu olarak tamamlanmamis.

### 4. Pipeline hareketi

- Tetikleyici: `PATCH /deals/:id/stage`
- Giris verisi: `UpdateDealStageDto`
- Kullanilan servisler:
  - `DealsService`
  - `EventBus`
  - `WorkflowEngineService`
  - `MessageService`
  - `AuditService`
- DB etkisi:
  - `Deal.stage` update
  - `AuditLog` create
  - sart saglayan workflow'larda `WorkflowRun` create/update
  - communication aksiyonu varsa `CommunicationRecord` create/update
- Yan etkiler:
  - in-process event publish
  - workflow evaluator calisir
- Hata durumlari:
  - deal yoksa 404
  - gecersiz stage yoksa dto/service tarafinda hata
  - workflow aksiyonu resolveTo yapamazsa workflow run failed olur
- Authorization etkisi:
  - `deal:update`

### 5. Notification / integration / audit / log

Bu projede "notification" kavrami UI notification merkezi olarak yok; ama teknik yan etkiler var:

- `CommunicationRecord` sistemin ana delivery log'u
- `AuditLog` admin ve core entity degisiklikleri icin kullanimda
- `RequestContextService` request-id ve request metadata tasiyor
- `HttpLoggingMiddleware` HTTP giris/cikis logluyor
- `WorkflowRun` automation execution izi sagliyor
- `Campaign` istatistik alanlari (`sentCount`, `failedCount`, `lastError`) kampanya sonucunu tutuyor

### 6. Scheduled / background akislar

Iki temel background akis ekli veya aktif hale gelmis:

1. `WorkflowSchedulerService` -> task overdue cron -> event bus publish
2. `CampaignSchedulerService` -> due scheduled campaign launch

Bu ikisi process icinde calistigi icin tek instance ortaminda pratik, ama multi-instance production'da koordinasyon gerektirir.

## Authorization etkisi

Bu degisiklikler authorization katmanina uc seviyede etki ediyor:

1. Endpoint seviyesi permission
   - Yeni tum moduller `@Permissions(...)` ile korunuyor
2. Tenant/company scope
   - Servisler `RequestContextService` icindeki company id ile Prisma query yapiyor
3. Rol metadata'si
   - `Role.scopePolicy` saklaniyor ama gercek query kisitlamasi olarak su an uygulanmiyor

Bu yuzden "permission var ama data scope enforcement yok" durumu, bu degisiklik paketinin en onemli mimari aciklarindan biri.
