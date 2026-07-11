# Takim Icin Kurulum Rehberi

Bu rehber, bu projeyi ilk kez indirecek ve calistiracak kisi icin yazildi.
Bilginiz az olsa da adim adim ilerlerseniz proje ayaga kalkar.

Bu repoda iki uygulama var:

- backend: NestJS API
- frontend: React + Vite arayuzu

Ikisini birlikte calistiracagiz.

## 1. Gerekli programlar

Bilgisayarinizda su programlar kurulu olmali:

- Git
- Node.js LTS
- PostgreSQL
- tercihen VS Code

Kontrol etmek icin PowerShell acip sunlari yazabilirsiniz:

```powershell
git --version
node --version
npm --version
psql --version
```

Bir komut calismiyorsa o program kurulu degildir veya terminal yeniden acilmamistir.

## 2. Projeyi bilgisayara indirme

1. GitHub'da repoyu acin.
2. `Code` butonuna basin.
3. HTTPS linkini kopyalayin.
4. Bilgisayarinizda projeyi koymak istediginiz klasore gidin.
5. O klasorde PowerShell acin.
6. Su komutu calistirin:

```powershell
git clone https://github.com/berkanirez/Omni-Channel-CRM-API-NestJS.git
```

7. Sonra proje klasorune girin:

```powershell
cd Omni-Channel-CRM-API-NestJS
```

## 3. Backend icin `.env` dosyasini hazirlama

Bu proje gizli ayarlari `.env` dosyasindan okur.
Repoda ornek dosya var, onu kopyalayacagiz.

```powershell
Copy-Item .env.example .env
```

Bu komuttan sonra proje kokunde `.env` dosyasi olusur.

### `.env` icinde kontrol edilmesi gereken en onemli satir

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/omni_crm?schema=public
```

Bu satirin anlami:

- kullanici adi: `postgres`
- sifre: `postgres`
- sunucu: `localhost`
- port: `5432`
- veritabani adi: `omni_crm`

Eger sizin PostgreSQL sifreniz farkliysa sadece bu satiri duzenleyin.
Ornek:

```env
DATABASE_URL=postgresql://postgres:BENIM_SIFREM@localhost:5432/omni_crm?schema=public
```

Asagidaki satirlar gelistirme icin yeterli:

```env
JWT_SECRET=change_me
FRONTEND_ORIGIN=http://localhost:5173
COMMUNICATIONS_MODE=demo
COMMUNICATIONS_ALLOW_FAKE_FALLBACK=true
```

Not:
`RESEND`, `TWILIO` ve `FIREBASE` alanlari bos kalsa da gelistirme ortaminda temel akista problem cikarmamasi gerekir cunku proje `demo` modunda calisiyor.

## 4. Frontend icin `.env` dosyasini hazirlama

Frontend tarafinda da ayar dosyasi gerekir.

```powershell
Copy-Item frontend/.env.example frontend/.env
```

Icinde sunlar olacak:

```env
VITE_API_URL=http://localhost:3000
VITE_APP_NAME=Omni CRM
```

Genelde bunlari degistirmeniz gerekmez.

## 5. Paketleri kurma

Projenin backend ve frontend bagimliliklari ayridir. Ikisini de kurun.

Ilk once backend:

```powershell
npm install
```

Sonra frontend:

```powershell
npm run frontend:install
```

Bu adim biraz surebilir.

## 6. PostgreSQL veritabanini hazirlama

Bu proje PostgreSQL kullanir.
Bilgisayarinizda PostgreSQL kurulu ve calisiyor olmali.

Olusturmaniz gereken veritabani adi:

```text
omni_crm
```

Eger `psql` komutu calisiyorsa su sekilde olusturabilirsiniz:

```powershell
psql -U postgres
```

Ardindan acilan ekranda:

```sql
CREATE DATABASE omni_crm;
```

Sonra cikmak icin:

```sql
\q
```

Eger `psql` size zor geliyorsa `pgAdmin` icinden de yeni bir database olusturabilirsiniz.
Database adini yine `omni_crm` yapin.

Eger PostgreSQL sifreniz `postgres` degilse sorun degil.
Sadece `.env` icindeki `DATABASE_URL` satirinda kendi sifrenizi yazin.

## 7. Veritabani tablolarini olusturma

Repo icinde Prisma migration dosyalari var.
Bunlari veritabanina uygulamaniz gerekir.

Proje klasorunde sunu calistirin:

```powershell
npx prisma migrate dev
```

Bu islem tamamlaninca veritabani tablolari olusur.

## 8. Ornek verileri yukleme

Uygulama ilk acildiginda iceride veri ve kullanici olmasi icin seed calistirin:

```powershell
npx prisma db seed
```

Bu adim sonunda test hesaplari olusur.

## 9. Projeyi calistirma

Bu repo tek komutla backend ve frontend'i birlikte baslatabiliyor.

```powershell
npm run dev
```

Bu komut iki sey acar:

- backend: `http://localhost:3000`
- frontend: `http://localhost:5173`

Ayrica backend API dokumani burada acilir:

- Swagger: `http://localhost:3000/docs`

Projeyi durdurmak icin terminalde `Ctrl + C` yapin.

## 10. Giris bilgileri

Seed tamamlandiysa su kullanici ile giris yapabilirsiniz:

```text
E-posta: admin@acme.com
Sifre: Pass123!
```

Alternatif hesaplar:

- `manager@acme.com`
- `member@acme.com`
- `admin@beta.com`

Bu hesaplarin sifresi de aynidir:

```text
Pass123!
```

## 11. Her gun nasil calisacaksiniz

Projeyi ilk kurduktan sonra her gun tipik akisin boyle olabilir:

1. Proje klasorunde terminal ac.
2. Son degisiklikleri cek:

```powershell
git checkout main
git pull origin main
```

3. Eger yeni paket geldiyse tekrar kur:

```powershell
npm install
npm run frontend:install
```

4. Eger yeni migration geldiyse veritabanina uygula:

```powershell
npx prisma migrate dev
```

5. Projeyi baslat:

```powershell
npm run dev
```

## 12. Kod yazarken temel Git akisi

Direkt `main` uzerinde yazmak yerine kendi branch'inizde calisin.

Ornek:

```powershell
git checkout -b feat/frontend-login
```

Degisiklik bitince:

```powershell
git add .
git commit -m "feat: login ekranini guncelle"
git push -u origin feat/frontend-login
```

Sonra GitHub uzerinden Pull Request acin.

## 13. Sik gorulen hatalar

### `npm` veya `node` komutu calismiyor

Node.js kurulu degildir veya terminal yeniden acilmamistir.
Node.js kurup PowerShell'i kapatip yeniden acin.

### `git` komutu calismiyor

Git kurulu degildir.
Git'i kurup terminali yeniden acin.

### Veritabanina baglanamiyor

Muhtemel sebepler:

- PostgreSQL acik degil
- sifre yanlis
- port farkli
- `omni_crm` veritabani olusturulmadi

Ilk kontrol edilmesi gereken yer `.env` icindeki `DATABASE_URL` satiridir.

### `port 3000 already in use`

Backend portu doludur.
Diger acik terminalde calisan backend'i kapatin.

### `port 5173 already in use`

Frontend portu doludur.
Diger acik Vite oturumunu kapatin.

### Giris yapamiyorum

Buyuk ihtimalle seed atilmamistir.
Su komutu tekrar calistirin:

```powershell
npx prisma db seed
```

### Prisma ile ilgili hata aliyorum

Asagidaki sirayla tekrar deneyin:

```powershell
npm install
npx prisma migrate dev
npx prisma db seed
```

## 14. En kisa ozet

Sifirdan kurulum icin gerekli minimum komutlar:

```powershell
git clone https://github.com/berkanirez/Omni-Channel-CRM-API-NestJS.git
cd Omni-Channel-CRM-API-NestJS
Copy-Item .env.example .env
Copy-Item frontend/.env.example frontend/.env
npm install
npm run frontend:install
npx prisma migrate dev
npx prisma db seed
npm run dev
```

Takildiginiz yerde ilk kontrol edeceginiz seyler:

- `.env` dogru mu
- PostgreSQL acik mi
- `omni_crm` veritabani var mi
- `npm install` tamamlandi mi
- migration ve seed calisti mi
