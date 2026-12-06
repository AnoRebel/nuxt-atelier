---
"nuxt-atelier": minor
"@nuxt-atelier/admin": patch
"@nuxt-atelier/storage-s3": minor
"@nuxt-atelier/storage-vercel-blob": minor
---

Scheduled backups. With `backups: { every: 24, keep: 7 }`, a background job writes a gzipped export of the database (as `atelier export` does) to the media storage under `atelier-backups/`, and keeps the newest seven; `backups.exclude` leaves out groups like `logs`, `jobs` or `users`, as `atelier export --exclude` now does. Administrators can start a backup, list backups and download one through `/api/_atelier/backups`, then restore it with `atelier import`. Storage drivers gain an optional `list(prefix)`; the local, S3 and Vercel Blob drivers implement it. The backup docs now list everything an export holds: every table but sessions and rate-limit counters.
