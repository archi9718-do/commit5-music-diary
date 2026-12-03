import type { CollectionConfig } from 'payload'
import { isAdmin } from './access'

export const Tracks: CollectionConfig = {
  slug: 'tracks',
  admin: { group: 'Mood Wave', useAsTitle: 'title' },
  access: {
    create: isAdmin,
    delete: isAdmin,
    read: () => true,
    update: isAdmin,
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'artist', type: 'text', required: true },
    {
      name: 'sourceType',
      type: 'select',
      required: true,
      defaultValue: 'demo',
      options: [
        { label: '데모', value: 'demo' },
        { label: '등록 음원', value: 'registered' },
      ],
    },
    { name: 'audio', type: 'upload', relationTo: 'media' },
    { name: 'durationSeconds', type: 'number', min: 1 },
    {
      name: 'emotions',
      type: 'select',
      hasMany: true,
      options: [
        { label: '좋음', value: 'happy' },
        { label: '무난함', value: 'calm' },
        { label: '가라앉음', value: 'sadness' },
        { label: '예민함', value: 'irritable' },
      ],
    },
    {
      name: 'tasteSides',
      type: 'select',
      hasMany: true,
      options: [
        { label: 'Day', value: 'day' },
        { label: 'Night', value: 'night' },
        { label: 'Balanced', value: 'balanced' },
      ],
    },
    { name: 'active', type: 'checkbox', defaultValue: true },
  ],
}
