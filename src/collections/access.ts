import type { Access, FieldAccess } from 'payload'

export const isAdmin: Access = ({ req }) => req.user?.collection === 'admins'

export const isAdminOrOwner: Access = ({ req }) => {
  if (req.user?.collection === 'admins') return true
  if (req.user?.collection !== 'users') return false
  return { user: { equals: req.user.id } }
}

export const isOwnerField: FieldAccess = ({ req, siblingData }) =>
  req.user?.collection === 'admins' ||
  (req.user?.collection === 'users' && siblingData?.user === req.user.id)

export const stampOwner = ({ data, req, operation }: any) => {
  if (operation === 'create' && req.user?.collection === 'users') {
    return { ...data, user: req.user.id }
  }
  return data
}
