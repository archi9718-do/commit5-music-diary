import type { CollectionConfig } from 'payload'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    group: 'Mood Wave',
    useAsTitle: 'username',
  },
  auth: {
    lockTime: 5 * 60 * 1000,
    maxLoginAttempts: 5,
    loginWithUsername: {
      allowEmailLogin: false,
      requireEmail: false,
    },
  },
  access: {
    admin: () => false,
    create: () => true,
    delete: ({ req }) => req.user?.collection === 'users' ? { id: { equals: req.user.id } } : false,
    read: ({ req }) =>
      req.user?.collection === 'admins'
        ? true
        : req.user?.collection === 'users'
          ? { id: { equals: req.user.id } }
          : false,
    update: ({ req }) =>
      req.user?.collection === 'admins'
        ? true
        : req.user?.collection === 'users'
          ? { id: { equals: req.user.id } }
          : false,
  },
  fields: [
    {
      name: 'displayName',
      type: 'text',
      maxLength: 30,
    },
    {
      name: 'tasteStatus',
      type: 'select',
      defaultValue: 'not-started',
      options: [
        { label: '시작 전', value: 'not-started' },
        { label: '완료', value: 'completed' },
        { label: '건너뜀 · 안내 가능', value: 'skipped-prompt-available' },
        { label: '건너뜀 · 안내 완료', value: 'skipped-prompt-used' },
      ],
    },
    {
      name: 'tasteSide',
      type: 'select',
      options: [
        { label: 'Day', value: 'day' },
        { label: 'Night', value: 'night' },
        { label: 'Balanced', value: 'balanced' },
      ],
    },
    {
      name: 'evaluationCompleted',
      type: 'checkbox',
      defaultValue: false,
    },
  ],
  versions: false,
}
