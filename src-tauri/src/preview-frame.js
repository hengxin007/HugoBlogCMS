(() => {
  if (window === window.top || window.parent !== window.top) return
  if (location.protocol !== 'http:' || location.hostname !== '127.0.0.1' || !location.port) return
  const parentOrigin = location.ancestorOrigins[0]
  if (!['http://tauri.localhost', 'https://tauri.localhost', 'http://127.0.0.1:1420'].includes(parentOrigin)) return

  const send = (type, details = {}) => {
    window.parent.postMessage({ channel: 'hugo-cms-preview', type, url: location.href, ...details }, parentOrigin)
  }
  const reportLocation = () => send('location')
  for (const event of ['pageshow', 'popstate', 'hashchange']) {
    window.addEventListener(event, reportLocation)
  }
  // Right-clicks in a cross-origin iframe do not reach the application window.
  document.addEventListener('contextmenu', event => {
    if (!event.isTrusted) return
    event.preventDefault()
    send('contextmenu', { x: event.clientX, y: event.clientY })
  }, true)

  const normalizeText = value => String(value || '').replace(/\s+/g, ' ').trim().toLowerCase()
  window.addEventListener('message', event => {
    if (event.origin !== parentOrigin) return
    const message = event.data
    if (!message || message.channel !== 'hugo-cms-preview' || message.type !== 'scroll-sync') return

    const headingText = normalizeText(message.headingText)
    if (headingText) {
      const container = document.querySelector('article, main') || document.body
      const headings = container.querySelectorAll('h1, h2, h3, h4, h5, h6')
      for (const node of headings) {
        const text = normalizeText(node.textContent)
        if (text && (text === headingText || text.includes(headingText) || headingText.includes(text))) {
          node.scrollIntoView({ behavior: 'smooth', block: 'start' })
          return
        }
      }
    }

    if (typeof message.ratio === 'number' && Number.isFinite(message.ratio)) {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
      const clamped = Math.max(0, Math.min(1, message.ratio))
      window.scrollTo({ top: clamped * maxScroll, behavior: 'auto' })
    }
  })
})()
