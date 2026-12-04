---
"nuxt-atelier": patch
---

Turso and other libSQL servers are now tested: the storage tests and CI run every engine test against the libSQL server. Database errors no longer show the token in a Turso URL (`?authToken=`): like a password, it's shown as `***`.
