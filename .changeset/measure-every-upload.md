---
"nuxt-atelier": patch
---

Images uploaded from server code (`useAtelierMedia().upload()`, as seed and import scripts do) get their width, height and placeholder at once, like admin uploads; before, only the upload endpoint measured them. `<AtelierImage>` and `<AtelierPicture>` no longer render an empty `style=""` on images without a placeholder.
