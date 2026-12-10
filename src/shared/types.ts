import type { Orientation } from './units'

export const BOARD_STATUSES = ['Draft', 'Presented', 'Approved'] as const
export type BoardStatus = (typeof BOARD_STATUSES)[number]

export const ROOM_TYPES = [
  'Living', 'Dining', 'Master Bed', 'Child Bed', 'Guest Bed', 'Kitchen', 'Toilet/Bath', 'Foyer',
  'Family Lounge', 'Balcony', 'Study', 'Prayer Room', 'Whole Apartment', 'Office', 'Custom'
] as const
export type RoomType = (typeof ROOM_TYPES)[number]

export const THEMES = [
  'Modern', 'Contemporary', 'Minimal', 'Japandi', 'Scandinavian', 'Art Deco', 'Modern Classic',
  'Neo-classical', 'Industrial', 'Bohemian', 'Tropical', 'Mid-Century', 'Wabi-sabi', 'Modern Natural',
  'Luxury', 'Custom'
] as const
export type ThemeName = (typeof THEMES)[number]

export interface Project {
  id: string
  name: string
  client: string
  location: string
  code: string
  date: string // ISO date (yyyy-mm-dd)
  coverAssetId: string | null
  style: string
  archived: boolean
  deletedAt: string | null
  createdAt: string
  updatedAt: string
}
export type ProjectInput = Partial<Omit<Project, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'archived'>> & { name: string }

export interface ProjectSummary extends Project {
  spaceCount: number
  boardCount: number
  /** Most advanced status across boards (Approved > Presented > Draft), null if no boards. */
  topStatus: BoardStatus | null
  coverThumb: string | null // data URL of newest board thumbnail
}

export interface Space {
  id: string
  projectId: string
  name: string
  roomType: RoomType
  customType: string
  sort: number
  deletedAt: string | null
  createdAt: string
  updatedAt: string
}
export type SpaceInput = { projectId: string; name: string; roomType: RoomType; customType?: string }

export interface BoardMeta {
  id: string
  spaceId: string
  name: string
  status: BoardStatus
  orientation: Orientation
  theme: string
  deletedAt: string | null
  createdAt: string
  updatedAt: string
  thumb: string | null // data URL
}
export interface Board extends BoardMeta {
  sceneJson: string
}
export type BoardInput = { spaceId: string; name: string; orientation?: Orientation; theme?: string; sceneJson?: string }

export interface BoardVersion {
  id: string
  boardId: string
  label: string
  thumb: string | null
  createdAt: string
}

export interface HistoryEntry {
  id: string
  entityType: 'project' | 'space' | 'board'
  entityId: string
  label: string
  action: string
  at: string
}

export interface TrashItem {
  entityType: 'project' | 'space' | 'board'
  id: string
  name: string
  deletedAt: string
  purgeAt: string
}

export interface ProjectFilter {
  search?: string
  client?: string
  style?: string
  status?: BoardStatus
  dateFrom?: string
  dateTo?: string
  includeArchived?: boolean
}
