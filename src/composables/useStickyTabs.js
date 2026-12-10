import { onBeforeUnmount, ref, watch } from 'vue'

/*
 * On a phone the tabs' line stays at the top of the screen once the profile
 * has scrolled away. List and Grid have a line of their own under it, as
 * beside the profile, which scrolls away with the rest. Once it has gone
 * under the tabs, a second pair joins them at the end of their line, so the
 * layout can still be changed from anywhere in the feed.
 *
 * `tabsBar`, `viewLine` and `tweetsBox` are the page's template refs: the
 * tabs' line, List and Grid's own line, and the box the tweets are in.
 */
export function useStickyTabs({ tabsBar, viewLine, tweetsBox, tabletUp, tweetId }) {
  const viewJoinsTabs = ref(false)
  let viewWatcher = null

  // Set up again on the way to and from a tweet's page, where a phone hides
  // the tabs: hidden, they have no height to go under.
  watch([() => viewLine.value?.$el, tabsBar, tabletUp, tweetId], ([line, bar, wide]) => {
    viewWatcher?.disconnect()
    viewWatcher = null
    viewJoinsTabs.value = false

    if (!line || !bar || wide) return

    // Gone means out past the top, under the tabs: not still to come, below.
    const under = bar.offsetHeight
    if (!under) return

    viewWatcher = new IntersectionObserver(
      ([entry]) => {
        viewJoinsTabs.value = !entry.isIntersecting && entry.boundingClientRect.top < under
      },
      { rootMargin: `-${under}px 0px 0px 0px` }
    )
    viewWatcher.observe(line)
  }, { flush: 'post' })

  onBeforeUnmount(() => viewWatcher?.disconnect())

  // Where a feed starts. Beside the profile, that's the top of the page. On a
  // phone the feed is under the profile, so it's where the first tweet stands
  // just under the tabs, or where the page is if it's above that: the profile
  // isn't scrolled back into view, nor away.
  function feedTop() {
    if (tabletUp.value || !tweetsBox.value || !tabsBar.value) return 0

    const start = tweetsBox.value.getBoundingClientRect().top + window.scrollY - tabsBar.value.offsetHeight

    return Math.min(window.scrollY, start)
  }

  /*
   * On a phone, a tap on the tab you're already on goes back to the top of the
   * page, as the current tab does in X's app: the tabs stay at the top of the
   * screen however far down the feed is. A tab is picked on the press itself,
   * before the click comes, so by then the one tapped is always the current
   * one. Whether it already was is noted as the press starts.
   */
  let pressedCurrentTab = null

  function notePressedTab(event) {
    const pressed = event.target.closest?.('[role=tab]')
    pressedCurrentTab = pressed?.getAttribute('aria-selected') === 'true' ? pressed : null
  }

  function backToTop(event) {
    const pressed = pressedCurrentTab
    pressedCurrentTab = null

    if (tabletUp.value || !pressed || event.target.closest?.('[role=tab]') !== pressed) return

    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return { viewJoinsTabs, feedTop, notePressedTab, backToTop }
}
