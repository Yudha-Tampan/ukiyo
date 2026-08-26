# Ukiyo — Pixiv Art Explorer

Website untuk menjelajahi ilustrasi Pixiv berdasarkan tag, dibangun di atas logic scraping dari `pixiv.js` asli (kini dijalankan sebagai serverless functions, tanpa menulis file ke disk).

## Struktur

```
├── api/
│   ├── _pixiv.js     # helper scraping (bukan route — diawali underscore)
│   ├── search.js     # GET /api/search?tag=...&page=...
│   ├── pages.js      # GET /api/pages?id=...  (semua halaman 1 illust)
│   └── image.js      # GET /api/image?url=... (proxy gambar, whitelist host)
├── public/
│   ├── index.html    # UI (Tailwind via CDN)
│   └── app.js         # logic frontend (fetch, render, lightbox)
├── package.json
└── vercel.json
```

## Deploy ke Vercel

Tidak perlu build command apa pun — cukup:

1. Push folder ini ke repo Git (GitHub/GitLab/Bitbucket).
2. Import project di [vercel.com/new](https://vercel.com/new).
3. Vercel otomatis mendeteksi `api/*.js` sebagai serverless functions dan men-serve `public/` sebagai static files. Tidak ada dependency npm yang perlu diinstall (semua pakai Node builtin `https`/`zlib`).
4. Klik **Deploy**.

## Menjalankan lokal (opsional)

```bash
npm i -g vercel
vercel dev
```

## Catatan

- Endpoint `/api/image` hanya mem-proxy host `i.pximg.net` dan `s.pximg.net` (whitelist) untuk mencegah penyalahgunaan sebagai open proxy.
- Ini adalah tool tidak resmi yang bergantung pada endpoint publik Pixiv (`www.pixiv.net/ajax/...`); jika Pixiv mengubah struktur API-nya, endpoint di `api/_pixiv.js` mungkin perlu disesuaikan.
- Hormati hak cipta dan kredit seniman untuk setiap karya yang ditemukan.
