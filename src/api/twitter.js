/**
 * twitterapi.io client.
 *
 * This never talks to twitterapi.io directly, for two reasons:
 *
 *   1. That API sends no CORS headers, so a browser request to it always
 *      fails the preflight check.
 *   2. Any key the browser holds is readable by every visitor.
 *
 * Both are solved by the same thing: requests go to /api/twitter on our own
 * origin, and whatever serves that path attaches the key. In development
 * that is the proxy in vite.config.js; in production it needs to be a
 * serverless function doing the same job.
 */
const BASE_URL = import.meta.env.VITE_TWITTER_API_BASE || '/api/twitter'

export class TwitterApiError extends Error {
  constructor(message, code) {
    super(message)
    this.name = 'TwitterApiError'
    this.code = code
  }
}

/**
 * X escapes &, < and > in everything people write (tweets, names, bios), a
 * leftover from when that text went straight into HTML. Vue escapes on
 * render already, so left alone they show up as a literal "&amp;".
 *
 * One pass, so "&amp;lt;" comes out as the "&lt;" its author typed.
 */
const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }

function decodeEntities(text) {
  return (text ?? '').replace(/&(?:amp|lt|gt|quot|#39);/g, entity => ENTITIES[entity])
}

/**
 * Bios arrive with links shortened to t.co, which renders as noise. The
 * entities carry the human-readable form of each one.
 */
function expandBioLinks(bio, entities) {
  const urls = entities?.description?.urls ?? []

  return urls.reduce(
    (text, { url, display_url: display }) => (url ? text.replaceAll(url, display ?? url) : text),
    bio ?? ''
  )
}

/**
 * An account that never set a picture gets X's grey silhouette. That counts
 * as having none, so the profile shows the app's own stand-in instead.
 * Otherwise the API returns the 48px avatar; the same path also serves a
 * 400px one.
 */
function profileAvatar(url) {
  if (!url || url.includes('/default_profile_images/')) return null

  return url.replace('_normal.', '_400x400.')
}

/** Map the API payload onto the shape the app renders. */
function normalizeProfile(data) {
  const website = data.entities?.url?.urls?.[0] ?? null

  return {
    id: data.id,
    name: decodeEntities(data.name),
    handle: data.userName,
    avatar: profileAvatar(data.profilePicture),
    // Banner URLs come back without a size; this is the one X itself uses.
    banner: data.coverPicture ? `${data.coverPicture}/1500x500` : null,
    bio: decodeEntities(expandBioLinks(data.description, data.entities)),
    location: decodeEntities(data.location),
    website: website
      ? { href: website.expanded_url, label: website.display_url }
      : null,
    isVerified: Boolean(data.isBlueVerified),
    isProtected: Boolean(data.protected),
    followers: data.followers ?? 0,
    following: data.following ?? 0,
    tweets: data.statusesCount ?? 0,
    joinedAt: data.createdAt || null,
    // Note: this API exposes no birth date, so the profile card has no
    // "Born ..." row.
  }
}

// The media column is about 600px wide, so 720p is as much as anyone sees.
// X's top variants run to 4K at 25 Mbps, which would be wasted on it.
const MAX_VIDEO_BITRATE = 2_500_000

/**
 * X offers an HLS playlist plus a ladder of mp4s. Browsers can't play HLS
 * natively without a library, so take the richest mp4 under the ceiling, or
 * the lightest one if they all exceed it.
 */
function pickVideoSource(info) {
  const mp4s = (info?.variants ?? [])
    .filter(variant => variant.content_type === 'video/mp4' && variant.url)
    .sort((a, b) => (a.bitrate ?? 0) - (b.bitrate ?? 0))

  if (!mp4s.length) return null

  const affordable = mp4s.filter(variant => (variant.bitrate ?? 0) <= MAX_VIDEO_BITRATE)
  const chosen = affordable.at(-1) ?? mp4s[0]

  return { src: chosen.url, duration: info.duration_millis ?? null }
}

/**
 * photo | video | animated_gif. Every item has a still at media_url_https,
 * which doubles as the poster for the moving ones. Dimensions let a row of
 * several items be laid out before any of them load.
 */
function normalizeMedia(raw) {
  return (raw.extendedEntities?.media ?? [])
    .filter(item => item.media_url_https)
    .map(item => ({
      id: item.media_key ?? item.id_str,
      type: item.type,
      src: item.media_url_https,
      width: item.original_info?.width ?? item.sizes?.large?.w ?? null,
      height: item.original_info?.height ?? item.sizes?.large?.h ?? null,
      video: item.type === 'photo' ? null : pickVideoSource(item.video_info),
    }))
}

/**
 * Tweet text carries t.co links: one per attachment (which renders as the
 * image, so it is dropped) plus any the author wrote (shown readably).
 */
function cleanTweetText(raw) {
  const attachments = new Set(
    (raw.extendedEntities?.media ?? []).map(item => item.url).filter(Boolean)
  )

  let text = raw.text ?? ''

  for (const url of attachments) {
    text = text.replaceAll(url, '')
  }

  for (const { url, display_url: display } of raw.entities?.urls ?? []) {
    if (url && !attachments.has(url)) text = text.replaceAll(url, display ?? url)
  }

  return decodeEntities(text).trim()
}

function normalizeAuthor(author) {
  return {
    name: decodeEntities(author?.name),
    handle: author?.userName ?? '',
    avatar: author?.profilePicture?.replace('_normal.', '_400x400.') || null,
  }
}

/**
 * A tweet is one of three things, and the API says which by what it nests:
 * `retweeted_tweet` means this is a repost of someone else, `quoted_tweet`
 * means it quotes one, and neither means it is the target's own.
 *
 * `depth` stops a malformed payload from recursing forever; X only nests one
 * level deep in practice.
 */
function normalizeTweet(raw, depth = 0) {
  if (!raw || depth > 2) return null

  return {
    id: raw.id,
    url: raw.url || raw.twitterUrl || '',
    date: raw.createdAt,
    text: cleanTweetText(raw),
    media: normalizeMedia(raw),
    author: normalizeAuthor(raw.author),
    stats: {
      replies: raw.replyCount ?? 0,
      retweets: raw.retweetCount ?? 0,
      likes: raw.likeCount ?? 0,
      views: raw.viewCount ?? 0,
    },
    retweeted: normalizeTweet(raw.retweeted_tweet, depth + 1),
    quoted: normalizeTweet(raw.quoted_tweet, depth + 1),
  }
}

async function request(path, signal) {
  let response
  try {
    response = await fetch(`${BASE_URL}${path}`, { signal })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new TwitterApiError('Could not reach the lookup service. Check your connection.', 'network')
  }

  if (response.status === 401 || response.status === 403) {
    throw new TwitterApiError('The lookup service rejected our credentials.', 'auth')
  }

  if (response.status === 429) {
    throw new TwitterApiError('The lookup service is rate limiting us. Try again shortly.', 'rate-limited')
  }

  if (!response.ok) {
    throw new TwitterApiError(`Lookup failed (${response.status}).`, 'http')
  }

  const body = await response.json().catch(() => null)

  // A missing account still comes back as HTTP 200, so `status` is the real
  // signal here — checking response.ok alone would read it as a success.
  if (!body || body.status !== 'success') {
    const message = body?.msg ?? ''

    if (/not found/i.test(message)) {
      throw new TwitterApiError('Not found on X.', 'not-found')
    }

    throw new TwitterApiError(message || 'Lookup failed.', 'api')
  }

  return body
}

export async function fetchProfile(handle, { signal } = {}) {
  const body = await request(`/user/info?userName=${encodeURIComponent(handle)}`, signal)

  if (!body.data) {
    throw new TwitterApiError(`We couldn't find @${handle} on X.`, 'not-found')
  }

  return normalizeProfile(body.data)
}

/**
 * One page of the timeline, newest first. Pass the cursor from the previous
 * page to get the one after it. `nextCursor` is null once there is no more.
 *
 * Takes the account's id (profile.id), not its handle: this is the
 * tweet_timeline endpoint, which pages back through roughly the last 3,200
 * tweets. The handle-based last_tweets endpoint is built on search and, for
 * the account it was tried on, served the first page again after three, so
 * the feed could never get past 60 tweets.
 */
export async function fetchTweets(userId, { cursor, signal } = {}) {
  const params = new URLSearchParams({ userId })
  if (cursor) params.set('cursor', cursor)

  const body = await request(`/user/tweet_timeline?${params}`, signal)
  const next = body.has_next_page ? body.next_cursor : null

  return {
    tweets: (body.data?.tweets ?? []).map(tweet => normalizeTweet(tweet)).filter(Boolean),
    // Being handed back the cursor that was just sent means the same as
    // being handed none.
    nextCursor: next && next !== cursor ? next : null,
  }
}
