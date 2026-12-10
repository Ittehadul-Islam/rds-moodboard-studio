import { nanoid } from 'nanoid'

export const newId = (): string => nanoid(16)
export const nowIso = (): string => new Date().toISOString()
export const TRASH_DAYS = 30

export function addDays(iso: string, days: number): string {
  return new Date(new Date(iso).getTime() + days * 86_400_000).toISOString()
}
