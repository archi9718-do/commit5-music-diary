import type { CollectionConfig } from 'payload'
import { isAdminOrOwner, stampOwner } from './access'

export const TasteResults: CollectionConfig = {
  slug: 'taste-results',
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
      name: 'answers',
      type: 'array',
      required: true,
      minRows: 12,
      maxRows: 12,
      fields: [
        { name: 'question', type: 'number', required: true, min: 1, max: 12 },
        { name: 'choice', type: 'number', required: true, min: 0, max: 1 },
      ],
    },
    {
      name: 'tasteSide',
      type: 'select',
      required: true,
      options: ['day', 'night', 'balanced'],
    },
  ],
}
