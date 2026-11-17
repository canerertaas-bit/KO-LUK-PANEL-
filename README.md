# Koçluk Paneli

Danışanlar ve kasa hareketleri Firebase Firestore’da ortak koleksiyonlarda durur. Giriş yapmış her cihaz aynı kasayı görür. Bu telefondaki eski şifreli kasa silinmez; girişten sonra buluta kopyalanır.

## Çalıştırma

```bash
npm install
```

Proje klasöründe `.env` oluştur. Değerler Firebase konsolundaki web uygulaması ayarından gelir:

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

Firestore kuralları `firestore.rules` dosyasındadır. Email/Password girişini Firebase konsolundan aç.

```bash
npm run dev
```

Bilgisayarında aç: http://localhost:5173

Üretim önizlemesi:

```bash
npm run build
npm run preview
```
