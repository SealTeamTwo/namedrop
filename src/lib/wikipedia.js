// Heuristic: is this random article about a person? Wikipedia's short
// descriptions are consistent enough for a party game.
// Word boundaries matter: "Queensland" contains queen, "factory"
// contains actor.
const PERSON_HINT =
  /\(born |\d{4}[–-]\d{4}|\b(?:actor|actress|singer|musician|politician|player|footballer|writer|author|rapper|comedian|model|presenter|journalist|scientist|athlete|boxer|wrestler|director|producer|artist|poet|swimmer|cyclist|racing driver|businessman|businesswoman|entrepreneur|youtuber|streamer|bishop|monarch|emperor|queen|king|activist|chef|dancer|composer)\b/i

// Year ranges alone also match shires, wars, ships and defunct magazines —
// anything matching these is not invited to kiss-marry-kill.
const NONPERSON_HINT =
  /shire|county|municipality|district|commune|village|town|city|region|river|mountain|lake|island|school|university|college|company|club|team|band |album|film|song|single by|species|genus|moth|beetle|plant|church|cathedral|temple|building|house|hotel|historic site|museum|park|airport|railway|station|road|highway|bridge|stadium|war|battle|campaign|organization|organisation|magazine|newspaper|journal|ship|class of|event|championship|tournament|season|election|constituency|\bdomain\b|\bdivision\b|province|prefecture|empire|dynasty/i

// Draw `count` random Wikipedia PEOPLE who have photos. Random articles
// are mostly places/species/films, so we fetch in batches and filter.
export async function randomPeople(count) {
  const found = []
  const seen = new Set()
  for (let attempt = 0; attempt < 6 && found.length < count; attempt++) {
    const url = new URL('https://en.wikipedia.org/w/api.php')
    url.search = new URLSearchParams({
      action: 'query',
      generator: 'random',
      grnnamespace: '0',
      grnlimit: '30',
      prop: 'pageimages|description',
      piprop: 'thumbnail',
      pithumbsize: '400',
      pilicense: 'any',
      format: 'json',
      origin: '*',
    })
    const response = await fetch(url)
    if (!response.ok) continue
    const data = await response.json()
    for (const page of Object.values(data.query?.pages ?? {})) {
      if (found.length >= count) break
      const description = page.description ?? ''
      if (
        page.thumbnail?.source &&
        PERSON_HINT.test(description) &&
        !NONPERSON_HINT.test(description) &&
        !/^(List|Shire|County|Battle|Siege) of /.test(page.title) &&
        !seen.has(page.title)
      ) {
        seen.add(page.title)
        found.push({
          title: page.title,
          description,
          thumbnailUrl: page.thumbnail.source,
        })
      }
    }
  }
  if (found.length < count) {
    throw new Error("Couldn't draw enough people — try again")
  }
  return found
}

export function wikiUrl(title) {
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`
}

// Live Wikipedia lookup. generator=search + pageimages + description gives
// titles, short descriptions, and thumbnails in a single CORS-friendly call.
export async function searchWikipedia(query) {
  const url = new URL('https://en.wikipedia.org/w/api.php')
  url.search = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: query,
    gsrlimit: '6',
    prop: 'pageimages|description',
    piprop: 'thumbnail',
    pithumbsize: '400',
    pilicense: 'any', // include non-free lead images (posters, character art)
    format: 'json',
    origin: '*',
  })
  const response = await fetch(url)
  if (!response.ok) throw new Error('Wikipedia search failed — try again')
  const data = await response.json()
  const pages = Object.values(data.query?.pages ?? {})
  return pages
    .sort((a, b) => a.index - b.index)
    .map((page) => ({
      title: page.title,
      description: page.description ?? '',
      thumbnailUrl: page.thumbnail?.source ?? null,
    }))
}
