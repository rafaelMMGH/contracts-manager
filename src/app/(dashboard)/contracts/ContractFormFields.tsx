'use client'

import { useState } from 'react'
import { ChoicePills, FormField, InitialsTile } from '@/components/SheetForm'

type HouseOption = {
  id: string
  label: string
}

type TenantOption = {
  id: string
  fullName: string
}

export type ContractFormDefaults = {
  houseId?: string
  tenantId?: string
  rentPrice?: number | string
  depositPrice?: number | string
  startDate?: string
  startDateDay?: number | string
  deadline?: number | string
  witnessName?: string
  witness2Name?: string
  status?: string
  /** Saved last day (edit only): kept while start and plazo don't change. */
  endDate?: string
}

type ContractFormFieldsProps = {
  /** A contract is always made from its property, so the property is fixed. */
  house: HouseOption
  tenants: TenantOption[]
  defaults?: ContractFormDefaults
}

const f = 'field-input'
const fSelect = 'field-input field-select'

const TERMS = ['3', '6', '12'].map((value) => ({ value, label: `${value} meses` }))

/** Local calendar YYYY-MM-DD (avoids UTC day shift). */
export function todayDateStr() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function dayFromDateStr(dateStr: string) {
  const parts = dateStr.split('-')
  if (parts.length !== 3) return 1
  const day = Number(parts[2])
  return Number.isFinite(day) && day >= 1 && day <= 31 ? day : 1
}

export default function ContractFormFields({ house, tenants, defaults = {} }: ContractFormFieldsProps) {
  const [tenantId, setTenantId] = useState(defaults.tenantId ?? '')
  const [startDate, setStartDate] = useState(defaults.startDate ?? todayDateStr())
  const [payDay, setPayDay] = useState(() =>
    defaults.startDateDay != null && defaults.startDateDay !== ''
      ? String(defaults.startDateDay)
      : String(dayFromDateStr(startDate))
  )

  return (
    <>
      <div className="flex items-center gap-3">
        <input type="hidden" name="houseId" value={house.id} />
        <InitialsTile name={tenants.find((t) => t.id === tenantId)?.fullName ?? ''} />
        <FormField label="Inquilino" required className="min-w-0 flex-1">
          <select
            name="tenantId"
            required
            value={tenantId}
            onChange={(e) => setTenantId(e.target.value)}
            className={fSelect}
          >
            <option value="" disabled>
              Selecciona un inquilino
            </option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName}
              </option>
            ))}
          </select>
        </FormField>
      </div>

      <div className="grid gap-x-3 gap-y-4 md:grid-cols-2">
        <FormField label="Inmueble">
          <input type="text" readOnly tabIndex={-1} value={house.label} className={`${f} text-text-secondary`} />
        </FormField>
        <ChoicePills
          label="Plazo"
          name="deadline"
          options={TERMS}
          defaultValue={String(defaults.deadline ?? '6')}
        />
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <FormField label="Fecha de inicio" required>
          <input
            name="startDate"
            type="date"
            required
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value)
              setPayDay(String(dayFromDateStr(e.target.value)))
            }}
            className={f}
          />
        </FormField>
        <FormField label="Día de pago" required hint="Sigue a la fecha de inicio; puedes cambiarlo">
          <input
            name="startDateDay"
            type="number"
            min={1}
            max={31}
            required
            value={payDay}
            onChange={(e) => setPayDay(e.target.value)}
            className={f}
            placeholder="1"
          />
        </FormField>
        <FormField label="Renta mensual (MXN)" required>
          <input
            name="rentPrice"
            type="number"
            step="0.01"
            required
            defaultValue={defaults.rentPrice}
            className={f}
            placeholder="5000.00"
          />
        </FormField>
        <FormField label="Depósito (MXN)" required>
          <input
            name="depositPrice"
            type="number"
            step="0.01"
            required
            defaultValue={defaults.depositPrice}
            className={f}
            placeholder="5000.00"
          />
        </FormField>
      </div>

      <div className="grid grid-cols-2 gap-x-3 border-t border-shade/[0.06] pt-4">
        <FormField label="Testigo 1" required>
          <input
            name="witnessName"
            type="text"
            required
            defaultValue={defaults.witnessName}
            className={f}
            placeholder="Nombre del testigo"
          />
        </FormField>
        <FormField label="Testigo 2" required>
          <input
            name="witness2Name"
            type="text"
            required
            defaultValue={defaults.witness2Name}
            className={f}
            placeholder="Nombre del testigo"
          />
        </FormField>
      </div>
    </>
  )
}
