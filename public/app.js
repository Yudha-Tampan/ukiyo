// Ukiyo — Pixiv Art Explorer frontend logic
;(function () {
  'use strict'

  const els = {
    form: document.getElementById('searchForm'),
    tagInput: document.getElementById('tagInput'),
    countSelect: document.getElementById('countSelect'),
    searchBtn: document.getElementById('searchBtn'),
    searchIcon: document.getElementById('searchIcon'),
    metaBar: document.getElementById('metaBar'),
    metaText: document.getElementById('metaText'),
    shuffleBtn: document.getElementById('shuffleBtn'),
    emptyState: document.getElementById('emptyState'),
    errorState: document.getElementById('errorState'),
    errorText: document.getElementById('errorText'),
    skeletonGrid: document.getElementById('skeletonGrid'),
    resultsGrid: document.getElementById('resultsGrid'),
    lightbox: document.getElementById('lightbox'),
    closeLightbox: document.getElementById('closeLightbox'),
    lightboxImages: document.getElementById('lightboxImages'),
    lightboxTitle: document.getElementById('lightboxTitle'),
    lightboxAuthor: document.getElementById('lightboxAuthor'),
    lightboxTags: document.getElementById('lightboxTags'),
    lightboxBookmarks: document.getElementById('lightboxBookmarks'),
    lightboxDims: document.getElementById('lightboxDims'),
  }

  // Track the in-flight request so a new search can cancel a stale one —
  // prevents race conditions where an older, slower response overwrites
  // the results of a newer search.
  let activeController = null
  let currentTag = ''
  let isLoading = false

  function escapeHtml(str) {
    const div = document.createElement('div')
    div.textContent = str == null ? '' : String(str)
    return div.innerHTML
  }

  function setLoading(loading) {
    isLoading = loading
    els.searchBtn.disabled = loading
    els.searchBtn.classList.toggle('opacity-60', loading)
    els.searchBtn.classList.toggle('cursor-not-allowed', loading)
    els.searchIcon.classList.toggle('animate-spin', loading)
  }

  function renderSkeletons(count) {
    const heights = [220, 280, 200, 320, 240, 260, 300, 210]
    els.skeletonGrid.innerHTML = Array.from({ length: count }, (_, i) => `
      <div class="masonry-item">
        <div class="skeleton rounded-2xl w-full" style="height:${heights[i % heights.length]}px"></div>
      </div>
    `).join('')
  }

  function showState(state) {
    els.emptyState.classList.toggle('hidden', state !== 'empty')
    els.errorState.classList.toggle('hidden', state !== 'error')
    els.skeletonGrid.classList.toggle('hidden', state !== 'loading')
    els.resultsGrid.classList.toggle('hidden', state === 'error' || state === 'empty' || state === 'loading')
    els.metaBar.classList.toggle('hidden', state !== 'results')
  }

  function bookmarkIconSvg() {
    return '<svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z"/></svg>'
  }

  function renderCard(item, index) {
    const delay = Math.min(index * 0.04, 0.4)
    const r18Badge = item.isR18
      ? '<span class="absolute top-2.5 left-2.5 bg-red-500/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-full tracking-wide">R-18</span>'
      : ''
    const pageBadge = item.pageCount > 1
      ? `<span class="absolute top-2.5 right-2.5 bg-black/60 backdrop-blur text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">1/${item.pageCount}</span>`
      : ''

    return `
      <div class="masonry-item card-enter group cursor-pointer" style="animation-delay:${delay}s" data-illust-id="${escapeHtml(item.id)}">
        <div class="relative rounded-2xl overflow-hidden bg-ink-800 border border-white/5 hover:border-coral-500/40 transition-all duration-300 hover:shadow-[0_8px_40px_-8px_rgba(255,77,141,0.35)]">
          ${r18Badge}
          ${pageBadge}
          <img
            src="${item.thumbProxy}"
            loading="lazy"
            alt="${escapeHtml(item.title)}"
            class="w-full h-auto object-cover transition-transform duration-500 group-hover:scale-[1.04] opacity-0"
            onload="this.classList.remove('opacity-0')"
            onerror="this.closest('.masonry-item').style.display='none'"
            style="transition: opacity .4s ease, transform .5s ease;"
          />
          <div class="absolute inset-0 bg-gradient-to-t from-ink-950/90 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-4">
            <p class="text-white font-semibold text-sm leading-snug line-clamp-2">${escapeHtml(item.title)}</p>
            <p class="text-coral-300 text-xs mt-1">${escapeHtml(item.author)}</p>
          </div>
        </div>
      </div>
    `
  }

  function renderResults(results) {
    els.resultsGrid.innerHTML = results.map(renderCard).join('')
    ;[...els.resultsGrid.querySelectorAll('.masonry-item')].forEach((node, i) => {
      node.addEventListener('click', () => openLightbox(results[i]))
    })
  }

  async function fetchJSON(url, signal) {
    const res = await fetch(url, { signal })
    let data
    try {
      data = await res.json()
    } catch {
      throw new Error('Respons server tidak valid.')
    }
    if (!res.ok) {
      throw new Error(data.error || `Permintaan gagal (${res.status})`)
    }
    return data
  }

  async function runSearch(tag, count) {
    if (activeController) activeController.abort()
    activeController = new AbortController()
    const { signal } = activeController

    currentTag = tag
    setLoading(true)
    renderSkeletons(count)
    showState('loading')

    try {
      const data = await fetchJSON(`/api/search?tag=${encodeURIComponent(tag)}&page=${randomPage()}`, signal)
      const limited = (data.results || []).slice(0, count)

      if (!limited.length) {
        showState('empty')
        els.emptyState.querySelector('p.font-display').textContent = 'Tidak ada hasil'
        els.emptyState.querySelector('p:last-child').textContent = `Tidak ditemukan ilustrasi untuk tag "${tag}". Coba tag lain.`
        return
      }

      renderResults(limited)
      showState('results')
      els.metaText.textContent = `${limited.length} ilustrasi untuk "${tag}" · halaman acak ${data.page}`
    } catch (err) {
      if (err.name === 'AbortError') return
      showState('error')
      els.errorText.textContent = err.message || 'Terjadi kesalahan tak terduga.'
    } finally {
      setLoading(false)
    }
  }

  function randomPage() {
    return Math.floor(Math.random() * 10) + 1
  }

  async function openLightbox(item) {
    els.lightbox.classList.remove('hidden')
    els.lightbox.classList.add('flex')
    document.body.style.overflow = 'hidden'

    els.lightboxTitle.textContent = item.title
    els.lightboxAuthor.textContent = `oleh ${item.author}`
    els.lightboxTags.innerHTML = (item.tags || []).slice(0, 8).map(t =>
      `<span class="text-xs bg-white/5 border border-white/10 rounded-full px-2.5 py-1 text-slate-300">#${escapeHtml(t)}</span>`
    ).join('')
    els.lightboxBookmarks.innerHTML = item.bookmarkCount != null
      ? `${bookmarkIconSvg()} ${item.bookmarkCount.toLocaleString('id-ID')}`
      : ''
    els.lightboxDims.textContent = item.width && item.height ? `${item.width} × ${item.height}px` : ''

    els.lightboxImages.innerHTML = `<div class="skeleton w-full h-80"></div>`

    try {
      const data = await fetchJSON(`/api/pages?id=${encodeURIComponent(item.id)}`)
      const pages = data.pages || []
      if (!pages.length) throw new Error('Tidak ada gambar ditemukan.')
      els.lightboxImages.innerHTML = pages.map((p, i) => `
        <img src="${p.proxy}" alt="Halaman ${i + 1}" class="w-full h-auto" loading="${i === 0 ? 'eager' : 'lazy'}" />
      `).join('')
    } catch (err) {
      els.lightboxImages.innerHTML = `
        <div class="p-10 text-center text-slate-500">
          <p>Gagal memuat gambar penuh.</p>
          <img src="${item.thumbProxy}" alt="${escapeHtml(item.title)}" class="max-w-full mx-auto mt-4 rounded-xl" />
        </div>
      `
    }
  }

  function closeLightbox() {
    els.lightbox.classList.add('hidden')
    els.lightbox.classList.remove('flex')
    document.body.style.overflow = ''
    els.lightboxImages.innerHTML = ''
  }

  els.closeLightbox.addEventListener('click', closeLightbox)
  els.lightbox.addEventListener('click', (e) => {
    if (e.target === els.lightbox) closeLightbox()
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.lightbox.classList.contains('hidden')) closeLightbox()
  })

  els.form.addEventListener('submit', (e) => {
    e.preventDefault()
    const tag = els.tagInput.value.trim()
    if (!tag || isLoading) return
    runSearch(tag, parseInt(els.countSelect.value, 10))
  })

  document.querySelectorAll('[data-tag]').forEach(btn => {
    btn.addEventListener('click', () => {
      els.tagInput.value = btn.dataset.tag
      runSearch(btn.dataset.tag, parseInt(els.countSelect.value, 10))
    })
  })

  els.shuffleBtn.addEventListener('click', () => {
    if (!currentTag || isLoading) return
    runSearch(currentTag, parseInt(els.countSelect.value, 10))
  })

  showState('empty')
})()
