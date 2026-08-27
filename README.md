# Ukiyo — Pixiv Art Explorer

Website penjelajah ilustrasi Pixiv berdasarkan tag. Backend serverless (Vercel Functions) mengadaptasi logic dari CLI scraper `pixiv.js` yang diberikan, dengan satu perubahan penting:

**Gambar di-proxy langsung lewat `/api/image`, bukan diupload ke host pihak ketiga.** Script CLI asli mengupload setiap gambar ke `api.haidarxd.my.id` / `tmpfiles.org` untuk mendapat link publik. Untuk web app, ini diganti dengan proxy langsung karena:
- Tidak bergantung pada layanan upload asing yang bisa lambat, dibatasi rate limit, atau mati sewaktu-waktu.
- Tidak ada hop jaringan tambahan (fetch → upload ulang → fetch lagi) — cukup stream langsung ke browser.
- Tidak menyimpan salinan karya orang lain di server pihak ketiga secara tidak perlu.

## Struktur

```
├── api/
│   ├── _pixiv.js    # helper scraping (prefix _ = bukan route Vercel)
│   ├── search.js    # GET /api/search?tag=...&page=...
│   ├── detail.js    # GET /api/detail?id=...  (detail + semua halaman)
│   └── image.js     # GET /api/image?url=...  (proxy gambar, whitelist host)
├── public/
│   ├── index.html
│   ├── styles.css   # CSS murni — TIDAK pakai Tailwind/CDN CSS apapun
│   └── app.js
├── package.json     # tanpa dependency npm (fetch bawaan Node 18+)
└── vercel.json
```

## Kenapa CSS murni, bukan Tailwind?

Versi sebelumnya sempat memakai Tailwind lewat CDN dan gagal total di production karena URL CDN yang salah / gagal dimuat, membuat seluruh styling hilang. Untuk menghilangkan single point of failure itu, semua styling sekarang ditulis sebagai CSS biasa di `styles.css` — tidak ada script eksternal yang perlu dimuat agar situs terlihat benar.

## Deploy ke Vercel

**Penting:** isi folder ini (`api/`, `public/`, `vercel.json`, dst) harus berada **langsung di root repository**, bukan di dalam subfolder.

1. Push isi folder ini ke repo Git.
2. Import project di [vercel.com/new](https://vercel.com/new).
3. Tidak perlu build command apapun — Vercel otomatis mendeteksi `api/*.js` sebagai serverless functions dan men-serve `public/` sebagai static files.
4. Deploy.

## Menjalankan lokal (opsional)

```bash
npm i -g vercel
vercel dev
```

## Catatan keamanan

- `/api/image` hanya mem-proxy host `i.pximg.net` dan `s.pximg.net` (whitelist) — mencegah endpoint disalahgunakan sebagai open proxy (SSRF).
- Ini tool tidak resmi yang bergantung pada endpoint publik Pixiv (`www.pixiv.net/ajax/...`). Jika Pixiv mengubah struktur API-nya, `api/_pixiv.js` mungkin perlu disesuaikan.
- Hormati hak cipta dan kredit seniman untuk setiap karya yang ditemukan.
