/**
 * v-shimmer: the shimmer in a picture's box until the picture arrives (see
 * style.css). On an <img>, or on what holds one, such as an avatar, whose
 * root then shimmers behind it. Pictures in a feed load only as they near
 * the screen, so most of them shimmer only once they are scrolled to.
 *
 * It follows the picture's address, so one that changes (the banner of the
 * next profile) shimmers again until the new one is in. A picture that is
 * here already, or won't load at all, never shimmers.
 */
function follow(el) {
  const img = el.tagName === 'IMG' ? el : el.querySelector('img')
  const src = img?.getAttribute('src') ?? ''

  if (el.shimmerSrc === src) return
  el.shimmerSrc = src

  // `complete` is also true for one that failed: nothing more to wait for.
  if (!src || img.complete) {
    el.removeAttribute('data-shimmer')
    return
  }

  // An attribute rather than a class: Vue rewrites the class of an element
  // whose class is bound, and would take a class of ours away with it.
  el.setAttribute('data-shimmer', '')

  const done = () => {
    if (el.shimmerSrc === src) el.removeAttribute('data-shimmer')
  }

  img.addEventListener('load', done, { once: true })
  img.addEventListener('error', done, { once: true })
}

export const vShimmer = {
  mounted: follow,
  updated: follow,
}
