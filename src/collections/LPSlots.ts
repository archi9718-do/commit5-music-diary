import type { CollectionConfig } from 'payload'
import { isAdminOrOwner, stampOwner } from './access'

export const LPSlots: CollectionConfig = {
  slug: 'lp-slots',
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
    {
      name: 'emotion',
      type: 'select',
      required: true,
      options: ['happy', 'calm', 'sadness', 'irritable'],
    },
    { name: 'slot', type: 'number', required: true, min: 1, max: 10 },
    { name: 'track', type: 'relationship', relationTo: 'tracks', required: true },
    { name: 'dailyRecord', type: 'relationship', relationTo: 'daily-records' },
    { name: 'engravedAt', type: 'date', required: true },
  ],
  indexes: [{ fields: ['user', 'emotion', 'slot'], unique: true }],
}
