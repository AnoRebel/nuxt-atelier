---
"nuxt-atelier": minor
"@nuxt-atelier/admin": minor
---

The media library works as a file manager.

- **API:** `GET /api/_atelier/media` takes `folder` and `deep=true` to list one folder, or that folder and every folder inside it. New endpoints `POST /media/move`, `/media/copy` and `/media/delete` act on many files in one request, and `POST /media/folders/move` moves or renames a folder along with the folders and files inside it.
- **Admin, top level:** **Files**, the top level, now shows only the files that aren't in a folder. A search or filter looks in the open folder and every folder inside it, and shows which folder each result is in.
- **Admin, actions:**
  - Files and folders have right-click menus. A file's menu has details, open in a new tab, copy link, download, select, move, copy, duplicate and delete. A folder's menu has open, upload here, new folder inside, rename, move, and delete (only when it's empty).
  - Dragging files onto a folder, or onto the path at the top, moves them. Holding Ctrl or Alt copies them instead. Folders can be dragged into other folders.
  - Files can be selected with their checkboxes, Ctrl/⌘-click, Shift-click or Ctrl+A. A bar then moves, copies or deletes the selection.
  - The list can be sorted by date, name or size.
