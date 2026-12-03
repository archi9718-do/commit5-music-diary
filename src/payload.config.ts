import path from 'path'
import { buildFigmaConfig } from '@payloadcms/figma'
import { mcpPlugin } from '@payloadcms/plugin-mcp'
import { ko as adminLanguage } from '@payloadcms/translations/languages/ko'
import { fileURLToPath } from 'url'
import { Admins } from './collections/Admins'
import { Media } from './collections/Media'
import { Folders } from './collections/Folders'
import { Tags } from './collections/Tags'
import { Users } from './collections/Users'
import { Tracks } from './collections/Tracks'
import { TasteResults } from './collections/TasteResults'
import { DailyRecords } from './collections/DailyRecords'
import { RecommendationSessions } from './collections/RecommendationSessions'
import { ListeningEvents } from './collections/ListeningEvents'
import { LPSlots } from './collections/LPSlots'
import { EvaluationResponses } from './collections/EvaluationResponses'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildFigmaConfig({
  admin: {
    user: Admins.slug,
    constrainWidth: true,
    dashboard: {
      widgets: [],
      defaultLayout: [
        { widgetSlug: 'activity', width: 'full' },
        { widgetSlug: 'collections', width: 'full' },
      ],
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  i18n: {
    fallbackLanguage: 'ko',
    supportedLanguages: { ko: adminLanguage },
  },
  collections: [
    Admins,
    Users,
    Media,
    Folders,
    Tags,
    Tracks,
    TasteResults,
    DailyRecords,
    RecommendationSessions,
    ListeningEvents,
    LPSlots,
    EvaluationResponses,
  ],
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  localization: {
    locales: [{ code: 'en', label: 'English' }],
    fallback: true,
    defaultLocale: 'en',
  },
  plugins: [mcpPlugin({})],
  figma: {},
})
