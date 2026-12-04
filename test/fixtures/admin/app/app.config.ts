export default defineAppConfig({
  atelierAdmin: {
    name: 'Fixture CMS',
    // a brand colour with the text colour that reads on it (white on this orange: 5.2:1)
    tokens: { '--accent-primary-base': '#c2410c', '--content-on-accent': '#ffffff' },
    // no scheduled widget, drafts after activity; the People group before Content
    dashboard: ['activity', 'drafts', 'shortcuts'],
    navigation: { groups: ['People'] },
    // the inspector's history before its comments
    inspector: ['status', 'schedule', 'seo', 'history', 'comments'],
  },
})
