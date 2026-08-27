const { detail, PixivError } = require('./_pixiv')

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')

  if (req.method !== 'GET') {
    res.statusCode = 405
    return res.json({ error: 'Method not allowed' })
  }

  const { id } = req.query

  if (!id || !/^\d+$/.test(String(id))) {
    res.statusCode = 400
    return res.json({ error: 'Parameter "id" harus berupa angka illust ID.' })
  }

  try {
    const d = await detail(String(id))

    const pages = (d.pages || []).map((p) => ({
      page: p.page,
      proxy: p.original ? `/api/image?url=${encodeURIComponent(p.original)}` : null,
    })).filter((p) => p.proxy)

    if (!pages.length) {
      res.statusCode = 502
      return res.json({ error: 'Tidak ada gambar ditemukan untuk illust ini.' })
    }

    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
    return res.json({
      id: d.id,
      title: d.title,
      author: d.author,
      userId: d.userId,
      tags: d.tags,
      pageCount: d.pageCount,
      width: d.width,
      height: d.height,
      viewCount: d.viewCount,
      likeCount: d.likeCount,
      bookmarkCount: d.bookmarkCount,
      isR18: d.xRestrict === 1 || d.xRestrict === 2,
      pages,
    })
  } catch (err) {
    res.statusCode = err instanceof PixivError ? 502 : 500
    return res.json({ error: 'Gagal mengambil detail illust: ' + err.message })
  }
}
