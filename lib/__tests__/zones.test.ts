import { describe, it, expect } from '@jest/globals'
import { ALL_ZONES_LABEL } from '../zones'

describe('zones', () => {
  it('exposes the All-Campus sentinel label', () => {
    expect(ALL_ZONES_LABEL).toBe('All Campus Zones (Entire Complex)')
  })
})
