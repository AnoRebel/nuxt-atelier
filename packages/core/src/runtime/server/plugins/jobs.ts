// Nuxt Atelier's own background jobs.
import type { Scheduled } from '../schedule'
import type { Message } from '../webhooks'
import { singleSite, useAtelierAudit, useAtelierDatabase, useAtelierEntries, useAtelierJobs, useAtelierMedia, useAtelierSchema, useAtelierServerConfig, useAtelierStorage, useAtelierWebhooks } from '../index'
import type { ExportGroup } from '../backup'
import { BACKUP_JOB, isExportGroup, writeBackup } from '../backup'
import { imageInfo } from '../media/images'
import { defineJob } from '../jobs'
import { defineMailJob } from '../mail'
import { runScheduled, SCHEDULE_JOB } from '../schedule'
import { runDelivery, WEBHOOK_JOB } from '../webhook-jobs'
import { logger } from '../logger'

const DAY = 24 * 3600_000

export default () => {
  // revision retention: see `revisions.keep` and `revisions.days`
  defineJob('atelier:revisions:prune', async () => {
    const { keep, days } = (useAtelierServerConfig() as unknown as { revisions: { keep: number, days: number } }).revisions
    // versions scheduled to be published stay, however old
    const scheduled = await (await useAtelierJobs()).list({ name: SCHEDULE_JOB, limit: 100_000 })
    // (a site's own singleton keeps its revisions under `name@site`)
    const pinned = scheduled.map(j => j.payload as unknown as Scheduled).filter(s => s.version !== undefined).map(s => ({ source: s.type, sourceId: s.singleton && s.site ? `${s.id}@${s.site}` : s.id, version: s.version! }))
    // revisions aren't per site: any site's store prunes them all
    await (await useAtelierEntries(singleSite)).pruneRevisions({ keep, olderThan: new Date(Date.now() - days * DAY), pinned })
    await (await useAtelierWebhooks()).pruneDeliveries(new Date(Date.now() - 30 * DAY)) // the webhook delivery log keeps 30 days
    await (await useAtelierMedia(singleSite)).discardUploadsBefore( // uploads in progress aren't per site
      new Date(Date.now() - DAY)) // resumable uploads left for a day
  }, { every: DAY })

  // backups: see `backups.every` and `backups.keep`; `{ manual: true }` is one an administrator asked for
  const backups = (useAtelierServerConfig() as unknown as { backups: { every: number, keep: number, exclude: ExportGroup[] } }).backups
  defineJob<{ manual?: boolean }>(BACKUP_JOB, async ({ manual }) => {
    if (!backups.every && !manual)
      return // turned off since it was queued
    const { name, counts } = await writeBackup(await useAtelierDatabase(), await useAtelierSchema(), await useAtelierStorage(), { keep: backups.keep, exclude: (backups.exclude ?? []).filter(isExportGroup) })
    logger.info(`Backup ${name}: ${Object.values(counts).reduce((a, b) => a + b, 0)} rows`)
  }, { every: backups.every * 3600_000 })

  // placeholders for images uploaded before they were recorded, a batch an hour (new uploads get theirs at once)
  defineJob('atelier:media:placeholders', async () => {
    const library = await useAtelierMedia(singleSite) // media isn't per site here
    for (const item of await library.unmeasured(25)) {
      const info = await imageInfo(library.storage, item)
      if (!info)
        return // no sharp on this server
      await library.setMeasured(item.id, info)
    }
  }, { every: 3600_000 })

  // webhook deliveries, retried with the queue's backoff
  defineJob<{ webhookId: string, message: Message }>(WEBHOOK_JOB, (payload, job) => runDelivery(payload, job.attempts))

  // email (notifications), retried with the queue's backoff
  defineMailJob()

  // scheduled publishing and unpublishing
  defineJob<Scheduled>(SCHEDULE_JOB, async job => runScheduled(await useAtelierEntries(job.site ? { name: job.site, scoped: true } : singleSite), await useAtelierAudit(), job))
}
