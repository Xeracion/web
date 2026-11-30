import { NextResponse, type NextRequest } from 'next/server'

import { EN_PAGES, PAGE_PAIRS } from '@/lib/i18n'

// Idioma automático: quien entra desde fuera (buscador, enlace, URL escrita)
// en una página en castellano que tiene versión en gallego o en inglés va a
// esa versión si su navegador la prefiere. Sin cookies ni almacenamiento
// (los textos legales dicen que la web no usa ninguno): la elección se
// respeta porque solo se redirige al llegar de fuera; al navegar dentro de
// la web (selector ES · GL · EN incluido) el referer es la propia web y no se
// toca nada. Los buscadores no se redirigen.

type Idioma = 'es' | 'gl' | 'en'

const BOTS = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|telegram|preview|lighthouse|headless/i

/** Idioma preferido del navegador entre los de la web; null si no lo dice. */
function idiomaPreferido(acceptLanguage: string | null): Idioma | null {
  if (!acceptLanguage) return null
  const idiomas = acceptLanguage
    .split(',')
    .map((parte, orden) => {
      const [etiqueta, ...params] = parte.trim().split(';')
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='))
      return { idioma: etiqueta.trim().toLowerCase().split('-')[0], q: q ? Number(q.slice(2)) || 0 : 1, orden }
    })
    .filter(({ idioma, q }) => idioma && idioma !== '*' && q > 0)
    .sort((a, b) => b.q - a.q || a.orden - b.orden)
  if (idiomas.length === 0) return null
  const soportado = idiomas.find(({ idioma }) => idioma === 'es' || idioma === 'gl' || idioma === 'en')
  // Si no habla ninguno de los tres (alemán, francés…), mejor el inglés.
  return (soportado?.idioma as Idioma | undefined) ?? 'en'
}

function destino(path: string, idioma: Idioma): string | null {
  if (idioma === 'gl') return PAGE_PAIRS.find((pair) => pair.es === path)?.gl ?? null
  // El inglés no traduce toda la web: la portada y las traducciones de EN_PAGES.
  if (idioma === 'en') return path === '/' ? '/en/' : (EN_PAGES.find((page) => page.traduccion && page.es === path)?.en ?? null)
  return null
}

function vieneDeLaWeb(request: NextRequest): boolean {
  const referer = request.headers.get('referer')
  if (!referer) return false
  try {
    return new URL(referer).host === request.nextUrl.host
  } catch {
    return false
  }
}

// Restos del WordPress anterior que Google sigue rastreando (Search Console,
// «Rastreada: actualmente sin indexar»): feeds, etiquetas, autores, archivos
// por fecha, paginación, búsquedas y archivos de wp-content. No tienen
// equivalente en la web, así que responden 410 (ya no existe, a diferencia
// del 404, que puede ser temporal) para que Google los descarte antes. Las
// URLs del WordPress con destino se redirigen en next.config.ts.
const WORDPRESS_GONE = [
  /(?:^|\/)feed(?:\/(?:rss2?|atom|rdf))?\/?$/,
  /^\/(?:(?:gl|en)\/)?(?:search|etiqueta|tag|category|author|portfolio-category|portfolio)(?:\/|$)/,
  /^\/wp-(?:content|includes|json|admin)(?:\/|$)/,
  /^\/(?:wp-login|xmlrpc)\.php$/,
  /^\/\d{4}\/(?:\d{2}\/)?(?:\d{2}\/)?$/,
  /(?:^|\/)page\/\d+\/?$/,
]

function esRestoDeWordPress(request: NextRequest): boolean {
  const { pathname, searchParams } = request.nextUrl
  if (searchParams.has('s') || searchParams.has('term')) return true
  return WORDPRESS_GONE.some((patron) => patron.test(pathname))
}

const GONE_HTML = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Esta página ya no existe · Xeración</title></head><body style="font-family:system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1rem;line-height:1.5;color:#0E3A2F"><h1>Esta página era de la web anterior y ya no existe.</h1><p><a href="/" style="color:#0E3A2F">Ir a la portada</a> · <a href="/experiencias/" style="color:#0E3A2F">Ver las experiencias</a></p></body></html>`

export function proxy(request: NextRequest) {
  if (esRestoDeWordPress(request)) {
    return new NextResponse(GONE_HTML, {
      status: 410,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'public, max-age=86400' },
    })
  }
  if (request.method !== 'GET' || vieneDeLaWeb(request)) return NextResponse.next()
  if (BOTS.test(request.headers.get('user-agent') ?? '')) return NextResponse.next()

  const idioma = idiomaPreferido(request.headers.get('accept-language'))
  if (!idioma || idioma === 'es') return NextResponse.next()

  const path = request.nextUrl.pathname.endsWith('/') ? request.nextUrl.pathname : `${request.nextUrl.pathname}/`
  const href = destino(path, idioma)
  if (!href) return NextResponse.next()

  const url = request.nextUrl.clone()
  url.pathname = href
  const response = NextResponse.redirect(url, 307)
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('Vary', 'Accept-Language, Referer')
  return response
}

// Las páginas en castellano con versión en otro idioma (ver PAGE_PAIRS), sin
// las peticiones internas de Next (prefetch y RSC), y los restos del
// WordPress (ver WORDPRESS_GONE).
export const config = {
  matcher: [
    '/:path*/feed/:rest*',
    '/:path*/page/:n(\\d+)/',
    '/:year(\\d{4})/:rest*',
    '/(search|etiqueta|tag|category|author|portfolio-category|portfolio)/:path*',
    '/(gl|en)/(search|etiqueta|tag|category|author|portfolio-category|portfolio)/:path*',
    '/(wp-content|wp-includes|wp-json|wp-admin)/:path*',
    '/(wp-login\\.php|xmlrpc\\.php)',
    { source: '/:path*', has: [{ type: 'query', key: 's' }] },
    { source: '/:path*', has: [{ type: 'query', key: 'term' }] },
    {
      source: '/((?:agenda|experiencias|nosotros|nosotros/equipo)?/?)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'rsc' },
      ],
    },
  ],
}
