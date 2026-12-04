---
"nuxt-atelier": minor
"@nuxt-atelier/admin": minor
---

The admin's pager (crystal-neuo's Pagination) has First, Previous, Next and Last buttons along with the page numbers, all labelled in the admin's language. The schema endpoint now sends `maxPageSize`, so the rows-per-page choices stop at the server's limit and a remembered size above it is lowered. The dashboard's **Customize** dialog no longer offers recent activity to people who can't see it. Toolbars use crystal-neuo's `cn-field-row`, so a button lines up with labelled fields again. crystal-neuo is now 4.7.0.
