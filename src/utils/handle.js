import * as v from 'valibot'

// Paths on x.com that aren't user profiles
const RESERVED = new Set([
  'home', 'explore', 'search', 'settings', 'notifications', 'messages',
  'i', 'intent', 'compose', 'login', 'signup', 'about', 'tos', 'privacy',
])

const PROFILE_URL = /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:twitter|x)\.com\/(?:#!\/)?([^/?#]+)/i

/** Reduce a profile link or an @mention down to a bare handle. */
export function toHandle(input) {
  let value = String(input ?? '').trim()

  const match = value.match(PROFILE_URL)
  if (match) value = match[1]

  return value.replace(/^@/, '').replace(/\/+$/, '').split(/[?#]/)[0]
}

/**
 * Every lookup costs a credit, so anything that can't be a real handle is
 * rejected here rather than by the API.
 */
export const accountSchema = v.pipe(
  v.string(),
  v.trim(),
  v.nonEmpty('Enter a username or profile link'),
  v.transform(toHandle),
  v.check(
    handle => !RESERVED.has(handle.toLowerCase()),
    'That is a Twitter system page, not a profile'
  ),
  v.regex(
    /^[A-Za-z0-9_]{1,15}$/,
    'Usernames are 1–15 characters: letters, numbers, underscores'
  )
)
