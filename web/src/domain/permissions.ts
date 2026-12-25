import type { Member, Photo, Vehicle } from './trip'

/** Mirrors the database rules so the UI can explain what is unavailable. The database is what enforces them. */
export const canManageTrip = (me: Member): boolean => me.active && me.role !== 'member'
export const canPublishFor = (me: Member, vehicle: Vehicle): boolean => me.active && vehicle.driverId === me.id
export const canRemovePhoto = (me: Member, photo: Photo): boolean => me.active && (photo.authorId === me.id || me.role !== 'member')
/** The sole owner must hand over or end the trip before leaving. */
export const canLeave = (me: Member): boolean => me.active && me.role !== 'owner'
