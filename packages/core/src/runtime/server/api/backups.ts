// Backups, for administrators (a backup holds password hashes):
//   GET   /api/_atelier/backups          the backups in storage, newest first: [{ name, size }]
//   POST  /api/_atelier/backups          queues a backup now; it runs with the next background jobs: { job }
//   GET   /api/_atelier/backups/<name>   downloads one, to restore with `atelier import <file>`
import { defineEventHandler } from 'nuxt/server'
import { ADMIN_ROLE } from '../../shared/policy'
import { BACKUP_JOB, BACKUP_NAME, BACKUP_PREFIX, listBackups } from '../backup'
import { apiError } from '../errors'
import { assertMigrated, audit, requireUser, useAtelierJobs, useAtelierStorage } from '../index'
import { segments } from '../content-access'

export default defineEventHandler(async (event) => {
  const [name, ...rest] = segments(event, '/api/_atelier/backups')
  const method = event.req.method
  if (rest.length)
    throw apiError(404, 'Not found')
  const user = await requireUser(event)
  if (user.role !== ADMIN_ROLE)
    throw apiError(403, 'Only administrators can manage backups')
  const storage = await useAtelierStorage()
  if (!name && method === 'GET') {
    const backups = await listBackups(storage)
    if (!backups)
      throw apiError(501, `The "${storage.name}" storage driver can't list files`)
    return backups
  }
  if (!name && method === 'POST') {
    await assertMigrated()
    const id = await (await useAtelierJobs()).enqueue(BACKUP_JOB, { manual: true })
    await audit(event, { action: 'backup.requested', actorId: user.id })
    return { job: id }
  }
  if (name && method === 'GET') {
    const file = BACKUP_NAME.test(name) ? await storage.get(BACKUP_PREFIX + name) : undefined
    if (!file)
      throw apiError(404, `No backup "${name}"`)
    await audit(event, { action: 'backup.downloaded', actorId: user.id, target: { type: 'backup', id: name } })
    return new Response(file.stream, { headers: {
      'content-type': 'application/gzip',
      'content-length': String(file.size),
      'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'no-store',
    } })
  }
  throw apiError(method === 'GET' || method === 'POST' ? 404 : 405, method === 'GET' || method === 'POST' ? 'Not found' : `${method} isn't allowed here`)
})
