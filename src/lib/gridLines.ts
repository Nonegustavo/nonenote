/**
 * Keeps every line of text one square of the grid apart, also when the phone's text size changes what
 * a line height turns out to be. Android's WebView can scale a line height given in px with the text
 * size of the phone (a smaller text setting gave lines of 25px for 28px asked), so a bullet whose text
 * wraps put its second line between the dots, and the rows under it slid off them. This measures what
 * a line of a known height really comes to and asks for the inverse, so it comes out right.
 */
export function startGridLines(root: HTMLElement = document.documentElement) {
  if (typeof document === 'undefined' || !document.body) return
  const measure = () => {
    const probe = document.createElement('div')
    probe.setAttribute('aria-hidden', 'true')
    probe.style.cssText = 'position:absolute;visibility:hidden;left:-9999px;top:0;line-height:280px;font-size:16px;margin:0;padding:0;border:0'
    probe.textContent = 'x'
    document.body.appendChild(probe)
    const height = probe.getBoundingClientRect().height
    probe.remove()
    root.style.setProperty('--line-fix', String(lineFix(height, 280)))
  }
  measure()
  // The text size can change while the app sleeps in the background.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') measure()
  })
}

/** What to multiply a line height by so that it comes out as asked; 1 when it already does. */
export function lineFix(measured: number, asked: number): number {
  if (!(measured > 0) || !(asked > 0)) return 1
  const factor = measured / asked
  // A pixel or less either way is rounding, not the phone.
  if (Math.abs(measured - asked) <= 1 || factor < 0.5 || factor > 2) return 1
  return Number((1 / factor).toFixed(4))
}
