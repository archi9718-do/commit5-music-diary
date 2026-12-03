import type { CollectionConfig } from 'payload'
import { isAdminOrOwner, stampOwner } from './access'

export const EvaluationResponses: CollectionConfig = {
  slug: 'evaluation-responses',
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
      unique: true,
      access: { create: () => false, update: () => false },
    },
    {
      name: 'answers',
      type: 'array',
      required: true,
      minRows: 7,
      maxRows: 7,
      fields: [
        { name: 'question', type: 'number', required: true, min: 1, max: 7 },
        { name: 'score', type: 'number', required: true, min: 1, max: 5 },
      ],
    },
  ],
}
