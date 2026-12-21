export const ALL_ZONES_LABEL = 'All Campus Zones (Entire Complex)'

export interface ZoneRecord {
  id: number
  name: string
  area: string
  manager: string
  status: 'Active' | 'Inactive'
  accessMobile?: string
}
