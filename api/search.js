const { search, PixivError } = require('./_pixiv')

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')

  if (req.method !== 'GET') {
    res.statusCode = 405
    return res.json({ error: 'Method not allowed' })
  }

  const { tag, page } = req.query

  if (!tag || !String(tag).trim()) {
    res.statusCode = 400
    return res.json({ error: 'Parameter "tag" wajib diisi.' })
  }

  const pageNum = Math.max(1, Math.min(parseInt(page, 10) || 1, 100))

  try {
    const results = await search(String(tag).trim(), { page: pageNum })

    const mapped = results.map((r) => ({
      ...r,
      // Thumbnail served through our own proxy so the browser never hits
      // Pixiv directly (their CDN blocks requests without a matching Referer).
      thumbProxy: r.thumbUrl ? `/api/image?url=${encodeURIComponent(r.thumbUrl)}` : null,
    }))

    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300')
    return res.json({ tag, page: pageNum, results: mapped })
  } catch (err) {
    res.statusCode = err instanceof PixivError ? 502 : 500
    return res.json({ error: 'Gagal mengambil data dari Pixiv: ' + err.message })
  }
}
