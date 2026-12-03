import type { CollectionConfig } from 'payload'
import { isAdminOrOwner, stampOwner } from './access'

const emotions = [
  { label: '좋음', value: 'happy' },
  { label: '무난함', value: 'calm' },
  { label: '가라앉음', value: 'sadness' },
  { label: '예민함', value: 'irritable' },
]

export const DailyRecords: CollectionConfig = {
  slug: 'daily-records',
  admin: { group: 'Mood Wave', useAsTitle: 'kstDate' },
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
      name: 'kstDate',
      type: 'text',
      required: true,
      index: true,
      validate: (value: unknown) =>
        typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
          ? true
          : 'KST 날짜는 YYYY-MM-DD 형식이어야 합니다.',
    },
    {
      name: 'inputType',
      type: 'select',
      required: true,
      options: ['text', 'voice', 'direct'],
    },
    { name: 'recordText', type: 'textarea', maxLength: 300 },
    { name: 'predictedEmotion', type: 'select', options: emotions },
    { name: 'confidence', type: 'number', min: 0, max: 1 },
    { name: 'confirmedEmotion', type: 'select', required: true, options: emotions },
    { name: 'aiNote', type: 'textarea', maxLength: 500 },
    {
      name: 'postListenMood',
      type: 'select',
      options: ['improved', 'same', 'heavier'],
    },
    {
      name: 'saveState',
      type: 'select',
      defaultValue: 'draft',
      required: true,
      options: ['draft', 'final'],
    },
    { name: 'engravedTrack', type: 'relationship', relationTo: 'tracks' },
  ],
  indexes: [{ fields: ['user', 'kstDate'] }],
}
