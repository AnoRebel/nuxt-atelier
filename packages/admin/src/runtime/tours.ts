// Guided tours (driver.js): one for the dashboard and the shell, one for a collection's list, one for an
// entry. Each starts by itself the first time a person opens that page (remembered in their browser), and
// "Show me around" in the account menu plays the current page's again (not by itself in automated browsers). App config turns them off
// (`atelierAdmin.tours: false`) or keeps them to the menu (`tours: { auto: false }`).
//
// driver.js draws on the page's <body>, outside the admin's shadow root: the steps point at the admin's
// elements themselves, its stylesheet is on the page only while a tour runs, and the popover takes the
// admin's tokens so it follows the theme.
import type { Config, DriveStep } from 'driver.js'
import css from 'driver.js/dist/driver.css?inline'
import { useAppConfig } from '#imports'

export type TourName = 'home' | 'list' | 'entry'
export interface TourOptions { auto?: boolean }

/** Each tour's steps: the element (`data-tour`, or a selector) and the text's key (`tour.<tour>.<step>`). */
const TOURS: Record<TourName, [string, string][]> = {
  home: [
    ['nav', '[data-tour="nav"]'],
    ['search', '[data-tour="search"]'],
    ['notifications', '[data-tour="notifications"]'],
    ['appearance', '[data-tour="appearance"]'],
    ['drafts', '[data-widget="drafts"]'],
    ['account', '[data-tour="account"]'],
    ['help', '[data-tour="help"]'],
  ],
  list: [
    ['new', '[data-tour="new"]'],
    ['search', '.app-search'],
    ['status', '[data-tour="status"]'],
    ['columns', '[data-tour="columns"]'],
    ['select', '.app-list-table tbody tr[aria-selected] td:first-child'],
  ],
  entry: [
    ['fields', '#atelier-entry-form .cn-field'],
    ['save', '[data-tour="save"]'],
    ['publish', '[data-tour="publish"]'],
    ['details', '.app-inspector-toggle'],
    ['more', '[data-more]'],
    ['draft', '[data-preview]'],
    ['preview', '[data-visual-editor]'],
  ],
}
const SEEN = 'atelier-admin-tours'
const THEME = ['--surface-raised-1', '--content-primary', '--content-secondary', '--content-on-accent', '--accent-primary-base', '--border-subtle', '--radius-lg', '--radius-md', '--shadow-lg', '--font-family-ui', '--type-body-sm', '--type-h6']

export function tourOptions(): TourOptions | false {
  const tours = (useAppConfig() as { atelierAdmin?: { tours?: TourOptions | boolean } }).atelierAdmin?.tours
  return tours === false ? false : { auto: true, ...typeof tours === 'object' ? tours : {} }
}

function seen(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(SEEN) ?? '[]')
    return Array.isArray(list) ? list : []
  }
  catch {
    return []
  }
}
export const hasSeen = (name: TourName) => seen().includes(name)
function markSeen(name: TourName) {
  try {
    localStorage.setItem(SEEN, JSON.stringify([...new Set([...seen(), name])]))
  }
  catch {
    // storage blocked: the tour may start again next time
  }
}

const visible = (el: Element | null): el is HTMLElement => !!el && (el as HTMLElement).getClientRects().length > 0

/** Plays `name`'s tour over `root` (the admin's root element), skipping steps whose element isn't shown. */
export async function startTour(name: TourName, root: HTMLElement, t: (key: string, params?: Record<string, unknown>) => string) {
  markSeen(name)
  const steps: DriveStep[] = TOURS[name].flatMap(([step, selector]) => {
    const element = [...root.querySelectorAll(selector)].find(visible)
    return element ? [{ element, popover: { title: t(`tour.${name}.${step}.title`), description: t(`tour.${name}.${step}.body`) } }] : []
  })
  if (!steps.length)
    return
  const { driver } = await import('driver.js')
  const style = Object.assign(document.createElement('style'), { textContent: css + TOUR_CSS })
  style.dataset.atelierAdminTour = ''
  document.head.append(style)
  const theme = getComputedStyle(root)
  const config: Config = {
    steps,
    showProgress: steps.length > 1,
    progressText: t('tour.progress', { current: '{{current}}', total: '{{total}}' }),
    nextBtnText: t('tour.next'),
    prevBtnText: t('tour.previous'),
    doneBtnText: t('tour.done'),
    closeBtnLabel: t('tour.close'),
    popoverClass: 'atelier-tour',
    stagePadding: 6,
    stageRadius: 10,
    overlayOpacity: 0.55,
    disableActiveInteraction: true,
    smoothScroll: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    animate: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    onPopoverRender: (popover) => {
      for (const token of THEME)
        popover.wrapper.style.setProperty(token, theme.getPropertyValue(token))
    },
    onDestroyed: () => style.remove(),
  }
  driver(config).drive()
}

// above the admin (fixed over the page at nearly the highest z-index); the popover in the admin's look (the tokens are copied onto it: the page's <body> doesn't have them)
const TOUR_CSS = `
.driver-layer,.driver-overlay{z-index:2147483001!important}.driver-popover{z-index:2147483002!important}
.driver-popover.atelier-tour{background:var(--surface-raised-1);color:var(--content-primary);border:1px solid var(--border-subtle);border-radius:var(--radius-lg);box-shadow:var(--shadow-lg);font-family:var(--font-family-ui);padding:16px 18px;max-width:min(22rem,calc(100vw - 24px))}
.atelier-tour .driver-popover-title{font-size:var(--type-h6);line-height:1.3;padding-inline-end:24px}
.atelier-tour .driver-popover-description{font-size:var(--type-body-sm);color:var(--content-secondary)}
.atelier-tour .driver-popover-arrow-side-left{border-left-color:var(--surface-raised-1)}
.atelier-tour .driver-popover-arrow-side-right{border-right-color:var(--surface-raised-1)}
.atelier-tour .driver-popover-arrow-side-top{border-top-color:var(--surface-raised-1)}
.atelier-tour .driver-popover-arrow-side-bottom{border-bottom-color:var(--surface-raised-1)}
.atelier-tour .driver-popover-progress-text{color:var(--content-secondary)}
.atelier-tour .driver-popover-close-btn{color:var(--content-secondary)}
.atelier-tour .driver-popover-close-btn:hover,.atelier-tour .driver-popover-close-btn:focus-visible{color:var(--content-primary)}
.atelier-tour .driver-popover-footer-btn{font:inherit;font-size:var(--type-body-sm);padding:6px 12px;border-radius:var(--radius-md);border:1px solid var(--border-subtle);background:transparent;color:var(--content-primary)}
.atelier-tour .driver-popover-footer-btn:focus-visible{outline:2px solid var(--accent-primary-base);outline-offset:2px}
.atelier-tour .driver-popover-next-btn{background:var(--accent-primary-base);border-color:var(--accent-primary-base);color:var(--content-on-accent)}
.atelier-tour .driver-popover-next-btn:hover,.atelier-tour .driver-popover-next-btn:focus-visible{background:var(--accent-primary-base);filter:brightness(1.08)}
`
