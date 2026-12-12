/*
 * Visits from Israel are turned down twice. vercel.json refuses any request
 * whose address Vercel places there, before the app or a lookup runs. That
 * misses someone on a VPN, so the app also looks at the device's own clock:
 * one set to Israel's time zone gets the blocked page (BaseLayout) at every
 * address, and no page that looks anything up is opened.
 *
 * Asia/Jerusalem is the zone's name; the other two are older names for it
 * that a device may still give.
 */
const ISRAEL = ['Asia/Jerusalem', 'Asia/Tel_Aviv', 'Israel']

function timeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    return ''
  }
}

export const blocked = ISRAEL.includes(timeZone())
