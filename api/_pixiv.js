// Pixiv scraping helpers — adapted from the user-provided CLI script (pixiv.js)
// for use inside Vercel serverless functions.
//
// Key change from the original CLI script: instead of uploading fetched
// images to third-party hosts (api.haidarxd.my.id / tmpfiles.org) to get a
// public link, we proxy images directly through our own /api/image endpoint.
// Reasons this is safer/more reliable for a production web app:
//   1. No dependency on an unrelated third-party upload service that can be
//      slow, rate-limited, or disappear entirely.
//   2. No extra network hop (fetch -> re-upload -> fetch again) — we just
//      stream bytes straight to the browser.
//   3. We never persist a copy of someone else's artwork on a random host.

const BASE = 'https://www.pixiv.net'

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  Referer: 'https://www.pixiv.net/',
  Accept: 'application/json',
}

class PixivError extends Error {}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Fetch with retry — mirrors the original script's 3-attempt backoff for
// transient errors (e.g. Pixiv returning a temporary 503).
async function ajax(pathname, params = {}) {
  const url = new URL(BASE + pathname)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)

  let lastErr
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS })
      if (res.status === 200) {
        const data = await res.json()
        if (data.error) throw new PixivError(data.message || 'unknown error')
        return data.body
      }
      lastErr = new PixivError(`HTTP ${res.status}`)
    } catch (e) {
      // Non-retryable Pixiv API errors bubble up immediately; only network
      // failures / transient HTTP errors get retried.
      if (e instanceof PixivError && e.message !== 'HTTP 503') throw e
      lastErr = e
    }
    await sleep(500 * (attempt + 1))
  }
  throw lastErr
}

async function search(keyword, { page = 1, order = 'date_d', mode = 'all', sMode = 's_tag' } = {}) {
  const body = await ajax(`/ajax/search/artworks/${encodeURIComponent(keyword)}`, {
    word: keyword,
    order,
    mode,
    p: page,
    s_mode: sMode,
    type: 'all',
    lang: 'en',
  })
  const items = body?.illustManga?.data ?? []
  const results = []
  for (const it of items) {
    if (!it.id || it.isMasked) continue
    results.push({
      id: String(it.id),
      title: it.title || 'Tanpa judul',
      author: it.userName || 'Unknown',
      userId: it.userId || null,
      tags: it.tags || [],
      pageCount: it.pageCount || 1,
      width: it.width || null,
      height: it.height || null,
      aiType: it.aiType,
      isR18: it.xRestrict === 1 || it.xRestrict === 2 || (it.tags || []).some((t) => /r-?18/i.test(t)),
      bookmarkCount: typeof it.bookmarkCount === 'number' ? it.bookmarkCount : null,
      thumbUrl: it.url,
    })
  }
  return results
}

async function detail(illustId) {
  const b = await ajax(`/ajax/illust/${illustId}`, { lang: 'en' })
  const tags = (b.tags?.tags ?? []).map((t) => t.tag)
  const urls = b.urls ?? {}
  const pageCount = b.pageCount ?? 1

  let pages = []
  if (pageCount > 1) {
    pages = await getPages(illustId)
  } else if (urls.original) {
    pages = [{ page: 0, original: urls.original, regular: urls.regular }]
  }

  return {
    id: b.illustId || String(illustId),
    title: b.title,
    author: b.userName,
    userId: b.userId,
    tags,
    pageCount,
    width: b.width,
    height: b.height,
    viewCount: b.viewCount,
    likeCount: b.likeCount,
    bookmarkCount: b.bookmarkCount,
    aiType: b.aiType,
    xRestrict: b.xRestrict,
    pages,
  }
}

async function getPages(illustId) {
  const b = await ajax(`/ajax/illust/${illustId}/pages`, { lang: 'en' })
  if (!Array.isArray(b)) throw new PixivError('Unexpected pages response')
  return b.map((p, i) => ({
    page: i,
    width: p.width,
    height: p.height,
    original: p.urls?.original,
    regular: p.urls?.regular,
    small: p.urls?.small,
  }))
}

// Streams an image response through, following redirects with a hop guard
// (the original script only ever did a single direct fetch — for our proxy
// endpoint we add redirect handling + a timeout since serverless functions
// have a hard execution limit and must never hang indefinitely).
function fetchImageStream(url, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 5) {
      return reject(new Error('Too many redirects'))
    }
    const https = require('https')
    const req = https.get(
      url,
      {
        headers: {
          ...HEADERS,
          Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        },
      },
      (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          res.resume()
          if (!res.headers.location) {
            return reject(new Error('Redirect with no location header'))
          }
          return resolve(fetchImageStream(res.headers.location, redirectCount + 1))
        }
        if (res.statusCode !== 200) {
          res.resume()
          return reject(new Error(`HTTP ${res.statusCode}`))
        }
        resolve(res)
      }
    )
    req.on('error', reject)
    req.setTimeout(15000, () => {
      req.destroy(new Error('Request timeout'))
    })
  })
}

module.exports = {
  PixivError,
  search,
  detail,
  getPages,
  fetchImageStream,
}
