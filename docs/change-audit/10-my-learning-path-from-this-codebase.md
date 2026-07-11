# Change Audit - My Learning Path From This Codebase

Bu dokumanin amaci, bu kod tabanini gercekten devralacak birisinin hangi sirayla neyi incelemesi gerektigini adim adim gostermektir.

## 1. Once global omurgayi oku

Okunacak dosyalar:

- `src/main.ts`
- `src/app.module.ts`
- `src/common/interceptors/response-transform.interceptor.ts`
- `src/common/filters/all-exceptions.filter.ts`
- `src/common/http/api-response.ts`

Hedef:

- response formati nasil standardize ediliyor
- hata formati nasil cikiyor
- hangi moduller uygulamaya bagli

## 2. Request context ve tenant mantigini anla

Okunacak dosyalar:

- `src/common/logger/request-context.service.ts`
- `src/common/logger/request-id.middleware.ts`
- `src/common/logger/request-meta.middleware.ts`
- `src/common/guards/jwt-auth.guard.ts`
- `src/common/guards/tenant-context.guard.ts`
- `src/common/tenant/tenant-resolver.service.ts`
- `src/common/guards/permissions.guard.ts`
- `src/common/decorators/current-user.decorator.ts`
- `src/common/decorators/permissions.decorator.ts`

Hedef:

- `userId`, `companyId`, `requestId` runtime'da nasil tasiniyor
- permission ve tenant kontrolu tam olarak ne zaman calisiyor

Bu adimi atlamadan business servislerine gecme.

## 3. Prisma schema'yi tam oku

Okunacak dosya:

- `prisma/schema.prisma`

Odak noktasi:

- `User`, `Company`, `UserCompany`
- `Role`, `Permission`, `UserRole`, `RolePermission`
- `Customer`, `Deal`, `Task`, `Note`, `Tag`
- `CommunicationRecord`, `CommunicationTemplate`
- `WorkflowRule`, `WorkflowRun`
- `Segment`, `Campaign`
- `PasswordResetToken`

Hedef:

- sistemin gercek domain modeli ne
- hangi tablo hangi ekrani destekliyor
- hangi relation sadece gelecege hazirlik, hangisi aktif kullaniliyor

## 4. Auth akisini trace et

Okunacak dosyalar:

- `src/modules/auth/auth.controller.ts`
- `src/modules/auth/auth.service.ts`
- `src/modules/auth/jwt.strategy.ts`
- `src/common/security/password-policy.ts`
- `src/common/security/token.util.ts`

Postman ile denenecek endpoint'ler:

1. `POST /auth/register`
2. `POST /auth/login`
3. `POST /auth/forgot-password`
4. `POST /auth/reset-password`
5. `GET /auth/me`
6. `PATCH /auth/me/profile`
7. `POST /auth/change-password`
8. `POST /auth/switch-company`

Hedef:

- auth contract'i eski halden nasil farkli
- onboarding flag'leri nasil donuyor
- company'siz token mantigi nasil calisiyor

## 5. Onboarding ve RBAC bootstrap'i anla

Okunacak dosyalar:

- `src/modules/onboarding/onboarding.service.ts`
- `src/common/rbac/permission-catalog.ts`
- `src/common/rbac/default-role-presets.ts`
- `src/common/rbac/rbac-provisioning.service.ts`
- `src/common/rbac/rbac.module.ts`

Postman ile denenecek endpoint'ler:

1. `POST /onboarding/company`
2. `GET /onboarding/bootstrap`
3. `POST /onboarding/team-setup`

Hedef:

- company olusunca neler bootstrap ediliyor
- role / permission zinciri nasil kuruluyor
- temp password ve first-login davranisi nasil basliyor

## 6. System administration katmanini incele

Okunacak dosyalar:

- `src/modules/system-admin/system-admin.controller.ts`
- `src/modules/system-admin/system-admin.service.ts`
- tum `src/modules/system-admin/dto/*`

Postman ile denenecek endpoint'ler:

1. `GET /system-admin/users`
2. `POST /system-admin/users`
3. `PATCH /system-admin/users/:id`
4. `GET /system-admin/roles`
5. `POST /system-admin/roles`
6. `PATCH /system-admin/roles/:id`
7. `GET /system-admin/audit-logs`

Hedef:

- admin panelinin backend karsiligi nasil kurulmus
- role CRUD ile permission katalogu nasil baglaniyor
- hangi alanlar sistem role, hangileri custom role

## 7. People alanini Customers modulu ile birlikte oku

Okunacak dosyalar:

- `src/modules/people/people.service.ts`
- `src/modules/people/people.controller.ts`
- `src/modules/customers/customers.service.ts`
- `src/modules/notes/notes.service.ts`
- `src/modules/tags/tags.service.ts`

Postman ile denenecek endpoint'ler:

1. `POST /people`
2. `GET /people`
3. `GET /people/:id/overview`
4. `GET /people/:id/timeline`
5. `POST /people/:id/activities`
6. `POST /notes`
7. `POST /tags`

Hedef:

- `Customer` ile `Person` kavrami nasil ust uste biniyor
- timeline hangi veri kaynaklarini birlestiriyor
- owner/tag/note akislarinin etkisi ne

## 8. Deals, tasks ve event zincirini incele

Okunacak dosyalar:

- `src/modules/deals/deals.service.ts`
- `src/modules/tasks/tasks.service.ts`
- `src/common/events/event-bus.service.ts`
- `src/common/events/domain-events.ts`
- `src/common/audit/audit.service.ts`

Trace edilecek akislar:

1. `POST /customers`
2. `PATCH /deals/:id/stage`
3. `POST /tasks`
4. `PATCH /tasks/:id/status`

Hedef:

- hangi domain event nerede publish ediliyor
- audit nerede yaziliyor
- workflow tetikleyicileri eski modullerle nasil konusuyor

## 9. Workflow motorunu oku

Okunacak dosyalar:

- `src/workflows/workflow-rules.service.ts`
- `src/workflows/workflow-rules.controller.ts`
- `src/workflows/workflow-engine.service.ts`
- `src/workflows/evaluator/condition-evaluator.service.ts`
- `src/workflows/jobs/task-overdue.job.ts`

Postman ile denenecek endpoint'ler:

1. `POST /workflow-rules`
2. `GET /workflow-rules`
3. `POST /workflow-rules/:id/duplicate`
4. `GET /workflow-rules/:id/runs`
5. `GET /workflow-rules/runs/:runId`

Hedef:

- workflow kurali nasil saklaniyor
- event -> run -> communication zinciri nasil calisiyor
- evaluator hangi condition semantigini destekliyor

## 10. Communications ve templates katmanini incele

Okunacak dosyalar:

- `src/communications/message.service.ts`
- `src/communications/communications.module.ts`
- `src/templates/templates.service.ts`
- `src/templates/dto/create-template.dto.ts`

Postman ile denenecek endpoint'ler:

1. `POST /templates`
2. `POST /communications/send`
3. workflow veya campaign launch sonrasi `GET /communications`

Hedef:

- communication record nasil olusuyor
- template name/key mantigi nasil calisiyor
- trigger source / template / campaign / workflow relation'lari nasil baglaniyor

## 11. Segments ve campaigns'i birlikte incele

Okunacak dosyalar:

- `src/modules/segments/segments.service.ts`
- `src/modules/campaigns/campaigns.service.ts`
- `src/modules/campaigns/campaign-scheduler.service.ts`

Postman ile denenecek endpoint'ler:

1. `POST /segments`
2. `POST /segments/preview`
3. `POST /campaigns`
4. `POST /campaigns/:id/launch`
5. scheduled campaign senaryosu

Hedef:

- segment rule -> Prisma where cevirisi
- campaign audience resolution
- sync send ile scheduled send farki

## 12. Dashboard'u en son oku

Okunacak dosyalar:

- `src/modules/dashboard/dashboard.service.ts`
- `src/modules/dashboard/dashboard.controller.ts`

Hedef:

- sistemde hangi aggregate query'lerin kullanildigini gormek
- role isimlerinin nasil davranisa donustugunu anlamak

Dashboard, diger domainleri bilmeden tek basina iyi anlasilmaz.

## 13. Sonra riskli alanlara geri don

Ozellikle tekrar bakilacak dosyalar:

- `prisma/schema.prisma`
- `src/modules/auth/auth.service.ts`
- `src/modules/system-admin/system-admin.service.ts`
- `src/modules/people/people.service.ts`
- `src/modules/campaigns/campaigns.service.ts`
- `src/workflows/workflow-engine.service.ts`
- `src/communications/message.service.ts`

Hedef:

- duplicate logic
- migration ihtiyaci
- scope enforcement eksigi
- sync automation riskleri

## 14. DB relation'larini elle incele

Bakilacak eksenler:

1. `User` -> `UserCompany` -> `Company`
2. `User` -> `UserRole` -> `Role` -> `RolePermission` -> `Permission`
3. `Customer` -> `CustomerTag` -> `Tag`
4. `Campaign` -> `CommunicationRecord`
5. `WorkflowRule` -> `WorkflowRun` -> `CommunicationRecord`
6. `User` -> `PasswordResetToken`

Hedef:

- hangi ekran hangi tablodan besleniyor
- hangi relation raporlama ve timeline icin kritik

## 15. Ogrenme sirasinin ideal uygulama plani

Pratik sira su:

1. Global altyapi
2. Tenant + permission
3. Schema
4. Auth
5. Onboarding + RBAC
6. System admin
7. People + notes + tags
8. Deals + tasks + events
9. Workflows
10. Communications + templates
11. Segments + campaigns
12. Dashboard
13. Riskli alanlar

## Son hedef

Bu sirayi izlersen su uc seviyede hakimiyet kazanirsin:

1. request nasil ilerliyor
2. veri modeli neyi tasiyor
3. hangi degisiklik hangi yan etkileri dogurur

Bu uc seviye hakimiyet olmadan bu kod tabanina guvenli sekilde yeni feature eklemek zor olur.
