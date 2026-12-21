// Browsers shrink an <img> in one step with a cheap filter: a 640px thumbnail
// drawn in a 26px circle (a 12–25x reduction) comes out jagged, mostly in
// Firefox and on GPU-composited layers. For small avatars we shrink the image
// ourselves, halving it on a canvas until it is the size on screen, and show
// the result as a blob URL.

const cache = new Map<string, Promise<string | null>>()

// Per source origin: 'ok' once an image from it was read, 'blocked' once one
// failed (no CORS, so the canvas would be tainted), or the pending first try.
// Until the first try settles the other images of that origin wait for it, so a
// host without CORS costs one failed request, not one per avatar.
const originState = new Map<string, 'ok' | 'blocked' | Promise<void>>()

function originOf(url: string): string {
  try {
    return new URL(url, location.href).origin
  } catch {
    return ''
  }
}

async function throughOrigin(
  origin: string,
  job: () => Promise<string | null>,
): Promise<string | null> {
  const state = originState.get(origin)
  if (state === 'blocked') return null
  if (state === 'ok') return job().catch(() => null)
  if (state) {
    await state
    return throughOrigin(origin, job)
  }
  let settle = (): void => {}
  originState.set(origin, new Promise<void>((resolve) => (settle = resolve)))
  try {
    const out = await job()
    originState.set(origin, 'ok')
    return out
  } catch {
    originState.set(origin, 'blocked')
    return null
  } finally {
    settle()
  }
}

// The CDN sends no CORS headers, so its thumbnails are read through the
// same-origin passthrough in functions/thumb/[[path]].js.
function readableSource(url: string, cdnBase: string): string {
  const base = cdnBase.replace(/\/$/, '')
  if (base && url.startsWith(`${base}/`) && url.endsWith('-thumbnail.webp'))
    return `/thumb/${url.slice(base.length + 1)}`
  return url
}

function loadCors(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('load failed'))
    img.src = url
  })
}

function canvas(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  return c
}

async function render(url: string, target: number): Promise<string | null> {
  const img = await loadCors(url)
  const w = img.naturalWidth
  const h = img.naturalHeight
  const side = Math.min(w, h)
  // Small enough already: the browser handles a 2x reduction well.
  if (!side || side <= target * 2) return null

  // Centre square crop, as object-fit: cover does for a round avatar.
  let size = side
  let cur = canvas(size)
  let ctx = cur.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, side, side)

  while (size / 2 >= target) {
    size = Math.floor(size / 2)
    const next = canvas(size)
    const nctx = next.getContext('2d')
    if (!nctx) return null
    nctx.imageSmoothingQuality = 'high'
    nctx.drawImage(cur, 0, 0, size, size)
    cur = next
    ctx = nctx
  }
  if (size !== target) {
    const last = canvas(target)
    const lctx = last.getContext('2d')
    if (!lctx) return null
    lctx.imageSmoothingQuality = 'high'
    lctx.drawImage(cur, 0, 0, target, target)
    cur = last
  }

  // toBlob throws a SecurityError if the canvas is tainted.
  const blob = await new Promise<Blob | null>((resolve) => cur.toBlob(resolve, 'image/png'))
  return blob ? URL.createObjectURL(blob) : null
}

/**
 * Resolve a crisp, square version of `url` for a box of `cssSize` px, or
 * null when the original should be shown as is. Results are cached per URL
 * and size for the lifetime of the page.
 */
export function downscaledSquare(
  url: string,
  cssSize: number,
  cdnBase = '',
): Promise<string | null> {
  if (typeof document === 'undefined' || !url || url.startsWith('blob:') || url.startsWith('data:'))
    return Promise.resolve(null)

  const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3)
  const target = Math.max(1, Math.round(cssSize * dpr))
  const key = `${target}|${url}`
  let job = cache.get(key)
  if (!job) {
    const source = readableSource(url, cdnBase)
    job = throughOrigin(originOf(source), () => render(source, target))
    cache.set(key, job)
  }
  return job
}
