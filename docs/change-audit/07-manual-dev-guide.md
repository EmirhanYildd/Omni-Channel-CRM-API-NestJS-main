# Change Audit - Manual Development Guide

Bu dokuman, bu kod tabanini bundan sonra elle gelistirecek birisi icin pratik bir "gelistirici el kitabi"dir.

## Bu projede yeni feature eklerken hangi pattern'i izlemeliyim?

Mevcut kodun baskin pattern'i su:

1. `module` ac
2. `controller` ile HTTP surface tanimla
3. `dto` ile request contract'ini ve primitive validation'i yaz
4. `service` icinde business logic + Prisma cagrilarini topla
5. gerekiyorsa:
   - `AuditService`
   - `EventBus`
   - `MessageService`
   - `RequestContextService`
   kullan
6. schema gerekiyorsa `prisma/schema.prisma` guncelle
7. seed'i senkron tut
8. migration uret

Bu projede ayri repository sinifi yok. Data access dogrudan service icinde.

## Yeni module nasil eklenmeli?

Bugunku module deseni su:

```ts
@Module({
  imports: [PrismaModule, TenantModule, LoggingModule, RbacModule],
  controllers: [XController],
  providers: [XService],
  exports: [XService],
})
export class XModule {}
```

Pratik kural:

- tenant-aware CRUD ise `PrismaModule + TenantModule + LoggingModule` neredeyse standart
- permission gerekecekse `RbacModule` veya en azindan guard kullanimi gerekir
- external communication varsa `CommunicationsModule`
- event publish/subscriber gerekiyorsa `EventsModule`

## DTO / validation nasil yazilmali?

Mevcut kod iki seviyeli validation kullaniyor:

### DTO seviyesi

Burada sadece syntactic validation var:

- `@IsEmail`
- `@IsUUID`
- `@IsEnum`
- `@IsString`
- `@IsOptional`
- `@ValidateNested`

### Service seviyesi

Burada semantic/business validation var:

- role ayni company'de mi
- owner ayni workspace'te mi
- customer/tag/template secimi gecerli mi
- password policy geciyor mu

Kural:

- "veri tipi / sekli" DTO'da
- "is anlami / veri butunlugu" service'te

## Service logic nereye kadar konmali?

Mevcut projede service katmani oldukca kalin. Sunlar service'te:

- validation'in ikinci seviyesi
- Prisma query'leri
- transaction acma
- event publish etme
- audit yazma
- communication tetikleme
- response shaping

Bu projede su anki stile gore business logic'i service'ten ayri bir use-case katmanina bolme zorunlulugu yok. Ama su sinyaller gelirse ayrim dusun:

- ayni mantik iki farkli service'te tekrar ediyorsa
- tek method 150+ satir olup birden fazla concern tasiyorsa
- ayni transaction orkestrasyonu birkac modulde tekrarlaniyorsa

## Repository / data access mantigi nasil ayrilmali?

Bugun ayrik repository katmani yok. Yani "mevcut kurala gore" Prisma cagrilarini service'te tutman beklenir.

Ama elle gelistirirken su sinirlari koru:

- basit CRUD query -> service icinde kalabilir
- tekrarli include/select bloklari -> private helper yap
- birden fazla service'te tekrar eden Prisma pattern'i -> ortak helper veya repository adayi

Ozellikle aday alanlar:

- role/user bootstrap mantigi
- segment rule -> Prisma where mapping
- campaign audience resolution
- person/customer projection

## Auth / authorization eklerken nelere dikkat edilmeli?

### Auth

Bu projede auth sadece token kontrolu degil. Su flag'ler ve alanlar tasiyici rol oynuyor:

- `activeCompanyId`
- `firstLoginRequired`
- `profileCompletedAt`
- `status`
- `disabledAt`

Yeni auth davranisi eklerken:

- `AuthService`
- `JwtStrategy`
- `CurrentUserPayload`
- gerekirse `schema.prisma`

birlikte dusunulmeli.

### Authorization

Endpoint eklerken tipik pattern:

```ts
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantContextGuard, PermissionsGuard)
@Permissions('module:action')
```

Kritik nokta:

- sadece permission eklemek yetmez
- service query'sinin de `companyId` ile scope edilmesi gerekir

Ve daha kritik nokta:

- `scopePolicy` DB'de saklaniyor
- ama query kisitlamasi olarak uygulanmiyor

Yani su anki kodda "own/team/all" davranisini yeni gelistirmede senin elle uygulaman gerekir.

## Workflow degisirse hangi katmanlar guncellenmeli?

Workflow degisikligi genelde tek dosyada bitmez. Asagidaki katmanlar kontrol edilmeli:

1. `prisma/schema.prisma`
2. workflow DTO'lari
3. `workflow-rules.service.ts`
4. `workflow-engine.service.ts`
5. gerekirse `ConditionEvaluatorService`
6. tetikleyici domain service:
   - `CustomersService`
   - `DealsService`
   - `TasksService`
7. communication veya note/task/tag gibi action hedef servisleri

Ornek:

- yeni workflow trigger eklersen
  - enum
  - event type
  - event publish noktasi
  - engine subscription
  - create/update DTO
  guncellenir

## Hangi dosyalari yanlislikla bozma riski daha yuksek?

En riskli dosyalar:

- `prisma/schema.prisma`
- `src/modules/auth/auth.service.ts`
- `src/modules/auth/jwt.strategy.ts`
- `src/common/guards/tenant-context.guard.ts`
- `src/common/guards/permissions.guard.ts`
- `src/common/rbac/rbac-provisioning.service.ts`
- `src/modules/system-admin/system-admin.service.ts`
- `src/modules/people/people.service.ts`
- `src/modules/campaigns/campaigns.service.ts`
- `src/workflows/workflow-engine.service.ts`
- `src/communications/message.service.ts`

Sebep:

- bunlar birden fazla akisin kesistigi dosyalar
- bir degisiklik birden cok modulun davranisini etkiler

## Bu projede kod yazarken uyulmasi gereken mevcut kurallar neler?

### 1. Company scope her query'de dusunulmeli

Yeni service methodu yazarken ilk soru su olmalı:

- bu islem company-scoped mi

Buyuk ihtimalle evet.

O halde:

- `const companyId = this.ctx.getCompanyId()`
- yoksa hata
- Prisma where icine companyId koy

### 2. Response standardini bozma

Controller'da manuel response sekillendirme yazma. Global interceptor zaten response'u sarıyor.

### 3. Hata standardini bozma

Raw error firlatma yerine Nest exception'lari kullan:

- `BadRequestException`
- `NotFoundException`
- `ConflictException`
- `UnauthorizedException`
- `ForbiddenException`

Global filter bunlari standardize ediyor.

### 4. Soft delete desenini koru

Projede bircok model fiziksel delete yerine:

- `deletedAt`
- bazen ek olarak `status`

kullaniyor. Yeni entity eklerken ayni deseni dusun.

### 5. Audit ihtiyacini atlama

Core entity degisikligi yapildiginda su soruyu sor:

- bu islem audit'e dusmeli mi

Bugunku kodda customers/deals/tasks audit yaziyor; yeni moduller her zaman yazmiyor. Yeni production davranis eklerken audit stratejisini bilincli sec.

### 6. Seed ve schema senkronunu koru

Schema degisirse:

- `seed-data.ts`
- gerekli ise test fixture'lari

de guncellenmeli.

### 7. DTO ve service validation'i ayir

DTO'ya business kuralini yigmak mevcut stile ters. Service'te kalmali.

### 8. RequestContext uzerinden calis

User/company/request metadata'yi method parametresiyle her yere tasima. Mevcut stil:

- `RequestContextService`
- `CurrentUser` decorator

uzerinden ilerliyor.

## Naming ve folder structure

Mevcut naming deseni:

- module klasoru: kebab-case veya plain plural
- dosya: `x.controller.ts`, `x.service.ts`, `x.module.ts`
- DTO: `create-x.dto.ts`, `update-x.dto.ts`, `list-x.dto.ts`, `duplicate-x.dto.ts`

Bu deseni korumak repo icinde gezinmeyi kolaylastirir.

## Error handling standardi

Su pattern'i koru:

- once context yoksa `BadRequestException`
- kayit yoksa `NotFoundException`
- business rule ihlali varsa `BadRequestException` veya `ConflictException`
- auth sorunu varsa `UnauthorizedException`
- permission sorunu guard tarafinda `ForbiddenException`

Prisma unique/not found hatalarini service'te manuel yakalamak zorunda degilsin; global filter temel map'lemeyi yapiyor.

## Transaction yonetimi

Transaction kullanman gereken tipik durumlar:

- birden fazla tablo birlikte degisecekse
- create + relation create zinciri varsa
- token rotation veya bootstrap gibi "hep ya hic" kurali varsa

Mevcut ornekler:

- onboarding company create
- auth reset password
- people create
- admin user create/update

## Log standardi

Mevcut logging standardi uc parcali:

1. HTTP middleware loglari
2. request context metadata
3. bazi servislerde `console.log` tabanli operasyon loglari

Ozellikle workflow ve cron tarafinda hala `console.log` kullaniliyor. Yeni is yazarken tercihen bu ikiligin farkinda ol:

- app logger daha standard
- console log ise mevcut koddaki gecis donemi izi

## Test yazarken neye dikkat edilmeli?

Su anki test coverage dusuk. Yeni gelistirme yaparken:

- en azindan constructor/compile testi degil, davranis testi eklemeye calis
- auth, onboarding, campaigns, workflows ve people icin unit test eksigi var
- DB davranisi varsa e2e veya integration test dusun

## Son tavsiye

Bu kod tabani su an "tek tip basit CRUD" degil. Bir endpoint eklediginde asagidaki checklist'i otomatik dusun:

1. DTO gerekiyor mu?
2. permission key ne olacak?
3. company scope nasil uygulanacak?
4. audit gerekli mi?
5. event publish edilmeli mi?
6. communication/workflow/campaign yan etkisi var mi?
7. schema degisiyor mu?
8. seed/migration/test guncellenmeli mi?

Bu sekiz soru, elle gelistirme yaparken mevcut mimariyle uyumlu kalmanin en hizli yoludur.
