---
"@nuxt-atelier/admin": patch
---

The admin's text uses its own typeface again in production builds. In a minified stylesheet, crystal-neuo's `body`, `html` and `:root` rules weren't moved into the admin's shadow root. The admin's text then fell back to the browser's default typeface, usually a serif.
