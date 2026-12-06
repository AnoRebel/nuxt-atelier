---
"nuxt-atelier": minor
---

Image placeholders: until an image loads, `<AtelierImage>` and `<AtelierPicture>` show its dominant colour with a tiny blurred preview, recorded at upload and sent inline with the page. `media.placeholder` chooses `'blur'` (the default), `'color'` or `false`. A background job fills in images uploaded earlier. **Breaking:** the media table has a new `placeholder` column; run `atelier migrate generate` and apply the migration (see [the upgrade notes](https://nuxt-atelier.anorebel.net/getting-started/upgrading#04-image-placeholders-need-a-migration)).
