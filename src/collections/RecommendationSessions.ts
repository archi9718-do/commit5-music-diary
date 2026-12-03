import type { CollectionConfig } from 'payload'
import { isAdminOrOwner, stampOwner } from './access'

export const RecommendationSessions: CollectionConfig = {
  slug: 'recommendation-sessions',
  admin: { group: 'Mood Wave' },
  access: {
    create: ({ req }) => req.user?.collection === 'users',
    delete: isAdminOrOwner,
    read: isAdminOrOwner,
    update: isAdminOrOwner,
  },
  hooks: { beforeValidate: [stampOwner] },
  fields: [
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: { create: () => false, update: () => false },
    },
    { name: 'dailyRecord', type: 'relationship', relationTo: 'daily-records' },
    { name: 'kstDate', type: 'text', required: true, index: true },
    {
      name: 'origin',
      type: 'select',
      required: true,
      options: ['high-confidence', 'medium-confidence', 'direct'],
    },
    {
      name: 'recommendations',
      type: 'array',
      required: true,
      minRows: 3,
      maxRows: 3,
      fields: [
        { name: 'track', type: 'relationship', relationTo: 'tracks', required: true },
        { name: 'reason', type: 'text', required: true, maxLength: 160 },
        { name: 'liked', type: 'checkbox', defaultValue: false },
      ],
    },
  ],
}
