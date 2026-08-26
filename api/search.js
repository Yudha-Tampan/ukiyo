const { searchPixiv, thumbToOriginal } = require('./_pixiv')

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
    const illusts = await searchPixiv(String(tag).trim(), pageNum)

    if (!illusts.length) {
      return res.json({ tag, page: pageNum, results: [] })
    }

    const results = illusts.map(illust => ({
      id: illust.id,
      title: illust.title || 'Tanpa judul',
      author: illust.userName || 'Unknown',
      authorId: illust.userId || null,
      pageCount: illust.pageCount || 1,
      width: illust.width || null,
      height: illust.height || null,
      tags: illust.tags || [],
      bookmarkCount: illust.bookmarkCount ?? null,
      isR18: !!(illust.tags || []).some(t => /r-?18/i.test(t)),
      // Thumbnail is served through our own proxy so the browser never
      // hits Pixiv directly (avoids Referer/CORS blocking).
      thumbProxy: `/api/image?url=${encodeURIComponent(illust.url)}`,
      originalUrl: thumbToOriginal(illust.url),
    }))

    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300')
    return res.json({ tag, page: pageNum, results })
  } catch (err) {
    res.statusCode = 502
    return res.json({ error: 'Gagal mengambil data dari Pixiv: ' + err.message })
  }
}
