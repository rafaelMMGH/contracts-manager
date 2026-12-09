import { describe, expect, it } from 'vitest'
import { requireZipCode, suggestAddress, type KnownAddress } from './addressSuggestion'

const casa: KnownAddress = {
  label: 'Casa Terán',
  colony: 'Terán',
  city: 'Tuxtla Gutiérrez',
  state: 'Chiapas',
  zipCode: '29050',
}
const centroTuxtla = { ...casa, label: 'Local 1', colony: 'Centro', zipCode: '29000' }
const centroPuebla = { ...centroTuxtla, label: 'Local 2', city: 'Puebla', state: 'Puebla', zipCode: '72000' }

describe('requireZipCode', () => {
  it('returns the trimmed code', () => {
    expect(requireZipCode(' 29050 ')).toBe('29050')
  })

  it.each(['2907', '290500', '29O50', '', null, undefined, 29050])('rejects %j', (value) => {
    expect(() => requireZipCode(value)).toThrow('5 dígitos')
  })
})

describe('suggestAddress', () => {
  it('matches the colonia without accents, case or extra spaces', () => {
    expect(suggestAddress([casa], '  teran ')).toBe(casa)
  })

  it('suggests nothing for an unknown or empty colonia', () => {
    expect(suggestAddress([casa], 'Moctezuma')).toBeNull()
    expect(suggestAddress([casa], ' ')).toBeNull()
  })

  it('suggests nothing when matches disagree', () => {
    expect(suggestAddress([centroTuxtla, centroPuebla], 'Centro')).toBeNull()
    expect(suggestAddress([casa, { ...casa, zipCode: '29057' }], 'Terán')).toBeNull()
  })

  it('never copies a C.P. that is not five digits', () => {
    expect(suggestAddress([{ ...casa, zipCode: '2907' }], 'Terán')).toBeNull()
    expect(suggestAddress([{ ...casa, zipCode: '2907' }, casa], 'Terán')).toBe(casa)
  })

  it('only looks in the city and state already chosen', () => {
    expect(suggestAddress([centroTuxtla, centroPuebla], 'Centro', { city: 'puebla' })).toBe(centroPuebla)
    expect(suggestAddress([casa], 'Terán', { state: 'Puebla' })).toBeNull()
  })
})
