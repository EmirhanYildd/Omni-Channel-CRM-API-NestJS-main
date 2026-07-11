# Change Audit - Open Questions and Risks

Bu dokuman, degisiklik setinde eksik, belirsiz veya production'da sorun yaratabilecek alanlari toplar.

## 1. Yeni schema icin migration dosyasi yok

Durum:

- `prisma/schema.prisma` ciddi sekilde genislemis
- ama `prisma/migrations` altinda buna karsilik gelen yeni migration yok

Risk:

- yeni kod eski DB ile uyusmaz
- deploy sirasinda runtime exception uretir
- seed/test ortaminda drift cikar

Durum degerlendirmesi:

- confirmed

## 2. `scopePolicy` saklaniyor ama enforcement yok

Durum:

- `Role.scopePolicy` schema'da var
- permission katalogunda `own/team/all` semantics var
- ama `PermissionsGuard` sadece permission key kontrol ediyor
- service query'leri `scopePolicy`'ye gore filtrelemiyor

Risk:

- role UI'da veya role datasinda scope ayarlari varmis gibi gorunur
- ama runtime'da herkes company icindeki tum kayitlari gorebilir

Durum degerlendirmesi:

- confirmed

## 3. `CustomersService` ile `PeopleService` arasinda domain cakismasi var

Durum:

- mevcut `customers` modulu generic customer CRUD yapiyor
- yeni `people` modulu ayni `Customer` tablosunun `type = person` projection'i gibi calisiyor

Risk:

- ayni business kavram iki farkli API uzerinden farkli yan etkilerle olusabilir
- `CustomersService.create` workflow event publish ediyor
- `PeopleService.create` publish etmiyor
- soft delete / status mantigi iki tarafta farkli

Durum degerlendirmesi:

- confirmed

## 4. Temp password ve debug reset token veri sizdirma riski tasiyor

Durum:

- onboarding/system-admin user create response'lari temp password donuyor
- forgot-password non-production ortamda `debugResetToken` donuyor

Risk:

- staging veya yanlis config'li production ortaminda hassas veri loglara duser
- istemci tarafinda gereksiz saklanabilir

Durum degerlendirmesi:

- confirmed

## 5. Campaign launch sync ve serial

Durum:

- `CampaignsService.launchInternal` recipient'leri tek tek donup `sendManual` cagiriyor
- queue, batch veya worker yok

Risk:

- buyuk kampanyalarda HTTP timeout
- cron icinde uzun sureli is
- provider rate limit sorunlari
- process restart'indan etkilenme

Durum degerlendirmesi:

- confirmed

## 6. Workflow hatasi sonraki rule'lari durdurabilir

Durum:

- `WorkflowEngineService.runRules` icinde rule fail ederse catch sonrasi hata tekrar firlatiliyor

Risk:

- ayni event icindeki bir bozuk rule, sonraki saglikli rule'larin calismasini engelleyebilir

Durum degerlendirmesi:

- confirmed

## 7. Dashboard varyanti hard-coded role isimlerine bagli

Durum:

- `DashboardService` role name'e bakiyor:
  - `Super Admin`
  - `Manager`
  - digeri -> `representative`

Risk:

- custom role isimleri olusturulursa dashboard varyanti beklenenden farkli secilebilir

Durum degerlendirmesi:

- confirmed

## 8. Workflow coverage dokumanin gerisinde

Durum:

- dokumanda workflow action olarak task create, tag add, baska trigger'lar da var
- kodda action olarak sadece `sendMessage` destekleniyor

Risk:

- frontend veya urun beklentisi kod kapsaminin uzerine cikarsa sahada tutarsizlik olusur

Durum degerlendirmesi:

- confirmed

## 9. Segment rule semantigi sinirli

Durum:

- segment rule mapping sadece belirli field/operator kombinasyonlarini biliyor
- OR/complex nested logic yok

Risk:

- UI daha zengin builder sunarsa backend desteklemez
- rule JSON'i saklansa bile query'ye cevrilemeyebilir

Durum degerlendirmesi:

- confirmed

## 10. Validation derinligi alanlar arasinda tutarsiz

Durum:

- email/uuid/enum validation iyi
- phone, title, department, note/content uzunlugu, campaign body buyuklugu, manual audience size gibi alanlarda validation minimum seviyede

Risk:

- kirli veri birikebilir
- provider limitleri gecilebilir
- UI tarafinda beklenmeyen kirilimlar olabilir

Durum degerlendirmesi:

- confirmed

## 11. Audit coverage tutarli degil

Durum:

- customers/deals/tasks audit yaziyor
- people/segments/campaigns/tags/notes/auth/onboarding cogu yerde audit yok

Risk:

- admin ve operasyonel inceleme eksik kalir
- geriye donuk iz surmek zorlasir

Durum degerlendirmesi:

- confirmed

## 12. Cron tabanli scheduler'lar multi-instance production icin riskli

Durum:

- workflow overdue job ve campaign scheduler process ici `node-cron` ile calisiyor

Risk:

- birden fazla instance ayni campaign'i veya ayni overdue task'i paralel isleyebilir
- duplicate send riski dogar

Durum degerlendirmesi:

- confirmed

## 13. Idempotency yok

Durum:

- campaign launch
- workflow execution
- send operations

icin idempotency key veya dedupe mekanizmasi yok

Risk:

- retry veya duplicate request ile ayni operasyon birden fazla kez calisabilir

Durum degerlendirmesi:

- confirmed

## 14. `User.email` global unique karari business acisindan tartisilabilir

Durum:

- eski model ayni email'i farkli active company kombinasyonlarinda tasiyabiliyordu
- yeni model bunu kapatiyor

Risk:

- B2B senaryoda ayni email ile farkli tenant bagimliligi isteniyorsa onboarding/admin akislari kisitlanir

Durum degerlendirmesi:

- confirmed teknik degisiklik, business olarak acik soru

## 15. Template/channel enum kaynaklari duplike

Durum:

- `send.dto.ts` ve `test-send.dto.ts` icinde ayni `CommunicationChannel` enum'u tekrarli
- templates ve workflow bazi yerlerde `test-send.dto` enum'unu import ediyor

Risk:

- ileride enum genislerse uyumsuzluk cikar
- kavramsal kirlilik yaratir

Durum degerlendirmesi:

- confirmed

## 16. `PeopleService` ile `CustomersService` event davranislari farkli

Durum:

- customer create workflow event publish ediyor
- person create etmiyor

Risk:

- "lead/person olustu" beklentisi bazen workflow tetikler, bazen tetiklemez

Durum degerlendirmesi:

- confirmed

## 17. Bulk user create mantigi iki yerde tekrar ediyor

Durum:

- `OnboardingService.createTeamUser`
- `SystemAdminService.createUser`

benzer is akislarini farkli yerlerde tutuyor

Risk:

- bug fix veya policy degisikligi iki yere birden uygulanmazsa drift olusur

Durum degerlendirmesi:

- confirmed

## 18. Test coverage davranissal olarak zayif

Durum:

- degisen testler yalnizca provider compile uyumu seviyesinde
- yeni auth, onboarding, system-admin, people, campaigns, workflow davranislari icin anlamli test yok

Risk:

- refactor sirasinda regressions fark edilmez

Durum degerlendirmesi:

- confirmed

## 19. `Campaign.update` ve benzeri method'larda clear/unset semantigi net degil

Durum:

- bazi alanlar `undefined` ile guncelleniyor
- bu da "alani oldugu gibi birak" anlamina geliyor
- manuel audience'tan segment audience'a veya tersine geciste bazi relation alanlari beklenmedik sekilde kalabilir

Risk:

- campaign kaydi stale veri tasiyabilir

Durum degerlendirmesi:

- inferred, kod akisi buna izin verebilir

## 20. Response payload'lari giderek buyuyor

Durum:

- auth me
- dashboard summary
- people timeline
- campaign detail
- workflow run detail

endpoint'leri ciddi miktarda nested data donuyor

Risk:

- frontend tarafinda gereksiz yuk
- pagination veya lazy loading ihtiyaci

Durum degerlendirmesi:

- confirmed

## En kritik test ihtiyaci olan alanlar

1. `AuthService.register/login/forgot/reset/switchCompany`
2. `OnboardingService.createCompany/teamSetup`
3. `SystemAdminService.createUser/updateRole/deleteRole`
4. `PeopleService.create/update/getTimeline`
5. `SegmentsService.previewMembers`
6. `CampaignsService.launchInternal`
7. `WorkflowEngineService.runRules`
8. `MessageService.sendManual`

## Production'da en kolay problem cikarabilecek senaryolar

1. Migration uygulanmadan deploy
2. Scope policy var sanilip data scope kontrol edilmemesi
3. Buyuk recipient listeli campaign launch
4. Multi-instance ortamda cron duplicate calismasi
5. Temp password veya debug token'in loglara dusmesi
6. Person create ile customer create arasindaki davranis farki
7. Workflow'da tek rule hatasinin tum event akislarini kesmesi

## Sonuc

Bu degisiklik paketi urun kapsamini buyutuyor, ama ayni anda yeni operational risk'ler de ekliyor. En kritik uc konu:

1. schema-migration drift
2. scope enforcement eksigi
3. queue/idempotency olmadan senkron automation kullanimi
