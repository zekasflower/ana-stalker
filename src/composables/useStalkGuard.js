import { ref } from 'vue'

/**
 * Client-side brakes for the lookup form.
 *
 * These stop accidental double-submits, runaway loops and unsophisticated
 * bots. They are NOT a security boundary: every line here runs in the
 * visitor's browser and can be edited out. The key itself stays server-side
 * (see src/api/twitter.js), but /api/twitter is open to anyone who calls it,
 * so a real spending limit has to live in whatever serves that path.
 *
 * Only form lookups pass through here. Timeline pages and direct loads of
 * /target/:username spend credits without being counted.
 */

const STORAGE_KEY = 'stalk:lookups'

// The short window stops mashing; the long one caps what one browser can spend.
const WINDOWS = [
  { ms: 60_000, max: 8, message: 'Too many lookups in the last minute.' },
  { ms: 60 * 60_000, max: 40, message: 'Too many lookups in the last hour.' },
]

const LONGEST_WINDOW = Math.max(...WINDOWS.map(limit => limit.ms))

// Nobody reads the page, types a handle and submits it faster than this.
const MIN_FILL_MS = 1_200

function readHits() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return [] // storage disabled or private mode
  }
}

function writeHits(hits) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(hits))
  } catch {
    // Not worth breaking the form over.
  }
}

export function useStalkGuard() {
  const readyAt = Date.now() + MIN_FILL_MS

  // Bound to an off-screen field a human never sees, let alone fills.
  const honeypot = ref('')

  function looksAutomated() {
    return honeypot.value !== '' || Date.now() < readyAt
  }

  /** An error message when the caller should back off, otherwise null. */
  function throttle() {
    const now = Date.now()
    const recent = readHits().filter(at => now - at < LONGEST_WINDOW)

    for (const limit of WINDOWS) {
      const hits = recent.filter(at => now - at < limit.ms)
      if (hits.length >= limit.max) return limit.message
    }

    return null
  }

  /** Record an outbound request. Every one of these costs a credit. */
  function record() {
    const now = Date.now()
    writeHits([...readHits().filter(at => now - at < LONGEST_WINDOW), now])
  }

  return { honeypot, looksAutomated, throttle, record }
}
