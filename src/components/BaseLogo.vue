<script setup>
import { useId } from 'vue'

defineProps({
  /**
   * Animate the logo as a loader: the smile is painted in from left to
   * right, the eyes open as the brush passes under them, it holds for a
   * beat, then is wiped away in the same direction. Readers who prefer
   * reduced motion get a plain fade instead.
   */
  drawing: { type: Boolean, default: false },
  /**
   * Draw it in the muted text colour instead of the accent, for where it
   * stands in for a missing banner or profile picture.
   */
  muted: { type: Boolean, default: false },
})

// Each logo on the page needs its own mask to point at.
const brushId = useId()
</script>

<template>
  <svg
    :class="[muted ? 'fill-(--ui-text-muted)' : 'fill-primary', drawing && 'drawing']"
    width="240" height="106" viewBox="0 0 240 106" xmlns="http://www.w3.org/2000/svg"
    >
    <!-- The brush: a fat line down the middle of the smile, wide enough to
         cover it at its thickest and running a little past both tips. Only
         what the brush has passed over shows, so the real shape appears
         along its length, with its own varying thickness. -->
    <mask
      v-if="drawing"
      :id="brushId"
      maskUnits="userSpaceOnUse"
      x="-20" y="-20" width="280" height="146"
    >
      <path class="brush" pathLength="1" d="M-9 34C-7.5 33.5 -3.7 31.3 0 31.2C3.7 31.1 9.8 31.4 13.1 33.5C16.3 35.7 17.3 40.7 19.4 44.2C21.5 47.6 23.3 51.6 25.9 54.3C28.5 57.1 31.6 59.9 35 60.7C38.4 61.5 42.6 60.2 46.3 59C50 57.8 53.5 55.5 57.1 53.5C60.6 51.6 64 49.1 67.8 47.3C71.6 45.5 75.6 43.2 79.8 42.7C84 42.2 89 42.8 93 44.2C96.9 45.7 100.3 48.7 103.6 51.4C106.8 54 109.7 57.2 112.5 60.2C115.4 63.2 118 66.4 120.7 69.4C123.4 72.5 126.1 75.6 129 78.5C131.8 81.4 134.7 84.3 137.8 86.9C140.8 89.4 143.9 91.8 147.2 93.8C150.5 95.7 153.9 97.5 157.5 98.6C161 99.7 164.7 100.4 168.4 100.4C172 100.5 175.8 99.9 179.3 98.8C182.7 97.7 186.1 95.9 189.2 93.8C192.4 91.7 195.3 89.1 198 86.3C200.7 83.6 203.2 80.5 205.6 77.3C208 74.1 210.2 70.7 212.3 67.3C214.4 63.8 216.2 60.2 218.1 56.6C219.9 52.9 221.7 49.1 223.3 45.3C224.9 41.5 226.4 37.7 227.8 33.9C229.3 30.1 230.6 26.2 231.9 22.4C233.2 18.5 234.4 14.4 235.6 10.7C236.7 7 237.8 3.4 238.9 0C240 -3.4 241.5 -8.3 242 -10"/>
    </mask>

    <g :mask="drawing ? `url(#${brushId})` : null">
      <path d="M119.579 71.4001C135.727 90.5204 146.56 99.4513 158.477 103.468C162.125 104.7 164.737 105.102 168.989 105.095C172.63 105.082 176.195 104.613 178.993 103.769C199.988 97.4295 218.837 67.9388 236.013 14.5612C240.696 7.1519e-06 240.696 0 238.852 0C237.035 0 236.939 0.227622 232.852 14.2331C210.691 90.1856 172.328 115.566 133.731 79.802C130.276 76.5952 123.83 69.8602 119.415 64.8324C95.0183 37.0423 84.3492 34.3644 59.8295 49.8963C36.0779 64.9396 29.9891 63.2324 17.9967 38.1202C11.613 24.7641 7.93784 22.4142 2.18505 28.0244C-1.28446 31.4187 -0.660496 32.7644 4.3312 32.6305C10.2417 32.4698 12.141 34.2104 18.6549 45.7322C29.9891 65.7764 37.7235 67.1756 60.6181 53.3107C85.8303 38.0465 93.3727 40.363 119.579 71.4001Z"/>
      <path d="M119.579 71.4001C93.3727 40.363 85.8303 38.0465 60.6181 53.3107C37.7235 67.1756 29.9891 65.7764 18.6549 45.7322C12.141 34.2104 10.2417 32.4698 4.3312 32.6305C-0.660496 32.7644 -1.28446 31.4187 2.18505 28.0244C7.93784 22.4142 11.613 24.7641 17.9967 38.1202C29.9891 63.2324 36.0779 64.9396 59.8295 49.8963C84.3492 34.3644 95.0183 37.0423 119.415 64.8324C123.83 69.8602 130.276 76.5952 133.731 79.802C172.328 115.566 210.691 90.1856 232.852 14.2331C236.939 0.227622 237.035 0 238.852 0C240.696 0 240.696 7.1519e-06 236.013 14.5612C218.837 67.9388 199.988 97.4295 178.993 103.769C176.195 104.613 172.63 105.082 168.989 105.095C164.737 105.102 162.125 104.7 158.477 103.468C146.56 99.4513 135.727 90.5204 119.579 71.4001Z"/>
    </g>

    <path class="eye eye-right" d="M176.048 52.3514C176.453 52.1113 177.121 51.8525 178.051 51.5751C178.188 51.0371 178.514 50.4328 179.029 49.7622C179.584 49.1593 180.131 48.6978 180.671 48.3777C181.278 48.0175 182.128 47.6049 183.221 47.1399C184.421 46.7024 185.708 46.2586 187.083 45.8087C188.458 45.3588 189.907 44.9564 191.429 44.6016C193.019 44.2069 194.474 43.8921 195.794 43.6574C196.275 44.4684 196.619 45.5885 196.827 47.0177C197.142 48.4744 197.289 50.0311 197.267 51.6879C197.313 53.3047 197.197 54.8801 196.92 56.4142L191.093 59.0472C189.09 58.5909 187.006 58.2284 184.841 57.9598C182.743 57.6511 180.773 57.4038 178.93 57.2178C177.087 57.0319 175.816 56.9638 175.116 57.0136C174.771 56.1225 174.688 55.2127 174.867 54.2843C175.115 53.3158 175.508 52.6715 176.048 52.3514Z"/>
    <path class="eye" d="M152.759 52.3514C152.354 52.1113 151.687 51.8525 150.757 51.5751C150.62 51.0371 150.294 50.4328 149.779 49.7622C149.224 49.1593 148.677 48.6978 148.137 48.3777C147.529 48.0175 146.679 47.6049 145.587 47.1399C144.387 46.7024 143.099 46.2586 141.724 45.8087C140.35 45.3588 138.901 44.9564 137.378 44.6016C135.788 44.2069 134.333 43.8921 133.013 43.6574C132.533 44.4684 132.189 45.5885 131.981 47.0177C131.665 48.4744 131.518 50.0311 131.54 51.6879C131.495 53.3047 131.61 54.8801 131.887 56.4142C132.097 57.9082 132.413 59.1457 132.835 60.1266C134.018 59.8233 135.644 59.4635 137.715 59.0472C139.717 58.5909 141.801 58.2284 143.967 57.9598C146.065 57.6511 148.035 57.4038 149.878 57.2178C151.72 57.0319 152.992 56.9638 153.692 57.0136C154.037 56.1225 154.12 55.2127 153.94 54.2843C153.693 53.3158 153.299 52.6715 152.759 52.3514Z"/>
    <path class="eye eye-right" d="M199.542 62.7087C199.419 63.6072 199.232 64.3517 198.98 64.9422C198.269 64.7623 197.29 64.5494 196.045 64.3035L199.542 62.7087Z"/>
  </svg>
</template>

<style scoped>
/*
 * One pass takes two seconds: paint (0–45%), hold (45–60%), wipe (60–100%).
 * Both moves run left to right, and nothing shows at either end of the pass,
 * so the jump back to the start is never seen.
 */
.brush {
  fill: none;
  stroke: #fff;
  stroke-width: 16;
  stroke-linecap: round;
  stroke-linejoin: round;
  /* One dash the length of the line, then a gap long enough that the next
     dash never reaches it. */
  stroke-dasharray: 1 3;
  animation: paint 2s infinite both;
}

/* The offsets go a touch past 1 so the brush's round end is clear of the
   line as well, not just its centre. Each move has its own easing: painting
   sets off briskly and settles gently into the finished logo, wiping starts
   slowly and is still moving as it leaves, so the empty moment between
   passes stays short. */
@keyframes paint {
  0%   { stroke-dashoffset: 1.04; animation-timing-function: cubic-bezier(0.3, 0, 0.15, 1); }
  45%  { stroke-dashoffset: 0; }
  60%  { stroke-dashoffset: 0; animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.8); }
  100% { stroke-dashoffset: -1.04; }
}

/* The eyes aren't on the line, so they open and close on their own, timed
   to when the brush is under them. */
.drawing .eye {
  transform-box: fill-box;
  transform-origin: center;
  animation: blink 2s infinite both;
}

/* The right eye and the mark beside it follow a moment after the left. */
.drawing .eye-right {
  animation-delay: 0.1s;
}

@keyframes blink {
  0%, 20%   { opacity: 0; transform: scale(0.8); animation-timing-function: cubic-bezier(0.2, 0, 0.2, 1); }
  36%, 68%  { opacity: 1; transform: scale(1); animation-timing-function: cubic-bezier(0.6, 0, 0.8, 1); }
  82%, 100% { opacity: 0; transform: scale(0.8); }
}

@keyframes fade {
  0%, 100% { opacity: 0.25; }
  50%      { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .drawing {
    animation: fade 1.6s ease-in-out infinite;
  }

  .brush {
    stroke-dasharray: none;
    animation: none;
  }

  .drawing .eye {
    animation: none;
  }
}
</style>
