const { getIllustPages } = require('./_pixiv')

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
    const urls = await getIllustPages(String(id))
    const pages = urls.map(url => ({
      original: url,
      proxy: `/api/image?url=${encodeURIComponent(url)}`,
    }))
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
    return res.json({ id, pages })
  } catch (err) {
    res.statusCode = 502
    return res.json({ error: 'Gagal mengambil halaman illust: ' + err.message })
  }
}
