# Change Audit - Changed Files Inventory

## Yontem

- Baz commit: `77aa6e1 Initial commit`
- Karsilastirma: `HEAD` ile mevcut working tree
- Git tarafinda rename veya delete gorunmuyor
- Toplam tespit edilen degisen dosya sayisi: 88
- Bunlarin 21'i tracked dosya guncellemesi, geri kalani yeni/untracked dosya

## Genel not

- Yeni migration SQL dosyasi yok. `prisma/schema.prisma` genislemis olsa da `prisma/migrations` altinda buna karsilik gelen yeni migration tespit edilmedi.
- "Repository" katmani ayrik bir klasor olarak yok. Yeni modullerde de data access dogrudan service icerisindeki Prisma cagrilariyla yapiliyor.

## Prisma ve uygulama omurgasi

| Dosya | Katman | Degisiklik tipi | Ne degisti? | Neden degisti? | Etkisi |
| --- | --- | --- | --- | --- | --- |
| `prisma/schema.prisma` | Schema | Guncellendi | User, Company, Role, Customer, Deal, Task, Note, CommunicationRecord, CommunicationTemplate, WorkflowRule genisledi; Segment, Campaign, WorkflowRun, PasswordResetToken eklendi | Yeni auth, onboarding, CRM ve otomasyon akislarini veri modeliyle desteklemek | Tum servislerin veri kontrati degisti |
| `prisma/seed-data.ts` | Seed | Guncellendi | Permission katalogu merkezilesti, default role preset'leri kullanildi, yeni schema alanlari ve yeni varliklar seed'e eklendi | Lokal demo/gelistirme ortamini yeni schema ile uyumlu tutmak | Seed verisi onboarding + CRM akislarini simule eder hale geldi |
| `prisma/seed.ts` | Seed runner | Guncellendi | Log ve error naming sadelelestirildi | Seed akisini yeni base fonksiyonla temiz tutmak | Davranis degisimi kucuk, okunabilirlik etkisi var |
| `src/app.module.ts` | Application composition | Guncellendi | Yeni moduller import edildi: onboarding, system-admin, tags, notes, people, segments, campaigns, dashboard | Yeni bounded context'leri uygulamaya kaydetmek | Uygulama route yuzeyi buyudu |

## Common ve altyapi dosyalari

| Dosya | Katman | Degisiklik tipi | Ne degisti? | Neden degisti? | Etkisi |
| --- | --- | --- | --- | --- | --- |
| `src/common/decorators/current-user.decorator.ts` | Decorator | Guncellendi | `companyId` zorunlu olmaktan cikarildi | Onboarding oncesi token'da company olmayabilmesi | Auth ve onboarding akislari daha esnek oldu |
| `src/common/rbac/rbac.module.ts` | Module | Guncellendi | `RbacProvisioningService` provider/export olarak eklendi | Company bazli default role/permission kurulumu | Onboarding ve system-admin bu servisle roller kuruyor |
| `src/common/rbac/permission-catalog.ts` | RBAC config | Yeni | Tum permission key listesi ve scope policy type'lari tanimlandi | Permission kaynaklarini tek yerde toplamak | Role/permission senkronizasyonu merkezi hale geldi |
| `src/common/rbac/default-role-presets.ts` | RBAC config | Yeni | Super Admin, Manager, Representative preset'leri tanimlandi | Ilk kurulum rollerini standart hale getirmek | Onboarding ve seed akisi bu preset'leri kullaniyor |
| `src/common/rbac/rbac-provisioning.service.ts` | Service | Yeni | Permission catalog upsert, role bootstrap, role permission sync metotlari eklendi | Role bootstrap tekrarini azaltmak | Company create ve seed akislari normalize oldu |
| `src/common/security/password-policy.ts` | Security util | Yeni | Guclu parola kurali ve `buildFullName` yardimcilari eklendi | Auth ve admin user create akislari icin ortak kural | Password dogrulamasi service'lerde aynilesti |
| `src/common/security/token.util.ts` | Security util | Yeni | Random token ve SHA-256 hash yardimcilari eklendi | Password reset token uretebilmek | Auth reset akisi eklendi |
| `src/common/utils/slug.util.ts` | Utility | Yeni | Slug ureten yardimci fonksiyon eklendi | Company slug ve template key turetmek | Onboarding ve templates akisi sadeledi |

## Communications, templates ve workflow etkileyen dosyalar

| Dosya | Katman | Degisiklik tipi | Ne degisti? | Neden degisti? | Etkisi |
| --- | --- | --- | --- | --- | --- |
| `src/communications/message.service.ts` | Service | Guncellendi | `sendManual` meta parametresine trigger/campaign/template/workflow alanlari eklendi ve record'a yazildi | Iletisim kaydinin kaynak baglamini tutmak | Timeline, campaign detail ve workflow run baglantilari kuruldu |
| `src/templates/dto/create-template.dto.ts` | DTO | Guncellendi | `name` zorunlu oldu, `key` opsiyonel hale geldi | Template ekranindaki "isim + otomatik key" modeline gecmek | API contract kirici sekilde degisti |
| `src/templates/templates.service.ts` | Service | Guncellendi | Create/update akislarina `name` ve slug tabanli `key` mantigi eklendi | Template yonetimini daha kullanilabilir yapmak | Template olusturma UX'i degisti |
| `src/workflows/dto/create-workflow-rule.dto.ts` | DTO | Guncellendi | `description` alani eklendi | Workflow liste/detay ekranlari icin daha zengin metadata | Workflow contract genisledi |
| `src/workflows/dto/duplicate-workflow-rule.dto.ts` | DTO | Yeni | Workflow duplicate istegi icin `name` DTO'su eklendi | Duplicate endpoint'i eklemek | Workflow kopyalama akisi standartlasti |
| `src/workflows/workflow-engine.service.ts` | Service | Guncellendi | Workflow run kaydi olusturma, sonuc/hata yazma, communication record baglama eklendi | Workflow'lari gozlemlenebilir yapmak | Workflow artik sadece "best effort" degil, izlenebilir |
| `src/workflows/workflow-rules.controller.ts` | Controller | Guncellendi | Duplicate, run listesi ve run detayi endpoint'leri eklendi | Workflow run observability ihtiyaci | Yeni API yuzeyi acildi |
| `src/workflows/workflow-rules.service.ts` | Service | Guncellendi | `description`, duplicate, `listRuns`, `getRunById` eklendi | Workflow admin ekranlarini desteklemek | Workflow CRUD daha islevsel hale geldi |

## Auth modulu

| Dosya | Katman | Degisiklik tipi | Ne degisti? | Neden degisti? | Etkisi |
| --- | --- | --- | --- | --- | --- |
| `src/modules/auth/auth.controller.ts` | Controller | Guncellendi | `forgot-password`, `reset-password`, `me`, `me/profile`, `change-password`, `switch-company` endpoint'leri eklendi | Kullanici yasam dongusu akisini tamamlamak | Auth API ciddi sekilde buyudu |
| `src/modules/auth/auth.module.ts` | Module | Guncellendi | `CommunicationsModule` import edildi | Forgot password icin email gondermek | Auth artik communication bagimliligina sahip |
| `src/modules/auth/auth.service.ts` | Service | Guncellendi | Register/login mantigi yeniden yazildi; reset token, profile update, company switch, onboarding flag'leri eklendi | Dokumandaki auth + first login + multi-company ihtiyaci | En kritik davranis degisikliklerinden biri |
| `src/modules/auth/jwt.strategy.ts` | Strategy | Guncellendi | User status/membership dogrulamasi ve `lastActiveAt` update eklendi; payload companyId opsiyonel oldu | Security ve onboarding ihtiyaci | Token validate daha siki ve tenant-aware oldu |
| `src/modules/auth/dto/login.dto.ts` | DTO | Guncellendi | `companySlug` kaldirildi | Login sonrasi company secimi veya aktif company mantigina gecis | API contract kirici degisim |
| `src/modules/auth/dto/register.dto.ts` | DTO | Guncellendi | Company alanlari cikti, `firstName` ve `lastName` geldi | Register ile workspace create'i ayirmak | API contract kirici degisim |
| `src/modules/auth/dto/change-password.dto.ts` | DTO | Yeni | Current/new password payload'i eklendi | First login ve profile password degisimi | Yeni endpoint validation'i |
| `src/modules/auth/dto/forgot-password.dto.ts` | DTO | Yeni | Email payload'i eklendi | Forgot password endpoint'i | Yeni endpoint validation'i |
| `src/modules/auth/dto/reset-password.dto.ts` | DTO | Yeni | Token + password payload'i eklendi | Reset password endpoint'i | Yeni endpoint validation'i |
| `src/modules/auth/dto/switch-company.dto.ts` | DTO | Yeni | `companyId` payload'i eklendi | Multi-workspace kullanici gecisi | Yeni endpoint validation'i |
| `src/modules/auth/dto/update-profile.dto.ts` | DTO | Yeni | Profil alanlari eklendi | Complete profile akisi | Me/profile endpoint'i |
| `src/modules/auth/auth.controller.spec.ts` | Test | Guncellendi | `AuthService` mock provider eklendi | Controller testinin compile olmasi icin | Test yapisi yeni dependency ile uyumlandi |
| `src/modules/auth/auth.service.spec.ts` | Test | Guncellendi | Prisma, Jwt ve MessageService mock provider'lari eklendi | Service constructor'i genisledigi icin | Test compile uyumu saglandi |

## Onboarding modulu

| Dosya | Katman | Degisiklik tipi | Ne degisti? | Neden degisti? | Etkisi |
| --- | --- | --- | --- | --- | --- |
| `src/modules/onboarding/onboarding.module.ts` | Module | Yeni | Prisma, Tenant, Logging, RBAC, Auth bagimliliklariyla module eklendi | Workspace kurulum akisi ayri bounded context olsun diye | Onboarding route grubu olustu |
| `src/modules/onboarding/onboarding.controller.ts` | Controller | Yeni | `company`, `bootstrap`, `team-setup` endpoint'leri eklendi | Dokumandaki create company ve team setup ekranlari | Super admin onboarding API'si olustu |
| `src/modules/onboarding/onboarding.service.ts` | Service | Yeni | Company create, unique slug, default role bootstrap, toplu team create mantigi eklendi | Register sonrasi setup akislarini backend'e tasimak | Workspace baslangic akisi backend'de toplandi |
| `src/modules/onboarding/dto/create-company.dto.ts` | DTO | Yeni | Company create payload'i eklendi | Workspace setup formu | Validation girisi |
| `src/modules/onboarding/dto/team-setup.dto.ts` | DTO | Yeni | Bulk team setup payload'i eklendi | Super admin team setup ekranini desteklemek | Validation ve nested payload yapisi eklendi |

## System Administration modulu

| Dosya | Katman | Degisiklik tipi | Ne degisti? | Neden degisti? | Etkisi |
| --- | --- | --- | --- | --- | --- |
| `src/modules/system-admin/system-admin.module.ts` | Module | Yeni | Prisma, Tenant, Logging, RBAC bagimli module eklendi | Super admin alanlarini ayri module toplamak | Admin route alani olustu |
| `src/modules/system-admin/system-admin.controller.ts` | Controller | Yeni | User CRUD/status, role catalog/list/create/update/duplicate/delete ve audit log endpoint'leri eklendi | Dokumandaki system administration akislarini desteklemek | Geniş admin API'si eklendi |
| `src/modules/system-admin/system-admin.service.ts` | Service | Yeni | Kullanici ve rol yonetimi, permission catalog, audit log pagination mantigi eklendi | Super admin operasyonlarini backend'de toplamak | RBAC ve admin islemlerinin merkezi oldu |
| `src/modules/system-admin/dto/create-admin-user.dto.ts` | DTO | Yeni | Admin user create payload'i eklendi | User create/edit formu | Validation |
| `src/modules/system-admin/dto/update-admin-user.dto.ts` | DTO | Yeni | Admin user update payload'i eklendi | User edit akisi | Validation |
| `src/modules/system-admin/dto/update-admin-user-status.dto.ts` | DTO | Yeni | Status degisim payload'i eklendi | Disable/enable akisi | Validation |
| `src/modules/system-admin/dto/list-admin-users.dto.ts` | DTO | Yeni | User list filtreleri eklendi | Search/filter/pagination | Liste API'si genisledi |
| `src/modules/system-admin/dto/create-role.dto.ts` | DTO | Yeni | Role create payload'i eklendi | Role create ekrani | Validation |
| `src/modules/system-admin/dto/update-role.dto.ts` | DTO | Yeni | Role update payload'i eklendi | Role edit ekrani | Validation |
| `src/modules/system-admin/dto/duplicate-role.dto.ts` | DTO | Yeni | Role duplicate payload'i eklendi | Kopyalama akisi | Yeni endpoint validation'i |
| `src/modules/system-admin/dto/list-roles.dto.ts` | DTO | Yeni | Role list filtreleri eklendi | Search/pagination | Role list API'si |
| `src/modules/system-admin/dto/list-audit-logs.dto.ts` | DTO | Yeni | Audit log filtreleri eklendi | Admin audit ekranini desteklemek | Audit query contract'i olustu |

## People, notes ve tags alani

| Dosya | Katman | Degisiklik tipi | Ne degisti? | Neden degisti? | Etkisi |
| --- | --- | --- | --- | --- | --- |
| `src/modules/people/people.module.ts` | Module | Yeni | People modulu eklendi | Dokumandaki People ekrani icin ayri API | Customer modelinin "person" gorunumu olustu |
| `src/modules/people/people.controller.ts` | Controller | Yeni | List/create/get/overview/timeline/activity/update/archive endpoint'leri eklendi | People detail ve timeline akislarini desteklemek | Yeni CRM ana modul acildi |
| `src/modules/people/people.service.ts` | Service | Yeni | Customer type=person tabanli owner/tag/note/timeline/overview mantigi eklendi | Kisi odakli CRM deneyimi | Customer modelinin ikinci okuma modeli olustu |
| `src/modules/people/dto/create-person.dto.ts` | DTO | Yeni | Person create payload'i eklendi | Kisi create formu | Validation |
| `src/modules/people/dto/update-person.dto.ts` | DTO | Yeni | Person update payload'i eklendi | Kisi edit formu | Validation |
| `src/modules/people/dto/list-people.dto.ts` | DTO | Yeni | People list filtreleri eklendi | Search/filter/pagination | Listeleme kontrati |
| `src/modules/people/dto/create-person-activity.dto.ts` | DTO | Yeni | Manual activity/note log payload'i eklendi | Timeline'a note/call/meeting girisi | Activity endpoint'i |
| `src/modules/people/dto/list-person-timeline.dto.ts` | DTO | Yeni | Timeline type filtre payload'i eklendi | Timeline feed filtreleme | Timeline kontrati |
| `src/modules/notes/notes.module.ts` | Module | Yeni | Notes modulu eklendi | Entity bagli note CRUD icin | Bagimsiz note API'si olustu |
| `src/modules/notes/notes.controller.ts` | Controller | Yeni | Note CRUD endpoint'leri eklendi | Notes ekranini desteklemek | Entity timeline disinda da note kullanimi |
| `src/modules/notes/notes.service.ts` | Service | Yeni | Customer/deal/task bagli note CRUD ve entity dogrulama eklendi | Genel note katmani kurmak | Ortak note yönetimi |
| `src/modules/notes/dto/create-note.dto.ts` | DTO | Yeni | Note create payload'i eklendi | Note formu | Validation |
| `src/modules/notes/dto/update-note.dto.ts` | DTO | Yeni | Note update payload'i eklendi | Note edit | Validation |
| `src/modules/notes/dto/list-notes.dto.ts` | DTO | Yeni | Note list filtreleri eklendi | Entity note listeleme | Query contract'i |
| `src/modules/tags/tags.module.ts` | Module | Yeni | Tags modulu eklendi | Tag CRUD ihtiyaci | CRM etiketleme alani olustu |
| `src/modules/tags/tags.controller.ts` | Controller | Yeni | Tag CRUD endpoint'leri eklendi | Tag list/create/edit/delete ekranlari | Yeni API grubu |
| `src/modules/tags/tags.service.ts` | Service | Yeni | Company-scoped tag CRUD eklendi | People segmentation ve etiketleme | Tag yonetimi merkezi oldu |
| `src/modules/tags/dto/create-tag.dto.ts` | DTO | Yeni | Tag create payload'i eklendi | Tag formu | Validation |
| `src/modules/tags/dto/update-tag.dto.ts` | DTO | Yeni | Tag update payload'i eklendi | Tag edit | Validation |
| `src/modules/tags/dto/list-tags.dto.ts` | DTO | Yeni | Tag list filtreleri eklendi | Search/pagination | Query contract'i |

## Segments, campaigns ve dashboard

| Dosya | Katman | Degisiklik tipi | Ne degisti? | Neden degisti? | Etkisi |
| --- | --- | --- | --- | --- | --- |
| `src/modules/segments/segments.module.ts` | Module | Yeni | Segments modulu eklendi | Segment builder backend'i | Audience olusturma temeli kuruldu |
| `src/modules/segments/segments.controller.ts` | Controller | Yeni | CRUD, preview, members ve duplicate endpoint'leri eklendi | Segment ekranini desteklemek | Segment API'si olustu |
| `src/modules/segments/segments.service.ts` | Service | Yeni | Rule -> Prisma where map etme, preview count/sample, duplicate, soft delete eklendi | Segment kural mantigini server'a almak | Campaign audience veri kaynagi saglandi |
| `src/modules/segments/dto/create-segment.dto.ts` | DTO | Yeni | Segment create payload'i eklendi | Segment formu | Validation |
| `src/modules/segments/dto/update-segment.dto.ts` | DTO | Yeni | Segment update payload'i eklendi | Segment edit | Validation |
| `src/modules/segments/dto/list-segments.dto.ts` | DTO | Yeni | Segment list filtreleri eklendi | Search/pagination | Query contract'i |
| `src/modules/segments/dto/duplicate-segment.dto.ts` | DTO | Yeni | Segment duplicate payload'i eklendi | Kopyalama akisi | Endpoint validation'i |
| `src/modules/campaigns/campaigns.module.ts` | Module | Yeni | Campaign modulu ve scheduler provider'i eklendi | Campaign + schedule ihtiyaci | Messaging ile bagli yeni bounded context |
| `src/modules/campaigns/campaigns.controller.ts` | Controller | Yeni | CRUD, launch, cancel, duplicate endpoint'leri eklendi | Campaign wizard/detail akislarini desteklemek | Campaign API'si acildi |
| `src/modules/campaigns/campaigns.service.ts` | Service | Yeni | Audience validation, template kullanimi, sync launch, scheduled launch, stats guncelleme eklendi | Segment/manual kitleye mesaj gondermek | Campaign davranisi uygulamaya girdi |
| `src/modules/campaigns/campaign-scheduler.service.ts` | Scheduler | Yeni | Her dakika due scheduled campaign launch eder | Schedule adimini calistirmak | In-process cron davranisi eklendi |
| `src/modules/campaigns/dto/create-campaign.dto.ts` | DTO | Yeni | Campaign create payload'i eklendi | Campaign wizard | Validation |
| `src/modules/campaigns/dto/update-campaign.dto.ts` | DTO | Yeni | Campaign update payload'i eklendi | Campaign edit | Validation |
| `src/modules/campaigns/dto/list-campaigns.dto.ts` | DTO | Yeni | Campaign list filtreleri eklendi | Search/filter/pagination | Query contract'i |
| `src/modules/campaigns/dto/duplicate-campaign.dto.ts` | DTO | Yeni | Campaign duplicate payload'i eklendi | Duplicate akisi | Endpoint validation'i |
| `src/modules/dashboard/dashboard.module.ts` | Module | Yeni | Dashboard modulu eklendi | Role bazli dashboard ozetleri | Yeni summary endpoint |
| `src/modules/dashboard/dashboard.controller.ts` | Controller | Yeni | `GET /dashboard/summary` endpoint'i eklendi | UI dashboard ekranlari | Tek entry summary API'si |
| `src/modules/dashboard/dashboard.service.ts` | Service | Yeni | Super admin/manager/representative varyantli KPI derleme mantigi eklendi | Dokumandaki rol bazli dashboard'lari desteklemek | Summary response rol ismine gore farklilasiyor |

## Son degisiklik grubu

| Dosya | Katman | Degisiklik tipi | Ne degisti? | Neden degisti? | Etkisi |
| --- | --- | --- | --- | --- | --- |
| `src/templates/dto/create-template.dto.ts` | DTO | Guncellendi | `name` eklendi, `key` opsiyonel oldu | Template editor'u daha kullanilabilir yapmak | Template create contract'i degisti |
| `src/templates/templates.service.ts` | Service | Guncellendi | Otomatik key turetme ve `name` saklama eklendi | Template isimlendirme ihtiyaci | Template kayitlari zenginlesti |
| `src/workflows/dto/create-workflow-rule.dto.ts` | DTO | Guncellendi | `description` eklendi | Workflow metadata ihtiyaci | Contract genisledi |
| `src/workflows/dto/duplicate-workflow-rule.dto.ts` | DTO | Yeni | Duplicate payload'i eklendi | Workflow kopyalama | Yeni endpoint |
| `src/workflows/workflow-engine.service.ts` | Service | Guncellendi | WorkflowRun olusturma ve CommunicationRecord baglama eklendi | Gozlemlenebilir workflow execution | Runtime etkisi yuksek |
| `src/workflows/workflow-rules.controller.ts` | Controller | Guncellendi | Run list/detail ve duplicate endpoint'leri eklendi | Workflow management UI'yi desteklemek | Yeni route'lar |
| `src/workflows/workflow-rules.service.ts` | Service | Guncellendi | Description, duplicate, run sorgulari eklendi | Workflow admin akislarini tamamlamak | Workflow servis genisledi |

## Inventory sonucu

- Yeni moduller: `onboarding`, `system-admin`, `people`, `notes`, `tags`, `segments`, `campaigns`, `dashboard`
- En buyuk davranis degisikligi: `auth`, `schema`, `workflow-engine`, `message.service`
- En buyuk contract degisikligi: `POST /auth/register`, `POST /auth/login`, template create payload'i
- Eksik kalan kritik artefact: bu schema degisikliklerine karsilik gelen yeni Prisma migration dosyasi
