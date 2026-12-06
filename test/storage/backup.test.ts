import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { createGunzip } from 'node:zlib'
import { expect, it } from 'vitest'
import { importContent } from '../../packages/core/src/cli/transfer'
import { BACKUP_PREFIX, listBackups, writeBackup } from '../../packages/core/src/runtime/server/backup'
import { createEntryStore } from '../../packages/core/src/runtime/server/db/store'
import { createLocalDriver } from '../../packages/core/src/runtime/server/media/storage'
import * as f from '../../packages/core/src/runtime/shared/fields'
import { connectEngine, createTables } from './env'

const schema = { collections: { notes: { fields: { title: f.text() } } }, singletons: {} }
const dir = mkdtempSync(join(tmpdir(), 'atelier-backup-'))
const schemaFile = join(dir, 'schema.json')
writeFileSync(schemaFile, JSON.stringify(schema))

async function database(name: string) {
  const url = `file:${join(dir, name)}`
  const driver = await connectEngine(url)
  await createTables(driver, url, schemaFile)
  return driver
}

it('writes gzipped exports to storage, keeps the newest, and one restores with the importer', async () => {
  const source = await database('source.sqlite')
  const storage = createLocalDriver(join(dir, 'uploads'))
  await createEntryStore(source, schema).save('notes', { data: { title: 'Kept' } })

  const names: string[] = []
  for (let i = 0; i < 3; i++) {
    names.push((await writeBackup(source, schema, storage, { keep: 2 })).name)
    await new Promise(resolve => setTimeout(resolve, 5)) // names are to the millisecond
  }
  expect((await listBackups(storage))!.map(b => b.name)).toEqual([names[2], names[1]]) // newest first, oldest deleted
  expect(readdirSync(join(dir, 'uploads', BACKUP_PREFIX))).toHaveLength(2)

  const target = await database('target.sqlite')
  const file = (await storage.get(BACKUP_PREFIX + names[2]))!
  const counts = await importContent(target, schema, Readable.fromWeb(file.stream as never).pipe(createGunzip()))
  expect(counts).toMatchObject({ atelier_c_notes: 1 })
  expect((await createEntryStore(target, schema).list('notes', {})).items.map(e => e.data.title)).toEqual(['Kept'])
  await source.close()
  await target.close()
})

it('leaves out the groups a backup excludes, never content', async () => {
  const source = await database('excluded.sqlite')
  const storage = createLocalDriver(join(dir, 'excluded'))
  await createEntryStore(source, schema).save('notes', { data: { title: 'Kept' } })
  const { counts } = await writeBackup(source, schema, storage, { keep: 1, exclude: ['users', 'logs', 'revisions'] })
  expect(Object.keys(counts)).toContain('atelier_c_notes')
  expect(Object.keys(counts)).toContain('atelier_media')
  for (const table of ['atelier_users', 'atelier_passkeys', 'atelier_tokens', 'atelier_audit', 'atelier_revisions', 'atelier_sessions'])
    expect(Object.keys(counts)).not.toContain(table)
  await source.close()
})
