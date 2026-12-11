import { ref } from 'vue'

import { useBusy } from '@/composables/useBusy'
import { fullSrc } from '@/composables/useViewerSources'

/*
 * Saved under X's own file name, at the best quality X has: the original
 * photo, or the richest video, which can be more than the one played. The
 * file is fetched first, since a link can't make the browser save a file from
 * another site; if that's refused, it opens in a new tab to save from there.
 * Meanwhile the viewer blurs under the drawing logo, and stays open.
 */
export function useViewerDownload(current) {
  const busy = useBusy()
  const downloading = ref(false)

  async function download() {
    const item = current.value
    const url = item.video ? (item.video.best ?? item.video.src) : fullSrc(item)
    downloading.value = true
    const done = busy.start('Downloading')

    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)

      const href = URL.createObjectURL(await response.blob())
      const link = Object.assign(document.createElement('a'), {
        href,
        // A banner's address ends in its size, no file name, so it brings one.
        download: item.name ?? new URL(url).pathname.split('/').pop(),
      })

      link.click()
      // Not at once: some browsers haven't begun saving yet.
      setTimeout(() => URL.revokeObjectURL(href), 30_000)
    } catch {
      window.open(url, '_blank', 'noopener')
    } finally {
      downloading.value = false
      done()
    }
  }

  return { downloading, download }
}
