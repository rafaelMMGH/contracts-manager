'use client'

import { useState } from 'react'
import PhoneInput from '@/components/PhoneInput'
import { FormField, InitialsTile, NextSteps, samePhoneHint, type KnownPhone } from '@/components/SheetForm'

type OwnerFormFieldsProps = {
  /** Omit to create. */
  defaults?: { name: string; phone: string; email: string | null; address: string }
  /** The other owners, to point out a repeated phone. */
  others?: KnownPhone[]
}

export default function OwnerFormFields({ defaults, others = [] }: OwnerFormFieldsProps) {
  const [name, setName] = useState(defaults?.name ?? '')
  const [phone, setPhone] = useState(defaults?.phone ?? '')

  return (
    <>
      <div className="flex items-center gap-3">
        <InitialsTile name={name} />
        <FormField label="Nombre completo" required className="min-w-0 flex-1">
          <input
            name="name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="field-input"
            placeholder="Alejandro de Jesus Martinez Mendez"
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
            className="field-input"
          />
        </FormField>
        <FormField label="Correo electrónico">
          <input
            name="email"
            type="email"
            defaultValue={defaults?.email ?? ''}
            className="field-input"
            placeholder="propietario@gmail.com"
          />
        </FormField>
      </div>

      <FormField label="Domicilio" required hint="Aquí se entregará el pago de renta">
        <input
          name="address"
          type="text"
          required
          defaultValue={defaults?.address}
          className="field-input"
          placeholder="Calle, número, colonia, ciudad"
        />
      </FormField>

      {defaults ? null : (
        <NextSteps
          title="Después, su primer inmueble"
          description="Regístralo y elige a este propietario"
          items={['Inmuebles', 'Contratos']}
        />
      )}
    </>
  )
}
