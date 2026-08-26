// Shared Pixiv scraping helpers, adapted from the original CLI script (pixiv.js)
// for use inside Vercel serverless functions (no disk writes — everything is
// streamed / returned to the client instead).

const https = require('https')
const zlib = require('zlib')

const LANG = 'en'

const UA_LIST = [
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 12; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
]

function randomUA() {
  return UA_LIST[Math.floor(Math.random() * UA_LIST.length)]
}

function buildHeaders(extra = {}) {
  return {
    'User-Agent': randomUA(),
    'Referer': 'https://www.pixiv.net/',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'ja-JP,ja;q=0.9,en-US;q=0.8,en;q=0.7',
    'Accept-Encoding': 'gzip, deflate, br',
    'Cache-Control': 'no-cache',
    'Pragma': 'no-cache',
    'sec-ch-ua': '"Chromium";v="138", "Google Chrome";v="138", "Not-A.Brand";v="99"',
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"',
    'sec-fetch-dest': 'empty',
    'sec-fetch-mode': 'cors',
    'sec-fetch-site': 'same-origin',
    'x-requested-with': 'XMLHttpRequest',
    ...extra,
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function jitter(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function decompressResponse(res) {
  return new Promise((resolve, reject) => {
    const encoding = res.headers['content-encoding']
    const chunks = []

    let stream = res
    if (encoding === 'gzip') {
      stream = res.pipe(zlib.createGunzip())
    } else if (encoding === 'br') {
      stream = res.pipe(zlib.createBrotliDecompress())
    } else if (encoding === 'deflate') {
      stream = res.pipe(zlib.createInflate())
    }

    stream.on('data', chunk => chunks.push(chunk))
    stream.on('end', () => resolve(Buffer.concat(chunks)))
    stream.on('error', reject)
  })
}

// Follows redirects safely with a max-hop guard to avoid infinite redirect loops.
function requestJSON(url, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 5) {
      return reject(new Error('Too many redirects'))
    }
    const req = https.get(url, { headers: buildHeaders() }, async (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        res.resume()
        if (!res.headers.location) {
          return reject(new Error('Redirect with no location header'))
        }
        try {
          resolve(await requestJSON(res.headers.location, redirectCount + 1))
        } catch (e) {
          reject(e)
        }
        return
      }
      try {
        const buf = await decompressResponse(res)
        const text = buf.toString('utf8')
        resolve(JSON.parse(text))
      } catch (e) {
        reject(new Error('JSON parse error: ' + e.message))
      }
    })
    req.on('error', reject)
    req.setTimeout(15000, () => {
      req.destroy(new Error('Request timeout'))
    })
  })
}

// Streams a remote image response through, following redirects, with a hop guard.
function fetchImageStream(url, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 5) {
      return reject(new Error('Too many redirects'))
    }
    const headers = buildHeaders({
      'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
      'sec-fetch-dest': 'image',
      'sec-fetch-mode': 'no-cors',
      'sec-fetch-site': 'cross-site',
    })
    const req = https.get(url, { headers }, (res) => {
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
    })
    req.on('error', reject)
    req.setTimeout(15000, () => {
      req.destroy(new Error('Request timeout'))
    })
  })
}

function thumbToOriginal(thumbUrl) {
  return thumbUrl
    .replace('/c/250x250_80_a2', '')
    .replace('/c/600x1200_90_webp', '')
    .replace('img-master', 'img-original')
    .replace('_square1200.jpg', '.jpg')
    .replace('_master1200.jpg', '.jpg')
    .replace('_custom1200.jpg', '.jpg')
}

async function getIllustPages(illustId) {
  await sleep(jitter(150, 400))
  const res = await requestJSON(`https://www.pixiv.net/ajax/illust/${illustId}/pages?lang=${LANG}`)
  if (res.error) throw new Error(res.message || 'Pixiv API error')
  if (!res.body || !Array.isArray(res.body)) throw new Error('Unexpected pages response')
  return res.body.map(p => p.urls.original)
}

async function searchPixiv(tag, page) {
  const url = `https://www.pixiv.net/ajax/search/illustrations/${encodeURIComponent(tag)}?word=${encodeURIComponent(tag)}&order=date_d&mode=all&p=${page}&s_mode=s_tag&type=illust&lang=${LANG}`
  const res = await requestJSON(url)
  if (res.error) throw new Error(res.message || 'Pixiv API error')
  return res.body?.illust?.data || []
}

module.exports = {
  sleep,
  jitter,
  thumbToOriginal,
  getIllustPages,
  searchPixiv,
  fetchImageStream,
}
