// What the admin builds itself from: the content types the caller may read, with their fields (validators
// left out, fields the caller can't read removed), what the caller may do with each, the blocks, the
// locales, the admin areas the caller manages (with the role names, to those who manage users or roles), and
// the most entries a page may hold.
//   GET /api/_atelier/schema
import type { Capability, ContentAction } from '../../shared/policy'
import { defineEventHandler } from 'nuxt/server'
import { serialiseFields } from '../../shared/fields'
import { adapterTypes } from '../content-adapters'
import { caller, limits } from '../content-access'
import { apiError } from '../errors'
import { ADMIN_ROLE } from '../../shared/policy'
import { atelierSites, siteLocales, useAtelierAuth, useAtelierRoles, useAtelierSchema, useAtelierSiteRoles } from '../index'

const ACTIONS: ContentAction[] = ['create', 'read', 'update', 'delete', 'publish', 'comment']
const CAPABILITIES: Capability[] = ['users', 'roles', 'settings', 'media', 'redirects', 'forms', 'ai']
const json = (value: unknown) => JSON.parse(serialiseFields(value)) // functions and Standard Schemas dropped

export default defineEventHandler(async (event) => {
  if (event.req.method !== 'GET')
    throw apiError(405, 'Method not allowed')
  const who = await caller(event)
  const schema = await useAtelierSchema()
  const { collections, singletons, blocks } = schema
  // the site's own locales, when it has them
  const own = siteLocales(who.site)
  const locales = { ...schema.locales, ...own.codes && { codes: own.codes }, ...own.default && { default: own.default } }
  const { principal: user, policy } = who

  const type = (name: string, definition: { fields: Record<string, unknown>, route?: unknown, localized?: unknown, versioned?: boolean, admin?: unknown }) => {
    const { hidden, readOnly } = policy.fields(user, name)
    return {
      name,
      fields: json(Object.fromEntries(Object.entries(definition.fields).filter(([key]) => !hidden.has(key)))),
      readOnly: [...readOnly],
      can: Object.fromEntries(ACTIONS.map(action => [action, policy.can(user, action, name)])) as Record<ContentAction, boolean>,
      ownOnly: ACTIONS.filter(action => policy.ownOnly(user, action, name)),
      routable: definition.route !== undefined,
      localized: Boolean(definition.localized),
      versioned: definition.versioned === true,
      revisions: true,
      ...definition.admin ? { admin: json(definition.admin) } : {},
    }
  }

  // types an adapter serves (content-adapters.ts), for signed-in users it lets read: edited through it, with
  // only what it supports (no history without revisions, no publishing or deleting)
  const served = user.id
    ? (await Promise.all([...adapterTypes()].filter(([name]) => !collections[name] && !singletons[name]).map(async ([name, { adapter, kind, preview }]) => {
        const ref = { kind, name }
        const can = await adapter.permissions(ref, { user })
        if (!can.read)
          return undefined
        return {
          kind,
          type: {
            name,
            fields: json(await adapter.getFieldConfig(ref)),
            readOnly: [],
            can: { create: kind === 'collection' && can.update, read: true, update: can.update, delete: false, publish: false, comment: false },
            ownOnly: [],
            routable: !!preview,
            localized: false,
            versioned: false,
            revisions: adapter.capabilities.revisions,
            adapter: adapter.name,
            blockTypes: (await adapter.listBlockTypes()).map(b => b.type),
          },
        }
      }))).filter(t => !!t)
    : []

  const capabilities = CAPABILITIES.filter(capability => policy.can(user, 'manage', capability))
  // the roles a user can be given, for those who manage users or roles
  const roles = capabilities.includes('users') || capabilities.includes('roles')
    ? (await (await useAtelierRoles()).list()).filter(r => r.name !== 'public').map(r => ({ name: r.name, ...r.role.label ? { label: r.role.label } : {} }))
    : undefined

  // with sites: this one, and the ones the user may switch to (administrators: all)
  const configured = atelierSites()
  const signedIn = who.site.scoped && user.id ? await (await useAtelierAuth()).getUser(event) : null
  const reachable = !signedIn
    ? []
    : signedIn.role === ADMIN_ROLE ? Object.keys(configured) : Object.keys(await (await useAtelierSiteRoles()).of(signedIn.id))
  return {
    user: { id: user.id, role: user.role },
    ...who.site.scoped ? { site: who.site.name, sites: reachable.map(name => ({ name, label: configured[name]?.label ?? name })) } : {},
    capabilities,
    ...roles ? { roles } : {},
    locales,
    collections: Object.entries(collections)
      .filter(([name]) => policy.can(user, 'read', name))
      .map(([name, definition]) => ({ ...type(name, definition), ...definition.labels ? { labels: definition.labels } : {} }))
      .concat(served.filter(t => t.kind === 'collection').map(t => t.type) as never[]),
    singletons: Object.entries(singletons)
      .filter(([name]) => policy.can(user, 'read', name))
      .map(([name, definition]) => ({ ...type(name, definition), ...definition.label ? { label: definition.label } : {} }))
      .concat(served.filter(t => t.kind === 'singleton').map(t => t.type) as never[]),
    blocks: json(blocks),
    maxPageSize: limits().maxPageSize,
  }
})
