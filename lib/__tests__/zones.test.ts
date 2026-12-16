import { describe, it, expect } from '@jest/globals'
import { ZONE_NAMES, ALL_ZONES_LABEL, defaultZones } from '../zones'

describe('zones', () => {
  it('has unique zone names', () => {
    expect(new Set(ZONE_NAMES).size).toBe(ZONE_NAMES.length)
  })

  it('has no empty zone names', () => {
    for (const z of ZONE_NAMES) expect(z.trim().length).toBeGreaterThan(0)
  })

  it('defaultZones starts with the All-Campus sentinel (id 0)', () => {
    expect(defaultZones[0].id).toBe(0)
    expect(defaultZones[0].name).toBe(ALL_ZONES_LABEL)
    expect(defaultZones[0].status).toBe('Active')
  })

  it('defaultZones covers every ZONE_NAMES entry with sequential ids', () => {
    expect(defaultZones.length).toBe(ZONE_NAMES.length + 1)
    ZONE_NAMES.forEach((name, i) => {
      expect(defaultZones[i + 1].name).toBe(name)
      expect(defaultZones[i + 1].id).toBe(i + 1)
      expect(defaultZones[i + 1].status).toBe('Active')
    })
  })
})
