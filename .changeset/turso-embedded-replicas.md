---
"nuxt-atelier": minor
---

Turso embedded replicas. Add `&replica=<file>` (and optionally `&syncInterval=<seconds>`, 60 by default) to a `libsql:` database URL. Pages then read from a local copy of the database, while saves go to Turso and come straight back into the copy. The copy is brought up to date when the server starts, then every `syncInterval` seconds. The `atelier` command ignores the replica and works on Turso directly.
