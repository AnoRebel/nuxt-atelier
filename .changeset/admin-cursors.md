---
"@nuxt-atelier/admin": patch
"@nuxt-atelier/editor": patch
---

The pointer now matches what a press does:
- a hand on everything that acts, checkboxes and radio options included;
- not-allowed on disabled controls;
- progress on a busy button;
- grab, then grabbing, on what can be dragged.

In the media library, a drop that would do nothing (a folder onto itself, a folder inside it or the folder it's in, or files onto the folder they're in) shows the "no drop" cursor and isn't outlined.
