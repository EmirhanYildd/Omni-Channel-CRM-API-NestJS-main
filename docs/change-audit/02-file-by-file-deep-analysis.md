# Change Audit - File By File Deep Analysis

## Metodoloji notu

- "Once neydi?" sorusunu cevaplamak icin tracked dosyalarda `Initial commit` ile mevcut working tree farki kullanildi.
- Yeni/untracked dosyalar icin git tabani olmadigindan "once yoktu" ifadesi kullanildi.
- Bu dokuman degisiklik yapan dosyalara odaklanir; degismeyen ama akista rol oynayan ortak guard/middleware/interceptor dosyalari ilgili basliklarda referans olarak anilir.

## Prisma ve uygulama omurgasi

### `prisma/schema.prisma`

- Sorumluluk: Tüm backend domain'inin veri sozlesmesini tanimlar.
- Once -> sonra: Ilk commit'teki basit CRM semasi, auth lifecycle, automation, campaign ve admin akislarini tasiyan daha buyuk bir semaya donusmus.
- Tam degisiklik: `Company`, `User`, `Role`, `Customer`, `Deal`, `Task`, `Note`, `CommunicationRecord`, `CommunicationTemplate`, `WorkflowRule` genislemis; `WorkflowRun`, `Segment`, `Campaign`, `PasswordResetToken` eklenmis; yeni enum'lar tanimlanmis.
- Runtime yeri: Prisma uzerinden calisan tum service'lerin temel kontrati. Buradaki her alan API response'larini ve query stratejisini etkiler.
- Kritik alanlar: `User.email` global unique oldu; `Role.scopePolicy` eklendi; `CommunicationRecord` artik workflow/campaign/template baglamini tasiyor.
- Dikkat: Migration dosyasi eksik. Bu dosyayi elle gelistirirken service, DTO, seed ve migration'in birlikte guncellenmesi zorunlu.

### `prisma/seed-data.ts`

- Sorumluluk: Ornek veriyi ve sistem kataloglarini yukler.
- Once -> sonra: Hard-coded permission listesi yerine merkezi katalog ve varsayilan role preset'leri kullaniliyor.
- Tam degisiklik: Company phone/industry, user profile alanlari, default system roles, owner role assignment, tag, template, segment, campaign ve note seed'leri eklendi.
- Runtime yeri: Lokal gelistirme ve demo ortami; onboarding ve admin ekranlarini hizli denemek icin onemli.
- Kritik method: `createCompanyRoles` her company icin preset role'leri olusturup permission baglar.
- Dikkat: Schema alanlari artarsa seed'i guncellemeden local ortam bozulur.

### `prisma/seed.ts`

- Sorumluluk: Seed giris noktasi.
- Once -> sonra: Davranis ayni, sadece log/error naming sade.
- Tam degisiklik: `console.log('Seed completed')` ve `catch(error)` kullanimi.
- Runtime yeri: `prisma db seed` calistiginda ilk giris noktasi.
- Dikkat: Kucuk dosya ama seed akisinin koptugu ilk yerdir; hata gizlememek icin burada minimal kalmak dogru.

### `src/app.module.ts`

- Sorumluluk: Uygulamanin root module kompozisyonu.
- Once -> sonra: Mevcut CRM modullerine ek olarak onboarding, admin, people, automation ve dashboard modulleri kaydedildi.
- Tam degisiklik: 8 yeni module import'u ve uygulama route yuzeyinin buyumesi.
- Runtime yeri: Nest uygulamasi acilirken dependency graph burada kurulur.
- Etkilesim: Yeni moduller guard/interceptor/filter zincirine otomatik dahil olur.
- Dikkat: Yeni module eklerken burada import etmeyi unutmak en sik hata kaynagidir.

## Common / RBAC / utility dosyalari

### `src/common/decorators/current-user.decorator.ts`

- Sorumluluk: Controller'a `request.user` payload'ini inject eder.
- Once -> sonra: `companyId` zorunlu degildi -> artik opsiyonel.
- Tam degisiklik: `CurrentUserPayload.companyId?: string`.
- Runtime yeri: Auth, onboarding ve company switch gibi endpoint'lerde calisir.
- Dikkat: Company'siz token senaryosunu dusunmeden `user.companyId!` kullanma.

### `src/common/rbac/default-role-presets.ts`

- Sorumluluk: Varsayilan rol setini ve her rolun permission / scope metadata'sini tanimlar.
- Once -> sonra: Dosya yoktu; artik bootstrap'in tek kaynagi.
- Tam degisiklik: `Super Admin`, `Manager`, `Representative` preset'leri eklendi.
- Etkilesim: `seed-data.ts`, `rbac-provisioning.service.ts`, onboarding ve admin akislarinda kullanilir.
- Runtime yeri: Doğrudan HTTP request almaz; role bootstrap aninda okunur.
- Dikkat: Dashboard varyanti rol adina bagli oldugu icin preset isimlerini degistirmek yan etki dogurur.

### `src/common/rbac/permission-catalog.ts`

- Sorumluluk: Tum permission key'lerin ve scope tiplerinin merkezi katalogu.
- Once -> sonra: Permission listesi seed icinden cikti ve typed katalog haline geldi.
- Tam degisiklik: Yeni modullere ait permission'lar ve `ScopePolicy` type'lari eklendi.
- Etkilesim: Seed, RBAC provisioning, system-admin permission katalog endpoint'i.
- Runtime yeri: Bootstrap ve admin configuration katmani.
- Dikkat: Yeni endpoint eklerken permission key'i burada tanimlanmadiysa sistem tutarsizlasir.

### `src/common/rbac/rbac.module.ts`

- Sorumluluk: RBAC provider'larini paketler.
- Once -> sonra: Sadece `PermissionsGuard` vardi; artik provisioning service de export ediliyor.
- Tam degisiklik: `RbacProvisioningService` provider/export olarak eklendi.
- Runtime yeri: Onboarding ve admin modullerinin role bootstrap bagimliligi.
- Dikkat: Role bootstrap kullanacak yeni module varsa bu module'u import et.

### `src/common/rbac/rbac-provisioning.service.ts`

- Sorumluluk: Permission catalogu ve varsayilan role'leri DB'ye senkronize eder.
- Once -> sonra: Dosya yoktu; tekrarli seed/onboarding mantigi ortaklasmis oldu.
- Kritik methodlar:
- `ensurePermissionCatalog(db)`: Tum permission key'leri upsert eder.
- `provisionCompanyDefaults(db, companyId, ownerUserId?)`: Role create/update + permission sync + owner'a super admin atamasi yapar.
- `syncRolePermissions(db, roleId, permissionIds)`: RolePermission tablosunu replace eder.
- Runtime yeri: Company olusturma ve seed akisi.
- Dikkat: Delete + createMany stratejisi kullandigi icin role permission guncelleme atomik olsunn diye transaction icinde cagir.

### `src/common/security/password-policy.ts`

- Sorumluluk: Ortak password policy ve full name yardimcilari.
- Once -> sonra: Dosya yoktu.
- Kritik yapilar: `PASSWORD_MIN_LENGTH`, `assertStrongPassword`, `buildFullName`.
- Runtime yeri: Auth, onboarding ve system-admin user create/update.
- Validation: minimum uzunluk, buyuk harf, kucuk harf, rakam.
- Dikkat: Buradaki kurali degistirirsen register, reset, change-password ve temp password ureten akislarin hepsi etkilenir.

### `src/common/security/token.util.ts`

- Sorumluluk: Random token uretip hash'lemek.
- Once -> sonra: Dosya yoktu.
- Kritik fonksiyonlar: `generatePlainToken`, `hashToken`.
- Runtime yeri: Forgot/reset password.
- Dikkat: Hash algoritmasi degisirse eski reset token'lar gecersiz olur.

### `src/common/utils/slug.util.ts`

- Sorumluluk: Girdi string'ini slug'a cevirir.
- Once -> sonra: Dosya yoktu.
- Runtime yeri: Company slug ve template key olusturma.
- Dikkat: Sadece ASCII tabanli normalize ediyor; Turkce karakter veya locale destegi gerekiyorsa genisletilmeli.

## Communications ve auth

### `src/communications/message.service.ts`

- Sorumluluk: Sistem icindeki ana message send pipeline'i ve communication record yazimi.
- Once -> sonra: Sadece manuel send kaydi vardi; artik workflow/campaign/template baglami da tasiniyor.
- Kritik method: `sendManual(dto, meta?)`.
- Parametreler: `meta.companyId`, `meta.userId`, `meta.requestId`, `triggerSource`, `campaignId`, `templateId`, `workflowRuleId`, `workflowRunId`.
- Return: Basarida update edilmis `CommunicationRecord`.
- Runtime yeri: Manual communications, forgot password, workflow action, campaign launch.
- Validation: alici kanal uyumu ve relation company icinde mi kontrolleri var.
- Dikkat: Bu servis artik birden fazla bounded context'in ortak merkezi; signature degisirse auth/workflow/campaign birlikte etkilenir.

### `src/modules/auth/auth.controller.spec.ts`

- Sorumluluk: Auth controller'in compile olabildigini test eder.
- Once -> sonra: Controller yalnizdi; artik `AuthService` mock'u saglaniyor.
- Etki: Yeni constructor dependency'si testte kirilmiyor.
- Dikkat: Bu test davranis testi degil; yalnizca wiring testi.

### `src/modules/auth/auth.controller.ts`

- Sorumluluk: Auth HTTP surface'i.
- Once -> sonra: `register` ve `login` ile sinirliydi; artik tam user lifecycle endpoint'leri var.
- Eklenen methodlar: `forgotPassword`, `resetPassword`, `me`, `updateProfile`, `changePassword`, `switchCompany`.
- Guard/validation: `JwtAuthGuard` korumasi protected methodlarda var; login/forgot-password rate limitlenmis.
- Return: Service'in dondurdugu serialized payload'lar.
- Runtime yeri: Kullanici hesabina dair tum ana giris noktasi.
- Dikkat: Auth contract'i eski frontend ile uyumlu olmayabilir; payload degisikligi kiricidir.

### `src/modules/auth/auth.module.ts`

- Sorumluluk: Auth modulu dependency graph'i.
- Once -> sonra: `CommunicationsModule` import edildi.
- Etki: Forgot password email gonderimi icin `MessageService` inject edilebiliyor.
- Runtime yeri: AuthService ve JwtStrategy wiring.
- Dikkat: Ileride communication tarafinin auth'a geri baglanmasi circular dependency riski dogurur.

### `src/modules/auth/auth.service.spec.ts`

- Sorumluluk: Auth service'in compile olabildigini test eder.
- Once -> sonra: Sadece `AuthService` provider'i vardi; artik Prisma, Jwt ve MessageService mock'lari ekli.
- Etki: Constructor buyudugu icin test uyumlu hale getirildi.
- Dikkat: Is kurallarini koruyan gercek testler halen eksik.

### `src/modules/auth/auth.service.ts`

- Sorumluluk: Auth, profile, password lifecycle ve company switch business logic'i.
- Once -> sonra: Company+owner register ve companySlug'li login vardi; artik user-only register, richer login, reset ve profile akislari var.
- Kritik methodlar: `register`, `login`, `forgotPassword`, `resetPassword`, `changePassword`, `me`, `updateProfile`, `switchCompany`.
- Validation: email normalize etme, strong password, disabled user kontrolu, active membership kontrolu, reset token expiration/used kontrolu.
- Return: Auth response'lari artik `user`, `company`, `memberships`, `roles`, `onboarding` gibi daha zengin bloklar dondurur.
- Runtime yeri: Auth modulu kalbi; onboarding ve admin user lifecycle ile baglantili.
- Dikkat: Bu dosya buyuk ve riskli. Yeni auth davranisi eklerken methodu bolmeyi veya en azindan private helper'lari arttirmayi dusun.

### `src/modules/auth/dto/change-password.dto.ts`

- Sorumluluk: `/auth/change-password` payload validation'i.
- Once -> sonra: Dosya yoktu.
- Eklenen yapi: `currentPassword`, `newPassword`.
- Runtime yeri: `AuthController.changePassword`.
- Dikkat: Semantic password policy burada degil `AuthService`/`password-policy.ts` icinde.

### `src/modules/auth/dto/forgot-password.dto.ts`

- Sorumluluk: Forgot password email payload'i.
- Once -> sonra: Dosya yoktu.
- Eklenen yapi: tek alan `email`.
- Runtime yeri: Public reset talebi.
- Dikkat: Enumeration korumasi service'te yapiliyor; DTO sadece format kontrol eder.

### `src/modules/auth/dto/login.dto.ts`

- Sorumluluk: Login request contract'i.
- Once -> sonra: `companySlug` vardi; kaldirildi.
- Etki: Login artik sadece email/password ile yapiliyor.
- Runtime yeri: `POST /auth/login`.
- Dikkat: Bu kirici degisikliktir; client buna gore guncellenmeli.

### `src/modules/auth/dto/register.dto.ts`

- Sorumluluk: Register request contract'i.
- Once -> sonra: company alanlari ve `fullName` kalkti; `firstName`, `lastName` geldi.
- Etki: Register ile onboarding ayrildi.
- Runtime yeri: `POST /auth/register`.
- Dikkat: Company kurulumu ayri endpoint'e tasindigi icin bu DTO'yu eski amacla kullanma.

### `src/modules/auth/dto/reset-password.dto.ts`

- Sorumluluk: Reset token + yeni parola payload'i.
- Once -> sonra: Dosya yoktu.
- Etki: `token`, `password` alanlari ile reset akisi acildi.
- Runtime yeri: `POST /auth/reset-password`.
- Dikkat: Token dogrulama ve expiration service'tedir.

### `src/modules/auth/dto/switch-company.dto.ts`

- Sorumluluk: Aktif company degistirme payload'i.
- Once -> sonra: Dosya yoktu.
- Eklenen yapi: `companyId`.
- Runtime yeri: Multi-workspace user experience.
- Dikkat: DTO sadece UUID'yi kontrol eder; membership kontrolu service'tedir.

### `src/modules/auth/dto/update-profile.dto.ts`

- Sorumluluk: Profil tamamlama/guncelleme payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `firstName`, `lastName`, `phone`, `title`, `department`.
- Runtime yeri: `/auth/me/profile`.
- Dikkat: Phone format kuralini eklemek istersen bu DTO ve service birlikte guncellenmeli.

### `src/modules/auth/jwt.strategy.ts`

- Sorumluluk: JWT payload'ini runtime `request.user` nesnesine cevirir.
- Once -> sonra: Sadece `sub + companyId` donduruyordu; artik DB'den user ve membership dogruluyor.
- Kritik method: `validate(payload)`.
- Validation: user aktif mi, disabled mi, payload companyId kullaniciya ait mi.
- Yan etki: `lastActiveAt` best-effort update.
- Return: `{ userId, companyId? }`.
- Dikkat: JWT payload'ini buyutmeden DB kontrolu yapmak guvenlik icin iyi; ama her request'te ekstra query maliyeti var.

## Onboarding, system-admin, people, notes ve tags

### `src/modules/onboarding/onboarding.module.ts`

- Sorumluluk: Onboarding bounded context'ini paketler.
- Once -> sonra: Dosya yoktu.
- Etkilesim: Prisma, Tenant, Logging, RBAC ve Auth modullerini bir araya getirir.
- Runtime yeri: `/onboarding/*` endpoint'leri.
- Dikkat: AuthService inject ettigi icin onboarding akislarinin auth contract'ine bagimli oldugunu unutma.

### `src/modules/onboarding/onboarding.controller.ts`

- Sorumluluk: Company create, bootstrap ve team-setup endpoint'leri.
- Once -> sonra: Dosya yoktu.
- Guard yapisi: `company` endpoint'i yalnizca JWT ister; `bootstrap` ve `team-setup` tenant + permission guard ister.
- Return: Service'in company/role/team setup response'lari.
- Dikkat: Onboarding adimlarinin hepsi ayni auth seviyesini istemiyor; bunu bozma.

### `src/modules/onboarding/onboarding.service.ts`

- Sorumluluk: Workspace bootstrap business logic'i.
- Once -> sonra: Dosya yoktu.
- Kritik methodlar: `createCompany`, `getBootstrapData`, `teamSetup`, `createTeamUser`, `createUniqueSlug`.
- DB etkisi: Company, UserCompany, User, Role, RolePermission, UserRole zincirini kurar.
- Validation: Kullanici zaten bir workspace'te mi, role id'leri gecerli mi, duplicate email var mi, temp password policy gecti mi.
- Runtime yeri: Register sonrasi en kritik ikinci servis.
- Dikkat: `createTeamUser` ile system-admin tarafindaki user create mantigi tekrarli; birini degistirirken digerini unutma.

### `src/modules/onboarding/dto/create-company.dto.ts`

- Sorumluluk: Company create formu payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `name`, `phone`, `industry`.
- Runtime yeri: `POST /onboarding/company`.
- Dikkat: Slug burada degil service'te uretiliyor; DTO'ya slug eklemek mevcut akisa ters olur.

### `src/modules/onboarding/dto/team-setup.dto.ts`

- Sorumluluk: Nested bulk user create payload'i.
- Once -> sonra: Dosya yoktu.
- Eklenen yapilar: `TeamSetupUserDto`, `TeamSetupDto`.
- Validation: nested, array, uuid, email, enum ve boolean kurallari.
- Runtime yeri: `POST /onboarding/team-setup`.
- Dikkat: Bu DTO ilk buyuk nested payload orneklerinden biri; yeni bulk endpoint tasarlarken referans alinabilir.

### `src/modules/system-admin/system-admin.module.ts`

- Sorumluluk: Super admin bounded context'ini paketler.
- Once -> sonra: Dosya yoktu.
- Etkilesim: Prisma, Tenant, Logging, RBAC.
- Runtime yeri: `/system-admin/*`.
- Dikkat: Role/user operation'lari merkezi burada; baska modullere dagitmak yerine burada toplamak daha tutarli.

### `src/modules/system-admin/system-admin.controller.ts`

- Sorumluluk: User, role ve audit log endpoint surface'i.
- Once -> sonra: Dosya yoktu.
- Eklenen methodlar: users list/create/get/update/status; roles catalog/list/create/get/update/duplicate/delete; audit log list.
- Guard/authorization: Tum endpoint'ler auth + tenant + permission guard altinda.
- Runtime yeri: Sadece super admin akislarinda on plana cikar.
- Dikkat: Permission key secimleri bu controller'da okunabilir; yeni admin endpoint eklerken katalog ile senkron kal.

### `src/modules/system-admin/system-admin.service.ts`

- Sorumluluk: Super admin user ve role management business logic'i.
- Once -> sonra: Dosya yoktu.
- Kritik methodlar: `listUsers`, `createUser`, `getUserById`, `updateUser`, `listPermissionCatalog`, `listRoles`, `createRole`, `getRoleById`, `updateRole`, `duplicateRole`, `deleteRole`, `listAuditLogs`.
- DB etkisi: User, UserCompany, UserRole, Role, RolePermission, AuditLog.
- Validation: role seti ayni company'de mi, permission key'leri katalogda mi, system role siliniyor mu, role uzerinde user var mi.
- Runtime yeri: Admin panelinin servis omurgasi.
- Dikkat: Hem user lifecycle hem role lifecycle burada; buyuk ama kritik dosya. Manual gelistirmede once bu dosyanin branch'ini iyi test et.

### `src/modules/system-admin/dto/create-admin-user.dto.ts`

- Sorumluluk: Admin user create payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: isim, email, roleIds, tempPassword, firstLoginRequired, status, phone, title, department.
- Runtime yeri: `POST /system-admin/users`.
- Dikkat: Role zorunlu; workspace role ise service'te role adlarindan infer ediliyor.

### `src/modules/system-admin/dto/create-role.dto.ts`

- Sorumluluk: Role create payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `name`, `description`, `permissionKeys`, `scopePolicy`.
- Runtime yeri: `POST /system-admin/roles`.
- Dikkat: `scopePolicy` obje olarak saklaniyor ama runtime enforcement yok.

### `src/modules/system-admin/dto/duplicate-role.dto.ts`

- Sorumluluk: Role duplicate istegi icin yeni ad tasir.
- Once -> sonra: Dosya yoktu.
- Runtime yeri: `POST /system-admin/roles/:id/duplicate`.
- Dikkat: Sadece yeni isim ister; eski permission/scope service'te kopyalanir.

### `src/modules/system-admin/dto/list-admin-users.dto.ts`

- Sorumluluk: User listesi filtre ve pagination contract'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `q`, `status`, `roleId` ve `PaginationDto`.
- Runtime yeri: `GET /system-admin/users`.
- Dikkat: Tarih filtresi burada yok; dokumandaki "last active date range" henüz backend kontratina eklenmemis.

### `src/modules/system-admin/dto/list-audit-logs.dto.ts`

- Sorumluluk: Audit listesi filtre contract'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `actorUserId`, `action`, `dateFrom`, `dateTo`.
- Runtime yeri: `GET /system-admin/audit-logs`.
- Dikkat: Date parse JS `Date` uzerinden yapiliyor; timezone farklarini production'da test et.

### `src/modules/system-admin/dto/list-roles.dto.ts`

- Sorumluluk: Role search/pagination contract'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `q` ve pagination.
- Runtime yeri: `GET /system-admin/roles`.
- Dikkat: Simple ama role listesinin tum UI filtre mantigi bunun uzerine kurulacak.

### `src/modules/system-admin/dto/update-admin-user-status.dto.ts`

- Sorumluluk: Sadece status degisikligi payload'i.
- Once -> sonra: Dosya yoktu.
- Alan: `status`.
- Runtime yeri: Enable/disable akisi.
- Dikkat: Ayrik status DTO tutmak API kontratini netlestiriyor; yeni status field eklerken enum uyumuna bak.

### `src/modules/system-admin/dto/update-admin-user.dto.ts`

- Sorumluluk: Admin user update payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: create DTO'nun opsiyonel versiyonu.
- Runtime yeri: `PATCH /system-admin/users/:id`.
- Dikkat: Role ve password degisimi ayni endpoint'te oldugu icin change matrix'i genis.

### `src/modules/system-admin/dto/update-role.dto.ts`

- Sorumluluk: Role update payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `name`, `description`, `permissionKeys`, `scopePolicy`.
- Runtime yeri: `PATCH /system-admin/roles/:id`.
- Dikkat: `permissionKeys` verilirse role-permission set'i replace ediliyor; merge edilmiyor.

### `src/modules/people/people.module.ts`

- Sorumluluk: People bounded context packaging.
- Once -> sonra: Dosya yoktu.
- Etkilesim: Prisma, Tenant, Logging, RBAC.
- Runtime yeri: `/people/*`.
- Dikkat: Aslinda Customer domain'inin yeni bir presentation/service katmani oldugunu akilda tut.

### `src/modules/people/people.controller.ts`

- Sorumluluk: Person CRUD + overview + timeline + activity endpoint surface'i.
- Once -> sonra: Dosya yoktu.
- Eklenen methodlar: `create`, `list`, `getById`, `getOverview`, `getTimeline`, `createActivity`, `update`, `archive`.
- Authorization: `customer:*` ve `note:*` permission'lari birlikte kullaniliyor.
- Runtime yeri: CRM ana operasyon modullerinden biri.
- Dikkat: People API'si customer tablosunu kullandigi icin generic customer endpoint'leriyle domain farklarini iyi belgele.

### `src/modules/people/people.service.ts`

- Sorumluluk: Person odakli CRUD, timeline, overview ve activity business logic'i.
- Once -> sonra: Dosya yoktu.
- Kritik methodlar: `create`, `list`, `getOverview`, `getTimeline`, `createActivity`, `update`, `archive`, `serializePerson`.
- Validation: owner ayni company'de mi, tag id'leri gecerli mi, person kaydi company/type scope'unda mi.
- Runtime yeri: People ekranlarinin kalbi; note, tag, task, deal, communication ve audit verilerini birlestirir.
- Edge-case: `getTimeline` farkli kaynaklardan veri cekip tek feed'e merge eder; bu performans ve tutarlilik acisindan en hassas methodlardan biri.
- Dikkat: Bu servis generic `CustomersService` ile davranis olarak birebir ayni degil. Yeni lead/person mantigi yazarken hangi servis kullanildigini bilincli sec.

### `src/modules/people/dto/create-person-activity.dto.ts`

- Sorumluluk: Manual note/call/meeting log payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `type`, `title`, `content`, `activityAt`.
- Runtime yeri: `POST /people/:id/activities`.
- Dikkat: Timeline event taxonomisi buyurse ilk guncellenecek DTO'lardan biri bu olur.

### `src/modules/people/dto/create-person.dto.ts`

- Sorumluluk: Person create payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: owner, tagIds, source, initialNote dahil zengin create contract'i.
- Runtime yeri: `POST /people`.
- Dikkat: `initialNote` bu DTO'da ama note service'e delegate edilmiyor; doğrudan PeopleService transaction'inda yaziliyor.

### `src/modules/people/dto/list-people.dto.ts`

- Sorumluluk: People list filtreleri.
- Once -> sonra: Dosya yoktu.
- Alanlar: `q`, `ownerId`, `tagId`, `status`, pagination.
- Runtime yeri: `GET /people`.
- Dikkat: Scope policy geldiginde owner filtre mantigi burada degil service query'sinde genisleyecek.

### `src/modules/people/dto/list-person-timeline.dto.ts`

- Sorumluluk: Timeline type filtre parametresi.
- Once -> sonra: Dosya yoktu.
- Alan: `types` string.
- Runtime yeri: `GET /people/:id/timeline`.
- Dikkat: CSV string kullanimi basit ama typed enum listesine gecmek ileride daha guvenli olur.

### `src/modules/people/dto/update-person.dto.ts`

- Sorumluluk: Person update payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: create DTO'nun update varyanti + status.
- Runtime yeri: `PATCH /people/:id`.
- Dikkat: `status` degisikligi ayni anda `deletedAt` semantigini de etkiler; service mantigini bozmadan degistir.

### `src/modules/notes/notes.module.ts`

- Sorumluluk: Generic notes bounded context.
- Once -> sonra: Dosya yoktu.
- Runtime yeri: `/notes/*`.
- Dikkat: People timeline icindeki note mantigiyla paralel calisir.

### `src/modules/notes/notes.controller.ts`

- Sorumluluk: Note CRUD HTTP surface'i.
- Once -> sonra: Dosya yoktu.
- Authorization: `note:create/read/update/delete`.
- Runtime yeri: Entity bagimsiz not ekranlari veya detail panelleri.
- Dikkat: PeopleService.createActivity ile fonksiyonel olarak yakin; duplicate davranislar dikkat ister.

### `src/modules/notes/notes.service.ts`

- Sorumluluk: Customer/deal/task bagli note CRUD ve entity existence kontrolleri.
- Once -> sonra: Dosya yoktu.
- Kritik methodlar: `create`, `list`, `getById`, `update`, `remove`, `assertEntityExists`.
- Validation: Entity'nin ayni company icinde var oldugu dogrulanir.
- Runtime yeri: Genel note API ve people timeline'in yardimci veri kaynagi.
- Dikkat: Entity tiplerine yeni domain eklersen `assertEntityExists` genisletilmeli.

### `src/modules/notes/dto/create-note.dto.ts`

- Sorumluluk: Note create contract'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `entityType`, `entityId`, `type`, `title`, `content`, `activityAt`.
- Runtime yeri: `POST /notes`.
- Dikkat: `entityId` string; typed relation yok. Yanlis entity-type / id eslesmesini service yakalar.

### `src/modules/notes/dto/list-notes.dto.ts`

- Sorumluluk: Entity bagli note listesi filtre contract'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `entityType`, `entityId`, `type`.
- Runtime yeri: `GET /notes`.
- Dikkat: Entity validate'i once service'te calistigi icin list query'si baslamadan hata doner.

### `src/modules/notes/dto/update-note.dto.ts`

- Sorumluluk: Note update payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `type`, `title`, `content`, `activityAt`.
- Runtime yeri: `PATCH /notes/:id`.
- Dikkat: `activityAt` sonradan degisebildigi icin timeline sirasi retroaktif etkilenebilir.

### `src/modules/tags/tags.module.ts`

- Sorumluluk: Tag bounded context packaging.
- Once -> sonra: Dosya yoktu.
- Runtime yeri: `/tags/*`.
- Dikkat: Segment kurallarinda ve people response'larinda kullanildigi icin merkezi bir lookup modulu gibi davranir.

### `src/modules/tags/tags.controller.ts`

- Sorumluluk: Tag CRUD HTTP surface'i.
- Once -> sonra: Dosya yoktu.
- Authorization: `tag:*`.
- Runtime yeri: Tag yonetim ekranlari.
- Dikkat: Delete soft delete; assignment cleanup mantigi henuz yok.

### `src/modules/tags/tags.service.ts`

- Sorumluluk: Company-scoped tag CRUD.
- Once -> sonra: Dosya yoktu.
- Kritik methodlar: `create`, `list`, `getById`, `update`, `remove`.
- Validation: `companyId` context'ten zorunlu alinir; kayit company scope'unda aranir.
- Runtime yeri: Tag create/list/edit akislari.
- Dikkat: Tag silindiginde existing `CustomerTag/DealTag/TaskTag` baglari ayni kalir; report/timeline tarafini dusun.

### `src/modules/tags/dto/create-tag.dto.ts`

- Sorumluluk: Tag create payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `name`, `color`.
- Runtime yeri: `POST /tags`.
- Dikkat: Unique kural schema'da company+name bazinda; DTO bunu bilmez.

### `src/modules/tags/dto/list-tags.dto.ts`

- Sorumluluk: Tag list search contract'i.
- Once -> sonra: Dosya yoktu.
- Alan: `q`.
- Runtime yeri: `GET /tags`.
- Dikkat: Basit DTO, ama tag liste ekraninin search UX'i buna bagli.

### `src/modules/tags/dto/update-tag.dto.ts`

- Sorumluluk: Tag update payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `name`, `color`.
- Runtime yeri: `PATCH /tags/:id`.
- Dikkat: Renk validasyonu simdilik format-bazli degil; hex standardi gerekecekse burasi degisir.

## Segments, campaigns, dashboard, templates ve workflows

### `src/modules/segments/segments.module.ts`

- Sorumluluk: Segment bounded context packaging.
- Once -> sonra: Dosya yoktu.
- Runtime yeri: `/segments/*`.
- Dikkat: Campaign audience mantiginin veri kaynagi oldugu icin segment degisikligi campaign davranisini etkiler.

### `src/modules/segments/segments.controller.ts`

- Sorumluluk: Segment CRUD + preview + members + duplicate surface'i.
- Once -> sonra: Dosya yoktu.
- Eklenen methodlar: `create`, `list`, `preview`, `getById`, `getMembers`, `update`, `duplicate`, `remove`.
- Authorization: `segment:*` permission set'i.
- Runtime yeri: Segment builder/detail ekranlari.
- Dikkat: `preview` body icinden dogrudan `rules` aliyor; typed DTO yerine raw object kullanilmis.

### `src/modules/segments/segments.service.ts`

- Sorumluluk: Segment rule JSON'ini Prisma where'a ceviren business katman.
- Once -> sonra: Dosya yoktu.
- Kritik methodlar: `create`, `previewMembers`, `buildPeopleWhere`, `mapCondition`, `duplicate`.
- Validation: Tarih operatorleri icin invalid date kontrolu, company scope, segment existence.
- Return: Count + sample preview modeli.
- Runtime yeri: Segment create/edit/preview ve campaign audience resolution'a benzer mantigin ilk kopyasi.
- Dikkat: Rule DSL sinirli. Yeni operator veya field eklersen hem burada hem campaign audience mapping'de ayni degisikligi yapman gerekir.

### `src/modules/segments/dto/create-segment.dto.ts`

- Sorumluluk: Segment create contract'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `name`, `description`, `rules`.
- Runtime yeri: `POST /segments`.
- Dikkat: `rules` sadece object olarak validate ediliyor; semantik kural kontrolu service'te.

### `src/modules/segments/dto/duplicate-segment.dto.ts`

- Sorumluluk: Segment duplicate icin yeni isim tasir.
- Once -> sonra: Dosya yoktu.
- Runtime yeri: `POST /segments/:id/duplicate`.
- Dikkat: Kopyalama disabled/draft benzeri state tasimaz; yeni segment direkt create edilir.

### `src/modules/segments/dto/list-segments.dto.ts`

- Sorumluluk: Segment search/pagination contract'i.
- Once -> sonra: Dosya yoktu.
- Alan: `q`.
- Runtime yeri: `GET /segments`.
- Dikkat: Count ve preview ayridir; list response'ta sample yok.

### `src/modules/segments/dto/update-segment.dto.ts`

- Sorumluluk: Segment update payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `name`, `description`, `rules`.
- Runtime yeri: `PATCH /segments/:id`.
- Dikkat: Rule degisirse `lastPreviewCount` yeniden hesaplanir; bu davranisi bozma.

### `src/modules/campaigns/campaigns.module.ts`

- Sorumluluk: Campaign bounded context packaging.
- Once -> sonra: Dosya yoktu.
- Etkilesim: CommunicationsModule ile bagli; scheduler provider iceriyor.
- Runtime yeri: `/campaigns/*` ve app startup.
- Dikkat: Module yuklenince scheduler da devreye girer; test ortami kontrolunu koru.

### `src/modules/campaigns/campaigns.controller.ts`

- Sorumluluk: Campaign CRUD ve lifecycle endpoint surface'i.
- Once -> sonra: Dosya yoktu.
- Eklenen methodlar: `create`, `list`, `getById`, `update`, `launch`, `cancel`, `duplicate`.
- Authorization: `campaign:create/read/update/send`.
- Runtime yeri: Campaign wizard ve detail ekranlari.
- Dikkat: `launch` stateful bir islem; normal CRUD endpoint gibi dusunme.

### `src/modules/campaigns/campaigns.service.ts`

- Sorumluluk: Audience secimi, content resolve, launch ve scheduled launch business logic'i.
- Once -> sonra: Dosya yoktu.
- Kritik methodlar: `create`, `update`, `launch`, `launchInternal`, `cancel`, `duplicate`, `launchDueScheduledCampaigns`, `resolveAudienceCustomers`, `resolveContent`.
- Validation: audience tipi ve segment/customer secimi, template varligi, body bos mu, state transition uygun mu.
- Runtime yeri: Campaign davranisinin merkezi; communication record olusturma ile dogrudan entegre.
- Edge-case: Recipient'ta email/phone yoksa tek tek fail sayilir; tum kampanya toptan rollback edilmez.
- Dikkat: Bu servis sync ve serial calisir. Buyuk kampanyalarda ilk tasinmasi gereken yerlerden biridir.

### `src/modules/campaigns/campaign-scheduler.service.ts`

- Sorumluluk: Scheduled campaign'leri dakikalik cron ile tetiklemek.
- Once -> sonra: Dosya yoktu.
- Runtime yeri: App startup sonrasi background cron.
- Dikkat: Multi-instance deployment'da duplicate launch riskini burada dusunmen gerekir.

### `src/modules/campaigns/dto/create-campaign.dto.ts`

- Sorumluluk: Campaign create contract'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: `name`, `channel`, `audienceType`, `segmentId`, `customerIds`, `templateId`, `subject`, `body`, `scheduledAt`.
- Runtime yeri: `POST /campaigns`.
- Dikkat: DTO manual vs segment audience semantigini tek basina dogrulamaz; service'te zorunlu.

### `src/modules/campaigns/dto/duplicate-campaign.dto.ts`

- Sorumluluk: Campaign duplicate icin yeni ad tasir.
- Once -> sonra: Dosya yoktu.
- Runtime yeri: `POST /campaigns/:id/duplicate`.
- Dikkat: Duplicate sonuc her zaman `draft` state ile yaratilir.

### `src/modules/campaigns/dto/list-campaigns.dto.ts`

- Sorumluluk: Campaign liste filtreleri.
- Once -> sonra: Dosya yoktu.
- Alanlar: `q`, `status`, `channel`.
- Runtime yeri: `GET /campaigns`.
- Dikkat: Audience filtresi yok; UI gerekirse bu DTO genisler.

### `src/modules/campaigns/dto/update-campaign.dto.ts`

- Sorumluluk: Campaign update payload'i.
- Once -> sonra: Dosya yoktu.
- Alanlar: create DTO'nun opsiyonel varyanti.
- Runtime yeri: `PATCH /campaigns/:id`.
- Dikkat: `undefined` ile "dokunma", `null` ile "bosalt" ayrimi simdilik net degil; stale state riskine dikkat.

### `src/modules/dashboard/dashboard.module.ts`

- Sorumluluk: Dashboard summary bounded context packaging.
- Once -> sonra: Dosya yoktu.
- Runtime yeri: `/dashboard/summary`.
- Dikkat: Summary endpoint'i diger domainlere bagimli oldugu icin module kendisi kucuk ama etkisi buyuktur.

### `src/modules/dashboard/dashboard.controller.ts`

- Sorumluluk: Tek summary endpoint'i sunar.
- Once -> sonra: Dosya yoktu.
- Authorization: `dashboard:read`.
- Runtime yeri: Rol bazli dashboard UI'larinin ana girisi.
- Dikkat: Endpoint tek ama payload role'e gore dallandigi icin client tarafinda branch mantigi gerekir.

### `src/modules/dashboard/dashboard.service.ts`

- Sorumluluk: Rol bazli KPI ve ozet veri derlemek.
- Once -> sonra: Dosya yoktu.
- Kritik methodlar: `getSummary`, `buildManagerData`, `buildRepresentativeData`, `startOfToday`.
- Runtime yeri: Dashboard ekrani ilk yuklendigi anda calisir.
- Query seviyesi: count, groupBy, recent list ve audit sorgularini bir araya getirir.
- Dikkat: Varyant secimi hard-coded role isimlerine bagli; custom role tasarlarken bu servisi de guncellemek gerekir.

### `src/templates/dto/create-template.dto.ts`

- Sorumluluk: Template create contract'i.
- Once -> sonra: `key` zorunlu iken `name` eklendi ve `key` opsiyonel oldu.
- Validation: `channel`, `name`, `key`, `subject`, `body`, `variablesSchema`, `isActive`.
- Runtime yeri: `POST /templates`.
- Dikkat: `CommunicationChannel` import'u `test-send.dto` uzerinden geliyor; enum kaynaklarinin duplikasyonunu akilda tut.

### `src/templates/templates.service.ts`

- Sorumluluk: Communication template CRUD business logic'i.
- Once -> sonra: `name` saklama ve slug tabanli `key` uretme eklendi.
- Kritik methodlar: `create`, `list`, `getById`, `update`, `softDelete`, `getByKey`.
- Runtime yeri: Manual communications, campaign ve workflow icerik kaynagi.
- Edge-case: `update` icinde `companyId` okunuyor ama `update` where'i `id` bazli; company scope onceki `getById` cagrisi ile saglaniyor.
- Dikkat: Template key semantigini degistirirsen campaign/workflow referanslari etkilenir.

### `src/workflows/dto/create-workflow-rule.dto.ts`

- Sorumluluk: Workflow create contract'i.
- Once -> sonra: `description` eklendi.
- Alanlar: `name`, `description`, `eventKey`, `enabled`, `conditions`, `action`.
- Runtime yeri: `POST /workflow-rules`.
- Dikkat: `conditions` ve `action` object olarak validate ediliyor; DSL'nin dogrulugu service/evaluator seviyesine kalmis.

### `src/workflows/dto/duplicate-workflow-rule.dto.ts`

- Sorumluluk: Workflow duplicate icin yeni isim tasir.
- Once -> sonra: Dosya yoktu.
- Runtime yeri: `POST /workflow-rules/:id/duplicate`.
- Dikkat: Kopyalanan workflow `enabled: false` olarak aciliyor; bu behavior service'tedir.

### `src/workflows/workflow-engine.service.ts`

- Sorumluluk: Domain event -> workflow rule -> action execution motoru.
- Once -> sonra: Kural calistiriyordu; artik run kaydi, result/hata yazimi ve communication relation baglantisi yapiyor.
- Kritik methodlar: `onModuleInit`, `runRules`, `executeAction`, `resolveTo`.
- Runtime yeri: Event bus subscriber; HTTP request disi calisir ama request sonucu yan etki olarak tetiklenebilir.
- Edge-case: `action.type` disinda yalnizca `sendMessage` destekli. `resolveTo` sadece belirli customer alanlarini bilir.
- Dikkat: Burasi hem is kurali hem orkestrasyon hem log icerdigi icin kompleks. Yeni action tipi eklerken yan etki modelini once tasarla.

### `src/workflows/workflow-rules.controller.ts`

- Sorumluluk: Workflow rule CRUD ve run inspection endpoint surface'i.
- Once -> sonra: `getRun`, `listRuns`, `duplicate` eklendi.
- Authorization: `workflow:read` ve `workflow:manage`.
- Runtime yeri: Workflow admin ekranlari.
- Dikkat: `GET runs/:runId` rotasi `:id` ile cakismasin diye once tanimlanmis; route sirasi onemli.

### `src/workflows/workflow-rules.service.ts`

- Sorumluluk: Workflow rule persistence ve run sorgulari.
- Once -> sonra: `description`, duplicate ve run sorgulama eklendi.
- Kritik methodlar: `create`, `list`, `getById`, `update`, `remove`, `duplicate`, `listRuns`, `getRunById`.
- Runtime yeri: Workflow rule ekranlari ve detail log'lari.
- Dikkat: `duplicate` JSON alanlarini `Prisma.InputJsonValue` olarak cast ediyor; schema degisirse bu cast'ler ilk kirilan yerlerden olur.

## Bu dokumanin dosya bazli ana sonucu

- En kritik davranis dosyalari: `schema.prisma`, `auth.service.ts`, `system-admin.service.ts`, `people.service.ts`, `campaigns.service.ts`, `workflow-engine.service.ts`, `message.service.ts`
- En kritik contract dosyalari: auth DTO'lari, template DTO, workflow DTO, admin DTO'lari
- En kritik tekrar / teknik borc alanlari: role-user create mantigi, segment rule mapping, customer-vs-people ayrimi
