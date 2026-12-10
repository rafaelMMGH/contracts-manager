'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import HouseImageGallery from './HouseImageGallery'
import HouseLocationField from './HouseLocationField'
import { ChoicePills, FormField, NextSteps } from '@/components/SheetForm'
import { suggestAddress, type KnownAddress } from '@/lib/addressSuggestion'
import type { HouseImageItem } from '@/lib/houseImages'
import { cn } from '@/lib/utils'

type OwnerOption = {
  id: string
  name: string
}

export type HouseFormDefaults = {
  ownerId?: string
  name?: string | null
  street?: string
  number?: string
  colony?: string
  city?: string
  state?: string
  zipCode?: string
  propertyType?: string
  status?: string
  notes?: string | null
  latitude?: number | null
  longitude?: number | null
  images?: HouseImageItem[]
}

/** 32 estados + CDMX */
const MEXICAN_STATES = [
  'Aguascalientes',
  'Baja California',
  'Baja California Sur',
  'Campeche',
  'Chiapas',
  'Chihuahua',
  'Ciudad de México',
  'Coahuila',
  'Colima',
  'Durango',
  'Guanajuato',
  'Guerrero',
  'Hidalgo',
  'Jalisco',
  'México',
  'Michoacán',
  'Morelos',
  'Nayarit',
  'Nuevo León',
  'Oaxaca',
  'Puebla',
  'Querétaro',
  'Quintana Roo',
  'San Luis Potosí',
  'Sinaloa',
  'Sonora',
  'Tabasco',
  'Tamaulipas',
  'Tlaxcala',
  'Veracruz',
  'Yucatán',
  'Zacatecas',
] as const

const f = 'field-input'
const fSelect = 'field-input field-select'

const PROPERTY_TYPES = [
  { value: 'RESIDENTIAL', label: 'Casa Habitación' },
  { value: 'COMMERCIAL', label: 'Comercio' },
]

const DEFAULT_CITY = 'Tuxtla Gutiérrez'
const DEFAULT_STATE = 'Chiapas'

type SuggestedField = 'city' | 'state' | 'zipCode'

/** Footer line beside the save button: what is missing, or what saving does. */
export function houseFormNote(canSubmit: boolean, isNew: boolean) {
  if (!canSubmit) return 'Falta confirmar la ubicación en el mapa'
  return isNew ? 'Se guarda como Disponible' : undefined
}

type HouseFormFieldsProps = {
  owners: OwnerOption[]
  defaults?: HouseFormDefaults
  /** When false (create), status is hidden and submits AVAILABLE. */
  showStatus?: boolean
  /**
   * When true (Activo/Vencido contract), Estado is read-only Rentado.
   * When false, user may pick Disponible | Mantenimiento.
   */
  hasContract?: boolean
  /** Create only: registered properties, to fill city, state and C.P. from a known colonia. */
  knownAddresses?: KnownAddress[]
  /** False when location is missing or address changed without confirming pin. */
  onCanSubmitChange?: (canSubmit: boolean) => void
}

export default function HouseFormFields({
  owners,
  defaults = {},
  showStatus = false,
  hasContract = false,
  knownAddresses,
  onCanSubmitChange,
}: HouseFormFieldsProps) {
  const defaultState = defaults.state ?? DEFAULT_STATE

  const baselineAddress = useRef({
    street: defaults.street ?? '',
    number: defaults.number ?? '',
    colony: defaults.colony ?? '',
  })

  const [street, setStreet] = useState(defaults.street ?? '')
  const [number, setNumber] = useState(defaults.number ?? '')
  const [colony, setColony] = useState(defaults.colony ?? '')
  const [city, setCity] = useState(defaults.city ?? DEFAULT_CITY)
  const [state, setState] = useState(
    (MEXICAN_STATES as readonly string[]).includes(defaultState)
      ? defaultState
      : DEFAULT_STATE
  )

  const [zipCode, setZipCode] = useState(defaults.zipCode ?? '')

  // Fields the person edited are theirs: a suggestion never overwrites them.
  const [touched, setTouched] = useState<Partial<Record<SuggestedField, boolean>>>({})
  const [suggestion, setSuggestion] = useState<KnownAddress | null>(null)
  const isSuggested = (field: SuggestedField) => suggestion !== null && !touched[field]
  const touch = (field: SuggestedField) => setTouched((t) => ({ ...t, [field]: true }))

  function applySuggestion() {
    if (!knownAddresses || suggestion || touched.zipCode) return
    const match = suggestAddress(knownAddresses, colony, {
      city: touched.city ? city : undefined,
      state: touched.state ? state : undefined,
    })
    if (!match) return
    setSuggestion(match)
    setZipCode(match.zipCode)
    if (!touched.city) setCity(match.city)
    if (!touched.state) setState(match.state)
  }

  /** The colonia changed, so what came from the old one no longer holds. */
  function dropSuggestion() {
    if (!suggestion) return
    setSuggestion(null)
    if (!touched.zipCode) setZipCode('')
    if (!touched.city) setCity(DEFAULT_CITY)
    if (!touched.state) setState(DEFAULT_STATE)
  }

  const [locationStale, setLocationStale] = useState(false)
  const [hasCoords, setHasCoords] = useState(
    () =>
      defaults.latitude != null &&
      defaults.longitude != null &&
      Number.isFinite(defaults.latitude) &&
      Number.isFinite(defaults.longitude)
  )

  const onCoordsChange = useCallback(
    (coords: { lat: number; lng: number } | null) => {
      setHasCoords(coords != null)
    },
    []
  )

  const getAddressQuery = useCallback(() => {
    const parts = [street, number, colony, city, state, 'México']
      .map((p) => p.trim())
      .filter(Boolean)
    return parts.join(', ')
  }, [street, number, colony, city, state])

  function markAddressDirty(
    next: Partial<{ street: string; number: string; colony: string }>
  ) {
    const merged = {
      street: next.street ?? street,
      number: next.number ?? number,
      colony: next.colony ?? colony,
    }
    const base = baselineAddress.current
    const changed =
      merged.street !== base.street ||
      merged.number !== base.number ||
      merged.colony !== base.colony
    if (changed && hasCoords) {
      setLocationStale(true)
    }
  }

  function handleLocationStaleChange(stale: boolean) {
    setLocationStale(stale)
    if (!stale) {
      baselineAddress.current = { street, number, colony }
    }
  }

  useEffect(() => {
    onCanSubmitChange?.(hasCoords && !locationStale)
  }, [hasCoords, locationStale, onCanSubmitChange])

  return (
    <>
      <HouseImageGallery initialImages={defaults.images ?? []}>
        <FormField label="Nombre del inmueble" required>
          <input
            name="name"
            type="text"
            required
            defaultValue={defaults.name ?? ''}
            className={f}
            placeholder="Casa Centro, Local Reforma…"
          />
        </FormField>
      </HouseImageGallery>

      <div className="grid gap-x-3 gap-y-4 md:grid-cols-2">
        <FormField label="Propietario" required>
          <select
            name="ownerId"
            required
            defaultValue={defaults.ownerId ?? ''}
            className={fSelect}
          >
            <option value="" disabled>
              Selecciona un propietario
            </option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </FormField>

        <ChoicePills
          label="Tipo de inmueble"
          name="propertyType"
          options={PROPERTY_TYPES}
          defaultValue={defaults.propertyType ?? 'RESIDENTIAL'}
        />
      </div>

      {showStatus ? (
        <FormField
          label="Estado del inmueble"
          required
          hint={
            hasContract
              ? 'Lo define el contrato (Rentado). Termina el contrato para cambiarlo.'
              : 'Disponible o Mantenimiento. Rentado lo asigna el sistema al firmar un contrato.'
          }
        >
          {hasContract ? (
            <>
              <input type="hidden" name="status" value="RENTED" />
              <select
                disabled
                value="RENTED"
                className={`${fSelect} opacity-70`}
                aria-readonly="true"
              >
                <option value="RENTED">Rentado</option>
              </select>
            </>
          ) : (
            <select
              name="status"
              required
              defaultValue={defaults.status === 'MAINTENANCE' ? 'MAINTENANCE' : 'AVAILABLE'}
              className={fSelect}
            >
              <option value="AVAILABLE">Disponible</option>
              <option value="MAINTENANCE">Mantenimiento</option>
            </select>
          )}
        </FormField>
      ) : (
        <input type="hidden" name="status" value="AVAILABLE" />
      )}

      <div className="space-y-4 border-t border-shade/[0.06] pt-4">
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          <FormField label="Calle" required>
            <input
              name="street"
              type="text"
              required
              value={street}
              onChange={(e) => {
                const v = e.target.value
                setStreet(v)
                markAddressDirty({ street: v })
              }}
              className={f}
              placeholder="Av. Central"
            />
          </FormField>
          <FormField label="Número" required>
            <input
              name="number"
              type="text"
              required
              value={number}
              onChange={(e) => {
                const v = e.target.value
                setNumber(v)
                markAddressDirty({ number: v })
              }}
              className={f}
              placeholder="123"
            />
          </FormField>
          <FormField label="Colonia" required>
            <input
              name="colony"
              type="text"
              required
              value={colony}
              onChange={(e) => {
                const v = e.target.value
                setColony(v)
                markAddressDirty({ colony: v })
                dropSuggestion()
              }}
              onBlur={applySuggestion}
              className={f}
              placeholder="Centro"
            />
          </FormField>
          <FormField
            label="Código postal"
            required
            hint={isSuggested('zipCode') ? `Igual que ${suggestion?.label}` : undefined}
          >
            <input
              name="zipCode"
              type="text"
              inputMode="numeric"
              required
              pattern="[0-9]{5}"
              title="El código postal tiene 5 dígitos"
              value={zipCode}
              onChange={(e) => {
                setZipCode(e.target.value.replace(/\D/g, '').slice(0, 5))
                touch('zipCode')
              }}
              className={cn(f, isSuggested('zipCode') && 'field-autofilled')}
              placeholder="29000"
            />
          </FormField>
          <FormField label="Ciudad" required>
            <input
              name="city"
              type="text"
              required
              value={city}
              onChange={(e) => {
                setCity(e.target.value)
                touch('city')
              }}
              className={cn(f, isSuggested('city') && 'field-autofilled')}
            />
          </FormField>
          <FormField label="Estado" required>
            <select
              name="state"
              required
              value={state}
              onChange={(e) => {
                setState(e.target.value)
                touch('state')
              }}
              className={cn(fSelect, isSuggested('state') && 'field-autofilled')}
            >
              {MEXICAN_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <HouseLocationField
          initialLatitude={defaults.latitude}
          initialLongitude={defaults.longitude}
          locationStale={locationStale}
          onLocationStaleChange={handleLocationStaleChange}
          onCoordsChange={onCoordsChange}
          getAddressQuery={getAddressQuery}
        />
      </div>

      <FormField label="Notas">
        <textarea
          name="notes"
          rows={2}
          defaultValue={defaults.notes ?? ''}
          className={f}
          placeholder="Observaciones…"
        />
      </FormField>

      {showStatus ? null : (
        <NextSteps
          title="Después, su primer contrato"
          description="Estos datos aparecen al firmarlo"
          items={['Inquilino', 'Renta', 'Vencimiento']}
        />
      )}
    </>
  )
}
