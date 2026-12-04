---
"nuxt-atelier": patch
---

When a URL is already taken, the error now names the other entry by its title (`title`, `name`, `label`, else its first text field), as editors know it, instead of its id. Entries that move below a parent are named the same way. The id is still used for an entry without a title.
