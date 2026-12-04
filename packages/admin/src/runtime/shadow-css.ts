// crystal-neuo's stylesheet targets the document (`:root`, `html`, `body`); the admin renders in a shadow
// root, where those match nothing. This rewrites them to the shadow root's own: `:host`, and the admin's
// root element.
const ROOT = '[data-atelier-admin]'

/** `css`, with its document selectors pointed at the admin's shadow root. */
export function forShadowRoot(css: string): string {
  return css
    .replace(/(^|[\s,({}]):root\b/gm, '$1:host')
    .replace(/(^|[\s,({}])html:has\(/gm, `$1${ROOT}:has(`)
    .replace(/(^|[\s,({}])html(?=\s*[{,])/gm, '$1:host')
    .replace(/(^|[\s,({}])body(?=\s*[{,[])/gm, `$1${ROOT}`)
    .replace(/(^|[\s,({}])body(?=\s+\[)/gm, `$1${ROOT}`)
}
