// Same-origin passthrough for CDN thumbnails: GET /thumb/<storageKey>-thumbnail.webp
//
// Small avatars are shrunk on a <canvas> in the browser (see app/utils/downscale.ts),
// which needs pixels the page is allowed to read. The CDN sends no CORS headers,
// so the app reads thumbnails through this route on its own origin instead.
// Only thumbnails from the configured CDN are served, and each one is cached at
// the edge, so this is not an open proxy and costs one CDN fetch per file.

const EDGE_TTL = 30 * 86400 // thumbnails never change for a given key

export async function onRequestGet(context) {
  const { request, env, params, waitUntil } = context

  const cdnBase = (env.NUXT_PUBLIC_BASE_CDN_URL || env.OG_CDN_BASE_URL || '').replace(/\/$/, '')
  const parts = Array.isArray(params.path) ? params.path : [params.path]
  const key = parts.join('/')
  if (
    !cdnBase ||
    !key.endsWith('-thumbnail.webp') ||
    parts.some((p) => !p || p === '.' || p === '..')
  ) {
    return new Response('Not found', { status: 404 })
  }

  const cache = caches.default
  const cacheKey = new Request(new URL(request.url).toString(), { method: 'GET' })
  const hit = await cache.match(cacheKey)
  if (hit) return hit

  const upstream = await fetch(`${cdnBase}/${key}`, {
    cf: { cacheEverything: true, cacheTtl: EDGE_TTL },
  })
  if (!upstream.ok)
    return new Response('Not found', { status: upstream.status === 404 ? 404 : 502 })

  const response = new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': `public, max-age=${EDGE_TTL}, immutable`,
      'X-Content-Type-Options': 'nosniff',
    },
  })
  waitUntil(cache.put(cacheKey, response.clone()))
  return response
}
