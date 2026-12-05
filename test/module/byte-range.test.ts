// Range headers read for the media route, and the local driver's range reads
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { byteRange, createLocalDriver } from '../../packages/core/src/runtime/server/media/storage'

describe('byte ranges', () => {
  it('reads one range of a file, in all three forms', () => {
    expect(byteRange('bytes=0-1', 100)).toEqual({ start: 0, end: 1 })
    expect(byteRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 })
    expect(byteRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 })
    expect(byteRange('bytes=-500', 100)).toEqual({ start: 0, end: 99 })
    expect(byteRange('bytes=50-500', 100)).toEqual({ start: 50, end: 99 })
  })

  it('caps an open-ended range at 4 MiB, under serverless body limits', () => {
    expect(byteRange('bytes=0-', 50_000_000)).toEqual({ start: 0, end: 4 * 1024 * 1024 - 1 })
    expect(byteRange('bytes=0-49999999', 50_000_000)).toEqual({ start: 0, end: 49_999_999 }) // asked for exactly
  })

  it('refuses a range past the end, and ignores what it can\'t serve as one range', () => {
    expect(byteRange('bytes=100-', 100)).toBe('unsatisfiable')
    expect(byteRange('bytes=-0', 100)).toBe('unsatisfiable')
    for (const header of [null, '', 'bytes=0-1, 4-5', 'items=0-1', 'bytes=5-2', 'bytes=-', 'bytes=a-b'])
      expect(byteRange(header, 100)).toBeUndefined()
  })

  it('reads only the range from the server\'s disk', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'atelier-range-'))
    try {
      await writeFile(join(dir, 'f'), 'abcdefghij')
      const driver = createLocalDriver(dir)
      const file = (await driver.get('f', { start: 2, end: 4 }))!
      expect([file.size, await new Response(file.stream).text()]).toEqual([3, 'cde'])
    }
    finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
