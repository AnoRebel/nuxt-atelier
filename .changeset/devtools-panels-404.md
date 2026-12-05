---
"@nuxt-atelier/devtools": patch
---

The Atelier tabs in Nuxt DevTools (schema, migrations, jobs) showed "Not found": the dev server matches its handlers by prefix, so the panels only answered at a literal `/__atelier_devtools/:section`. They now open as intended.
