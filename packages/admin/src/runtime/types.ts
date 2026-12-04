// What the admin reads from the CMS API (see nuxt-atelier's api/schema.ts and the collection endpoints).
import type { BlockSchema } from '#atelier/shared/blocks'
import type { Field, Fields } from '#atelier/shared/fields'

export type { Field, Fields }
export type ContentAction = 'create' | 'read' | 'update' | 'delete' | 'publish' | 'comment'
export type Capability = 'users' | 'roles' | 'settings' | 'media' | 'redirects' | 'forms' | 'ai'

interface ContentType {
  name: string
  fields: Fields
  /** Fields the user may read but not change. */
  readOnly: string[]
  can: Record<ContentAction, boolean>
  /** Of the allowed actions, those limited to the user's own entries. */
  ownOnly: ContentAction[]
  routable: boolean
  localized: boolean
  versioned: boolean
  /** Whether it keeps a history (false: its content adapter has none). */
  revisions?: boolean
  /** The content adapter serving it, when it's not in the database (an external backend). */
  adapter?: string
  /** An adapter-served type's block types: the ones the editor offers. */
  blockTypes?: string[]
  admin?: { icon?: string, group?: string, columns?: string[], sort?: string }
}
export interface CollectionType extends ContentType { labels?: { singular?: string, plural?: string } }
export interface SingletonType extends ContentType { label?: string }

export interface AdminSchema {
  user: { id: string, role: string }
  capabilities: Capability[]
  /** The roles a user can be given; sent to those who manage users or roles. */
  roles?: { name: string, label?: string }[]
  locales: { codes: string[], default: string, fallback: Record<string, string[]> }
  collections: CollectionType[]
  singletons: SingletonType[]
  blocks: Record<string, BlockSchema>
  /** With several sites: the one the admin works on, and the ones the user may switch to. */
  site?: string
  sites?: { name: string, label: string }[]
  /** The most entries one page may hold (`limits.maxPageSize`). */
  maxPageSize?: number
}

export interface AdminUser { id: string, email: string, name?: string | null, role: string }

export interface Entry {
  id: string
  version: number
  createdAt: string
  updatedAt: string
  createdBy: string | null
  path?: string | null
  publishedVersion: number | null
  locale?: string
  translations?: Record<string, string>
  data: Record<string, unknown>
  /** The media items the entry's fields name, for previews. */
  media?: Record<string, import('#atelier/shared/query').MediaSummary>
}
export interface EntryList { items: Entry[], total: number, next: string | null }

/** An API error, as the CMS answers it: a status, a message, a stable `code` and details. */
export interface AdminApiError {
  status: number
  message: string
  code?: string
  /** Validation errors by field path. */
  errors?: { path: string, message: string }[]
  /** Fields the user isn't allowed to change. */
  fields?: string[]
}

export interface ContentPermission {
  actions: ContentAction[]
  ownOnly?: ContentAction[]
  hidden?: string[]
  readOnly?: string[]
}
export interface Role {
  label?: string
  capabilities?: Capability[]
  content?: Record<string, ContentPermission>
}
/** `code` roles come from server/atelier/roles.ts and can't be edited in the admin; `admin` is built in. */
export interface RoleEntry { name: string, role: Role, source: 'builtin' | 'code' | 'database' }

/**
 * AI assist's admin parts (from @nuxt-atelier/ai, through `#atelier-admin-ai`): actions shown only while
 * `enabled()` (an adapter is set up and the user has the `ai` capability).
 */
export interface AdminAi {
  enabled: () => import('vue').Ref<boolean>
  /** Rewrite, shorten, expand, translate a text field: `{ type, field, value, locale?, locales }`, emits `apply`. */
  TextActions: import('vue').Component
  /** Alt text for an image: `{ media }`, emits `apply`. */
  AltText: import('vue').Component
  /** SEO title and description: `{ type, id }`, emits `apply` with `{ title, description }`. */
  Seo: import('vue').Component
  /** The assistant, for a request typed in the command palette: `{ request }`, emits `close`. */
  Assistant: import('vue').Component
}
