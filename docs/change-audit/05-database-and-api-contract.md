# Change Audit - Database and API Contract

## DB tarafinda ne degisti?

En buyuk degisiklik `prisma/schema.prisma` dosyasinda. Bu degisiklikler yeni endpoint'leri ve workflow akislarini veri modeli seviyesinde destekliyor.

Kritik not:

- Schema degisti
- Ancak repository'de bu degisikliklere karsilik gelen yeni Prisma migration dosyasi yok
- Bu nedenle kod ve migration klasoru arasinda drift bulunuyor

## Model ve enum degisiklikleri

### `Company`

Yeni alanlar:

- `phone`
- `industry`
- `onboardingCompletedAt`

Yeni iliskiler:

- `workflowRuns`
- `segments`
- `campaigns`

Amac:

- onboarding ekranindaki company formunu saklamak
- campaign/segment/workflow run gibi yeni bounded context'leri company'ye baglamak

### `User`

Degisiklikler:

- `email` artik global `@unique`
- profil alanlari eklendi
- status ve lifecycle alanlari eklendi
- password reset relation'i eklendi
- owned customer ve yeni created relations eklendi

Amac:

- auth lifecycle
- profile completion
- admin user management
- onboarding
- multi-company gecis

Onemli kirici degisiklik:

- eski modelde `@@unique([email, activeCompanyId])` vardi
- yeni modelde email tekil

Bu, ayni email ile farkli company'lerde farkli kullanici acma ihtimalini kapatir.

### `Role`

Yeni alanlar:

- `description`
- `isSystem`
- `isDefault`
- `scopePolicy`
- `deletedAt`

Amac:

- super admin role management
- system role ile custom role'u ayirmak
- future scope enforcement metadata'si tutmak

### `Customer`

Yeni alanlar:

- `ownerId`
- `status`
- `firstName`
- `lastName`
- `source`
- `lastActivityAt`

Amac:

- `People` modulu icin customer kaydini kisi gibi kullanmak
- owner atama
- active/archive ve activity bazli listeleme

### `Deal`

Yeni alanlar:

- `description`
- `lastActivityAt`

Yeni index:

- `[companyId, ownerId, stage]`

Amac:

- manager/rep dashboard ve detail ekranlarinda daha anlamli query'ler

### `Task`

Yeni alanlar:

- `priority`
- `lastActivityAt`

Yeni index:

- `[companyId, priority]`

Amac:

- task ekranlarinda priority ve activity bilgisi

Not:

- mevcut `TasksService` bu yeni `priority` alanini henuz aktif kullanmiyor

### `Note`

Yeni alanlar:

- `type`
- `title`
- `activityAt`

Amac:

- plain note ile call/meeting/comment ayrimi
- timeline'da kronolojik activity feed olusturmak

### `CommunicationRecord`

Yeni alanlar:

- `triggerSource`
- `templateId`
- `campaignId`
- `workflowRuleId`
- `workflowRunId`

Amac:

- message'in nereden tetiklendigini saklamak
- campaign/workflow/template baglanti zinciri kurmak

Bu tablo artik sistemin merkezi communication/audit tablosu gibi calisiyor.

### `CommunicationTemplate`

Yeni alanlar:

- `name`
- `communicationRecords`
- `campaigns`

Amac:

- template editor ekranina insan okunur isim vermek
- template kullanan campaign veya communication record'lari baglamak

### `WorkflowRule`

Yeni alanlar:

- `description`
- `runCount`
- `lastRunAt`
- `runs`
- `communicationRecords`

Amac:

- workflow admin ekranlarina operasyonel metrik eklemek

### Yeni modeller

#### `WorkflowRun`

Alan amaci:

- bir workflow execution'in snapshot'i
- result veya error bilgisi
- iliskili communication kayitlari

#### `Segment`

Alan amaci:

- audience kurallarini JSON olarak saklamak
- son preview count bilgisini tutmak

#### `Campaign`

Alan amaci:

- segment/manual audience secimi
- template veya raw content kullanimi
- scheduled/launch/cancel lifecycle
- sent/failed istatistigi

#### `PasswordResetToken`

Alan amaci:

- reset token'in hashlenmis halde tutulmasi
- expiration ve `usedAt` bilgisi

## Yeni enum'lar

Eklenen enum'lar:

- `UserStatus`
- `CustomerStatus`
- `TaskPriority`
- `NoteType`
- `CommunicationTriggerSource`
- `WorkflowRunStatus`
- `CampaignStatus`
- `CampaignAudienceType`

Bu enum'lar yeni servis mantiklarinin temel contract'ini olusturuyor.

## Relation kararlarinin anlami

### Neden `Customer` uzerinden `People`?

Ayrik `Person` tablosu acilmamis. Bunun yerine:

- `Customer.type = person`
- people modulu bu kayitlari projection olarak kullaniyor

Bu karar schema buyumesini sinirli tutuyor; ama `CustomersService` ve `PeopleService` ciftligi olusturdugu icin kavramsal ayrim yaratiyor.

### Neden `WorkflowRun` -> `CommunicationRecord`?

Cunku workflow detay ekraninda:

- hangi run ne yapti
- hangi message record'u olustu

gosterilebilsin istenmis.

### Neden `Campaign` -> `CommunicationRecord`?

Kampanya detay ekranindaki log listesi icin gerekli. Bir kampanyanin olusturdugu tum message kayitlari artik sorgulanabiliyor.

## Nullable / unique / default / index kararlarinin anlami

### Nullable

- `companyId` JWT payload'da yokken register/onboarding akisi calissin diye user token tarafinda company opsiyonel kabul ediliyor
- `Campaign.segmentId` ve `manualAudience` audience tipine gore degisken oldugu icin nullable
- `CommunicationRecord` relation alanlari message kaynagina gore nullable

### Unique

- `User.email` global unique
- `Segment(companyId, name)` unique
- `CommunicationTemplate(companyId, channel, key)` unique
- `PasswordResetToken.tokenHash` unique

### Default

- `User.status = active`
- `Task.priority = medium`
- `Campaign.status = draft`
- `WorkflowRun.status = success`
- `CommunicationRecord.triggerSource = manual`

### Index

Yeni index'lerin cogu listeleme ve dashboard icin eklenmis:

- customer status/activity
- deal owner+stage
- task priority
- communication triggerSource
- campaign status+scheduledAt
- workflowRun companyId/workflowRuleId

## API tarafinda ne degisti?

## Yeni endpoint'ler

### Auth

| Endpoint | Request | Response ozeti |
| --- | --- | --- |
| `POST /auth/forgot-password` | `ForgotPasswordDto` | `sent`, `message`, non-prod ise `debugResetToken` |
| `POST /auth/reset-password` | `ResetPasswordDto` | `passwordUpdated` |
| `GET /auth/me` | bearer token | current user + active company + memberships + roles + onboarding flags |
| `PATCH /auth/me/profile` | `UpdateProfileDto` | serialized user |
| `POST /auth/change-password` | `ChangePasswordDto` | `passwordUpdated` |
| `POST /auth/switch-company` | `SwitchCompanyDto` | yeni access token + company |

### Onboarding

| Endpoint | Request | Response ozeti |
| --- | --- | --- |
| `POST /onboarding/company` | `CreateCompanyDto` | company + accessToken + defaultRoles |
| `GET /onboarding/bootstrap` | none | aktif role listesi |
| `POST /onboarding/team-setup` | `TeamSetupDto` | summary + created + failed |

### System admin

| Endpoint | Request | Response ozeti |
| --- | --- | --- |
| `GET /system-admin/users` | `ListAdminUsersDto` | paginated user list |
| `POST /system-admin/users` | `CreateAdminUserDto` | created user ozeti + temp password |
| `GET /system-admin/users/:id` | none | user detail |
| `PATCH /system-admin/users/:id` | `UpdateAdminUserDto` | updated user detail |
| `POST /system-admin/users/:id/status` | `UpdateAdminUserStatusDto` | update user sonucu |
| `GET /system-admin/roles/permissions/catalog` | none | permission key listesi |
| `GET /system-admin/roles` | `ListRolesDto` | paginated role list |
| `POST /system-admin/roles` | `CreateRoleDto` | role detail |
| `GET /system-admin/roles/:id` | none | role detail |
| `PATCH /system-admin/roles/:id` | `UpdateRoleDto` | updated role detail |
| `POST /system-admin/roles/:id/duplicate` | `DuplicateRoleDto` | yeni role detail |
| `DELETE /system-admin/roles/:id` | none | `deleted: true` |
| `GET /system-admin/audit-logs` | `ListAuditLogsDto` | paginated audit list |

### People / notes / tags

| Endpoint | Request | Response ozeti |
| --- | --- | --- |
| `POST /people` | `CreatePersonDto` | serialized person |
| `GET /people` | `ListPeopleDto` | paginated people list |
| `GET /people/:id/overview` | none | person + nextTask + openDeals + lastCommunication |
| `GET /people/:id/timeline` | `ListPersonTimelineDto` | timeline items |
| `POST /people/:id/activities` | `CreatePersonActivityDto` | note/activity record |
| `PATCH /people/:id` | `UpdatePersonDto` | serialized person |
| `DELETE /people/:id` | none | archived customer |
| `POST /notes` | `CreateNoteDto` | note |
| `GET /notes` | `ListNotesDto` | paginated notes |
| `PATCH /notes/:id` | `UpdateNoteDto` | note |
| `DELETE /notes/:id` | none | soft delete sonucu |
| `POST /tags` | `CreateTagDto` | tag |
| `GET /tags` | `ListTagsDto` | paginated tags |
| `PATCH /tags/:id` | `UpdateTagDto` | tag |
| `DELETE /tags/:id` | none | soft delete sonucu |

### Segments / campaigns / dashboard

| Endpoint | Request | Response ozeti |
| --- | --- | --- |
| `POST /segments` | `CreateSegmentDto` | segment |
| `POST /segments/preview` | body.rules | count + sample |
| `GET /segments/:id/members` | none | count + sample |
| `POST /segments/:id/duplicate` | `DuplicateSegmentDto` | yeni segment |
| `POST /campaigns` | `CreateCampaignDto` | campaign |
| `POST /campaigns/:id/launch` | none | campaign detail + communication logs |
| `POST /campaigns/:id/cancel` | none | canceled campaign |
| `POST /campaigns/:id/duplicate` | `DuplicateCampaignDto` | yeni draft campaign |
| `GET /dashboard/summary` | none | role-based dashboard payload |

### Workflow

| Endpoint | Request | Response ozeti |
| --- | --- | --- |
| `GET /workflow-rules/runs/:runId` | none | workflow run detail |
| `GET /workflow-rules/:id/runs` | none | workflow run listesi |
| `POST /workflow-rules/:id/duplicate` | `DuplicateWorkflowRuleDto` | yeni disabled workflow |

## Degisen endpoint'ler

### `POST /auth/register`

Eski beklenti:

- company name
- company slug
- fullName
- email
- password

Yeni beklenti:

- firstName
- lastName
- email
- password

Yeni davranis:

- company yaratmiyor
- company null donuyor
- onboarding flag'leri donuyor

Bu kirici degisikliktir.

### `POST /auth/login`

Eski beklenti:

- email
- password
- companySlug

Yeni beklenti:

- email
- password

Yeni davranis:

- membership listesini donuyor
- onboarding flag'leri donuyor
- active company'yi kullanici kaydindan veya ilk aktif membership'ten seciyor

Bu da kirici degisikliktir.

### `POST /templates`

Eski beklenti:

- `key` zorunlu

Yeni beklenti:

- `name` zorunlu
- `key` opsiyonel

Yeni davranis:

- `key` verilmezse `slugify(name)` ile uretiliyor

## Request DTO ve validation kurallari

Pattern su:

- primitive validation DTO'da
- semantic/business validation service'te

Ornekler:

- email format -> DTO
- uuid -> DTO
- password gucu -> `assertStrongPassword`
- owner ayni company'de mi -> service
- role id'leri gecerli mi -> service
- template/segment/customer secimi gecerli mi -> service

## Response yapilari

Tum endpoint'ler global interceptor nedeniyle ortak basarili response kalibini kullaniyor:

```json
{
  "success": true,
  "data": "...",
  "meta": {
    "timestamp": "...",
    "path": "..."
  }
}
```

Hata response'u da ortak:

```json
{
  "success": false,
  "error": {
    "statusCode": 400,
    "code": "BAD_REQUEST",
    "message": "...",
    "details": {},
    "timestamp": "...",
    "path": "/..."
  }
}
```

## Status code davranislari

- `POST` create endpoint'leri tipik olarak 201
- `GET`, `PATCH`, `DELETE` tipik olarak 200
- validation hatalari 400
- auth sorunlari 401
- permission sorunlari 403
- bulunamayan kayitlar 404
- unique conflict'ler 409

Prisma `P2002` ve `P2025` hatalari filter tarafinda map ediliyor.

## Exception tipleri

Yeni kodda en cok kullanilan exception'lar:

- `BadRequestException`
- `ConflictException`
- `NotFoundException`
- `UnauthorizedException`

## Kirici degisiklik var mi?

Evet.

### Confirmed kirici degisiklikler

1. `POST /auth/register` payload'i degisti
2. `POST /auth/login` payload'inden `companySlug` kalkti
3. `CreateTemplateDto` artik `name` istiyor, `key` opsiyonel
4. `User.email` artik global unique
5. JWT payload'i onboarding asamasinda company id tasimayabilir

### Potansiyel dolayli kirici degisiklikler

1. front-end eski auth response sekline gore yazildiysa bozulur
2. ayni email ile farkli company kullanici mantigi bekleniyorsa artik DB buna izin vermez
3. role/permission katalogu genisledigi icin seed ve local DB eski haldeyse login sonrasi permission kontrolleri beklenmedik davranabilir

## Sonuc

Bu degisiklik seti schema ve API contract seviyesinde "MVP patch" degil, ciddi bir versiyon degisikligi gibi davranir. Kod yazmaya devam etmeden once:

- migration eksigi kapatilmalı
- eski istemcilerin auth ve template contract degisikliklerine uyumlu oldugu dogrulanmali
- scope policy enforcement'in nasil uygulanacagi netlestirilmeli
