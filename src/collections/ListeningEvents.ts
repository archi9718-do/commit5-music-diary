import type { CollectionConfig } from 'payload'
import { isAdminOrOwner, stampOwner } from './access'

export const ListeningEvents: CollectionConfig = {
  slug: 'listening-events',
  admin: { group: 'Mood Wave' },
  access: {
    create: ({ req }) => req.user?.collection === 'users',
    delete: isAdminOrOwner,
    read: isAdminOrOwner,
    update: () => false,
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
    { name: 'session', type: 'relationship', relationTo: 'recommendation-sessions' },
    { name: 'track', type: 'relationship', relationTo: 'tracks', required: true },
    {
      name: 'event',
      type: 'select',
      required: true,
      options: ['started', 'paused', 'skipped', 'completed', 'liked', 'unliked'],
    },
    { name: 'positionSeconds', type: 'number', min: 0 },
    { name: 'kstDate', type: 'text', required: true, index: true },
  ],
}
