// Right-to-left scripts: Hebrew, Arabic and its extensions, and their
// presentation forms.
const RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/
// Any letter at all, so the first one decides, as `dir="auto"` does.
const LETTER = /\p{L}/u

/**
 * Whether a tweet's text (its `parts`) reads right to left, by its first
 * letter outside links and mentions, which are Latin whatever the language.
 * Null when it has no such letter (only media, links or emoji).
 */
export function isRtl(parts) {
  for (const part of parts) {
    if (part.to || part.href) continue

    const letter = part.text.match(LETTER)?.[0]
    if (letter) return RTL.test(letter)
  }

  return null
}
