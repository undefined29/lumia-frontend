// Browsers shrink an <img> in one step with a cheap filter: a 640px thumbnail
// drawn in a 26px circle (a 12–25x reduction) comes out jagged, mostly in
// Firefox and on GPU-composited layers. For small avatars we shrink the image
// ourselves, halving it on a canvas until it is the size on screen, and show
// the result as a blob URL.

const cache = new Map<string, Promise<string | null>>()
// Hosts that refused a CORS request: their images taint the canvas, so we
// stop asking and show the original instead.
const blockedOrigins = new Set<string>()

function originOf(url: string): string {
  try {
    return new URL(url, location.href).origin
  } catch {
    return ''
  }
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
export function downscaledSquare(url: string, cssSize: number): Promise<string | null> {
  if (typeof document === 'undefined' || !url || url.startsWith('blob:') || url.startsWith('data:'))
    return Promise.resolve(null)
  const origin = originOf(url)
  if (blockedOrigins.has(origin)) return Promise.resolve(null)

  const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3)
  const target = Math.max(1, Math.round(cssSize * dpr))
  const key = `${target}|${url}`
  let job = cache.get(key)
  if (!job) {
    job = render(url, target).catch(() => {
      // A CORS refusal looks the same as any other load error: either way the
      // original keeps working, so give up on this host.
      blockedOrigins.add(origin)
      return null
    })
    cache.set(key, job)
  }
  return job
}
