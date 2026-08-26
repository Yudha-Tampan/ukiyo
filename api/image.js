const { fetchImageStream } = require('./_pixiv')

// Only allow proxying actual Pixiv image CDN hosts to prevent this endpoint
// from being abused as an open proxy for arbitrary URLs (SSRF guard).
const ALLOWED_HOSTS = [
  'i.pximg.net',
  's.pximg.net',
]

module.exports = async (req, res) => {
  const { url } = req.query

  if (!url) {
    res.statusCode = 400
    return res.json({ error: 'Parameter "url" wajib diisi.' })
  }

  let parsed
  try {
    parsed = new URL(String(url))
  } catch {
    res.statusCode = 400
    return res.json({ error: 'URL tidak valid.' })
  }

  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.includes(parsed.hostname)) {
    res.statusCode = 403
    return res.json({ error: 'Host gambar tidak diizinkan.' })
  }

  try {
    const upstream = await fetchImageStream(parsed.toString())
    res.setHeader('Content-Type', upstream.headers['content-type'] || 'image/jpeg')
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable')
    res.setHeader('Access-Control-Allow-Origin', '*')

    upstream.on('error', () => {
      if (!res.headersSent) {
        res.statusCode = 502
      }
      res.end()
    })
    upstream.pipe(res)
  } catch (err) {
    res.statusCode = 502
    return res.json({ error: 'Gagal memuat gambar: ' + err.message })
  }
}
