// Native browser hover label (the `title` tooltip) for an element; empty text removes it.
// HTML elements take a `title` attribute; SVG elements ignore that and need a <title> child instead.
export function setHoverTitle(el, text) {
    if (!el) return
    if (el instanceof SVGElement) {
        let t = Array.from(el.children).find(c => c.tagName.toLowerCase() === 'title')
        if (!text) { if (t) t.remove(); return }
        if (!t) {
            t = document.createElementNS('http://www.w3.org/2000/svg', 'title')
            el.insertBefore(t, el.firstChild)
        }
        t.textContent = text
    } else if (text) el.setAttribute('title', text)
    else el.removeAttribute('title')
}
