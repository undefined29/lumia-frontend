// Same-origin copy of the CDN's originals for downloads: GET /download/<authorId>/<sha256>
//
// The CDN sends no CORS headers, so scripts may not read its files, and a link to another
// origin cannot be saved under a name of our choice. Only the stored images are served, never
// as something the browser would run on this origin, and the CDN does the caching.

const ORIGINAL_KEY = /^\d+\/[0-9a-f]{64}$/

export async function onRequestGet({ request, env, params }) {
  const cdnBase = (env.NUXT_PUBLIC_BASE_CDN_URL || env.OG_CDN_BASE_URL || '').replace(/\/$/, '')
  const key = [params.path].flat().join('/')
  if (!cdnBase || !ORIGINAL_KEY.test(key)) return new Response('Not found', { status: 404 })

  const upstream = await fetch(`${cdnBase}/${key}`, { signal: request.signal })
  if (!upstream.ok) {
    return new Response('Not found', { status: upstream.status === 404 ? 404 : 502 })
  }

  const headers = new Headers({
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': 'attachment',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'public, max-age=86400',
  })
  const length = upstream.headers.get('Content-Length')
  if (length) headers.set('Content-Length', length)
  return new Response(upstream.body, { headers })
}
