// The admin's branding and theme from app config, changeable without rebuilding the admin:
//
//   export default defineAppConfig({
//     atelierAdmin: {
//       name: 'Acme CMS',
//       logo: '/logo.svg',
//       favicon: '/admin-icon.svg',
//       tokens: { '--accent-primary-base': '#e4572e' }, // crystal-neuo tokens
//       appearance: { material: 'folio', nav: 'top' },   // the default appearance, before a viewer picks theirs
//       language: 'de',                                 // the default admin language (one installed)
//       tours: { auto: false },                         // guided tours from the account menu only (false: none)
//       dashboard: ['drafts', 'activity'],              // the dashboard's widgets, in order
//       navigation: { groups: ['Shop', 'Content'] },    // the navigation's groups first, in this order
//       inspector: ['status', 'comments', 'history'],    // the entry inspector's sections, in order
//     },
//   })
import type { Appearance } from './appearance'
import { computed } from 'vue'
import { useAppConfig } from '#imports'

interface AdminBranding {
  name?: string
  logo?: string
  favicon?: string
  tokens?: Record<string, string>
  appearance?: Partial<Appearance>
  /** The admin's language until a viewer picks theirs (an installed one's code). */
  language?: string
  /** The dashboard's widgets, in order (default: all). */
  dashboard?: DashboardWidget[]
  /** The entry inspector's sections, in order (default: all). */
  inspector?: InspectorSection[]
  /** The navigation's groups (labels) listed first, in this order; the others after, as they come. */
  navigation?: { groups?: string[] }
}

export const INSPECTOR_SECTIONS = ['status', 'schedule', 'seo', 'comments', 'history'] as const
export type InspectorSection = typeof INSPECTOR_SECTIONS[number]
export const DASHBOARD_WIDGETS = ['drafts', 'scheduled', 'activity', 'shortcuts'] as const
export type DashboardWidget = typeof DASHBOARD_WIDGETS[number]

export function useBranding() {
  const config = useAppConfig() as { atelierAdmin?: AdminBranding }
  return computed(() => ({
    name: config.atelierAdmin?.name ?? 'Nuxt Atelier',
    logo: config.atelierAdmin?.logo,
    favicon: config.atelierAdmin?.favicon,
    // custom properties only: a token can't smuggle in other declarations
    tokens: Object.fromEntries(Object.entries(config.atelierAdmin?.tokens ?? {}).filter(([key, value]) => /^--[\w-]+$/.test(key) && !/[;{}]/.test(value))),
    appearance: config.atelierAdmin?.appearance ?? {},
    language: config.atelierAdmin?.language,
    dashboard: (config.atelierAdmin?.dashboard ?? DASHBOARD_WIDGETS).filter(w => DASHBOARD_WIDGETS.includes(w)),
    groups: config.atelierAdmin?.navigation?.groups ?? [],
    inspector: (config.atelierAdmin?.inspector ?? INSPECTOR_SECTIONS).filter(s => INSPECTOR_SECTIONS.includes(s)),
  }))
}
