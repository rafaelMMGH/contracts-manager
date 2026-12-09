'use client'

import { useState } from 'react'
import PhoneInput from '@/components/PhoneInput'
import {
  FormField,
  InitialsTile,
  NextSteps,
  OptionalSection,
  samePhoneHint,
  type KnownPhone,
} from '@/components/SheetForm'

export type TenantFormDefaults = {
  fullName: string
  phone: string
  email: string | null
  /** yyyy-mm-dd */
  dateOfBirth: string
  curpRfc: string | null
  currentAddress: string | null
  emergencyContactName: string | null
  emergencyContactPhone: string | null
  referenceName: string | null
  referencePhone: string | null
  referenceRelationship: string | null
  employerName: string | null
  employerPhone: string | null
  monthlyIncome: string
}

type TenantFormFieldsProps = {
  /** Omit to create. */
  defaults?: TenantFormDefaults
  /** The other tenants, to point out a repeated phone. */
  others?: KnownPhone[]
}

const f = 'field-input'
const threeColumns = 'grid grid-cols-2 gap-x-3 gap-y-4 md:grid-cols-3'
const wideOnMobile = 'max-md:col-span-2'

export default function TenantFormFields({ defaults, others = [] }: TenantFormFieldsProps) {
  const [fullName, setFullName] = useState(defaults?.fullName ?? '')
  const [phone, setPhone] = useState(defaults?.phone ?? '')

  return (
    <>
      <div className="flex items-center gap-3">
        <InitialsTile name={fullName} />
        <FormField label="Nombre completo" required className="min-w-0 flex-1">
          <input
            name="fullName"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={f}
            placeholder="Juan Pérez García"
          />
        </FormField>
      </div>

      <div className="grid gap-x-3 gap-y-4 md:grid-cols-2">
        <FormField label="Teléfono" required hint={samePhoneHint(others, phone)}>
          <PhoneInput
            name="phone"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={f}
          />
        </FormField>
        <FormField label="Correo electrónico">
          <input
            name="email"
            type="email"
            defaultValue={defaults?.email ?? ''}
            className={f}
            placeholder="inquilino@correo.com"
          />
        </FormField>
        <FormField label="Fecha de nacimiento">
          <input name="dateOfBirth" type="date" defaultValue={defaults?.dateOfBirth} className={f} />
        </FormField>
        <FormField label="CURP / RFC">
          <input
            name="curpRfc"
            type="text"
            defaultValue={defaults?.curpRfc ?? ''}
            className={f}
            placeholder="PEGJ900101…"
          />
        </FormField>
      </div>

      <FormField label="Domicilio actual">
        <input
          name="currentAddress"
          type="text"
          defaultValue={defaults?.currentAddress ?? ''}
          className={f}
          placeholder="Calle, número, colonia, ciudad"
        />
      </FormField>

      <OptionalSection title="Contacto de emergencia">
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Nombre">
            <input
              name="emergencyContactName"
              type="text"
              defaultValue={defaults?.emergencyContactName ?? ''}
              className={f}
            />
          </FormField>
          <FormField label="Teléfono">
            <PhoneInput
              name="emergencyContactPhone"
              defaultValue={defaults?.emergencyContactPhone}
              className={f}
            />
          </FormField>
        </div>
      </OptionalSection>

      <OptionalSection title="Referencia personal">
        <div className={threeColumns}>
          <FormField label="Nombre" className={wideOnMobile}>
            <input
              name="referenceName"
              type="text"
              defaultValue={defaults?.referenceName ?? ''}
              className={f}
            />
          </FormField>
          <FormField label="Teléfono">
            <PhoneInput name="referencePhone" defaultValue={defaults?.referencePhone} className={f} />
          </FormField>
          <FormField label="Relación">
            <input
              name="referenceRelationship"
              type="text"
              defaultValue={defaults?.referenceRelationship ?? ''}
              className={f}
              placeholder="Familiar…"
            />
          </FormField>
        </div>
      </OptionalSection>

      <OptionalSection title="Información laboral">
        <div className={threeColumns}>
          <FormField label="Empleador" className={wideOnMobile}>
            <input
              name="employerName"
              type="text"
              defaultValue={defaults?.employerName ?? ''}
              className={f}
            />
          </FormField>
          <FormField label="Tel. empleador">
            <PhoneInput name="employerPhone" defaultValue={defaults?.employerPhone} className={f} />
          </FormField>
          <FormField label="Ingreso mensual">
            <input
              name="monthlyIncome"
              type="number"
              step="0.01"
              defaultValue={defaults?.monthlyIncome}
              className={f}
              placeholder="0.00"
            />
          </FormField>
        </div>
      </OptionalSection>

      {defaults ? null : (
        <NextSteps
          title="Después, su primer contrato"
          description="Estos datos aparecen al crearlo"
          items={['Contrato', 'Inmueble']}
        />
      )}
    </>
  )
}
