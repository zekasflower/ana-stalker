import { createHash } from 'node:crypto'

/**
 * The lookups' go-between, online: what the proxy in vite.config.js is in
 * development (see src/api/twitter.js). The browser asks this for
 * /api/twitter/..., and this asks twitterapi.io with the key, which is set in
 * the host's settings as TWITTERAPI_KEY and never reaches the browser.
 *
 * vercel.json sends every /api/twitter/... address here, with the part after
 * it as `endpoint`.
 */
const API = 'https://api.twitterapi.io/twitter'

/*
 * The cap. Every lookup costs, and the address is open to anyone, so each
 * visitor gets so many a minute and a day, and everyone together so many a
 * day. Past any of them the answer is a 429, which the app shows as "Too
 * many lookups" on the homepage and "Couldn't load" on a profile.
 */
const CAPS = [
  { who: 'visitor', seconds: 60, most: 30 },
  { who: 'visitor', seconds: 86_400, most: 400 },
  { who: 'everyone', seconds: 86_400, most: 5000 },
]

// Only what the app itself asks for (src/api/twitter.js), and only to read.
// Anything else would be someone else spending the key.
const ENDPOINTS = new Set([
  'user/info',
  'user/tweet_timeline',
  'tweet/advanced_search',
  'tweet/replies/v2',
  'tweets',
])

/*
 * The counts live in an Upstash Redis store, asked over its REST API: a
 * function keeps nothing between one request and the next. The host sets the
 * store's address and token when the store is connected to the project,
 * under either pair of names. Without them (in a preview with no store, say)
 * there is no cap, and a store that can't be reached doesn't stop a lookup.
 */
const STORE_URL = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
const STORE_TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN

let warned = false

/**
 * Counts this lookup against every cap, and says how many seconds to wait
 * if one is passed, or nothing if it may go ahead.
 *
 * Each count is a key named for its stretch of time, so it starts again by
 * itself when the next stretch does, and the store drops the old one. A
 * visitor is their address, kept only as a hash of it.
 */
async function overCap(request) {
  if (!STORE_URL || !STORE_TOKEN) {
    if (!warned) console.warn('[stalki] No store for the lookup cap is connected, so lookups are not capped.')
    warned = true
    return null
  }

  const address = String(request.headers['x-forwarded-for'] ?? request.headers['x-real-ip'] ?? '')
    .split(',')[0].trim() || 'unknown'
  const visitor = createHash('sha256').update(address).digest('hex').slice(0, 16)
  const now = Math.floor(Date.now() / 1000)

  const keys = CAPS.map(cap => (
    `stalki:cap:${cap.who === 'visitor' ? visitor : 'everyone'}:${cap.seconds}:${Math.floor(now / cap.seconds)}`
  ))

  try {
    const answer = await fetch(`${STORE_URL}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${STORE_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(keys.flatMap((key, index) => [
        ['INCR', key],
        ['EXPIRE', key, CAPS[index].seconds],
      ])),
    })

    if (!answer.ok) throw new Error(`HTTP ${answer.status}`)

    const results = await answer.json()
    let wait = 0

    CAPS.forEach((cap, index) => {
      if (results[index * 2]?.result > cap.most) {
        wait = Math.max(wait, cap.seconds - (now % cap.seconds))
      }
    })

    return wait || null
  } catch (error) {
    console.warn(`[stalki] The lookup cap's store didn't answer (${error.message}), so this lookup wasn't counted.`)
    return null
  }
}

export default async function handler(request, response) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET')
    return response.status(405).json({ status: 'error', msg: 'Method not allowed.' })
  }

  const { endpoint: given, ...query } = request.query
  const endpoint = [given].flat().filter(Boolean).join('/').replace(/^\/+|\/+$/g, '')

  if (!ENDPOINTS.has(endpoint)) {
    return response.status(404).json({ status: 'error', msg: 'No such lookup.' })
  }

  const key = process.env.TWITTERAPI_KEY

  // Read by the app as the service turning our credentials down.
  if (!key) {
    return response.status(401).json({ status: 'error', msg: 'The lookup key is not set.' })
  }

  const wait = await overCap(request)

  // Read by the app as too many lookups.
  if (wait) {
    response.setHeader('Retry-After', String(wait))
    return response.status(429).json({ status: 'error', msg: 'Too many lookups.' })
  }

  const url = new URL(`${API}/${endpoint}`)

  for (const [name, value] of Object.entries(query)) {
    for (const one of [value].flat()) url.searchParams.append(name, one)
  }

  let answer

  try {
    answer = await fetch(url, { headers: { 'X-API-Key': key } })
  } catch {
    return response.status(502).json({ status: 'error', msg: 'Could not reach the lookup service.' })
  }

  // Passed on as it came, status and all: the app reads both.
  response.status(answer.status)
  response.setHeader('Content-Type', answer.headers.get('content-type') ?? 'application/json')
  response.setHeader('Cache-Control', 'no-store')

  return response.send(await answer.text())
}
