import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/server";
import { getDesktopKpis } from "@/lib/desktopKpis"
import { getAttentionItems } from "@/lib/attentionQueue";
import { getContractsIndex } from "@/lib/contractsIndex"
import { CONTRACT_STATE_LABEL, HOUSE_STATUS_LABEL } from "@/lib/contractStates";
import { errorResult, formatDay, formatMoney, listResult, matches, PAGE_SIZE, textResult, webUrl } from "@/lib/mcp/format";
import { getPortfolio } from "@/lib/portfolio";
import { prisma } from "@/lib/prisma";
import { runTool } from "@/lib/mcp/runTool";

export function registerTools(server: McpServer) {
  getPortfolioSummary(server);
  listAttentionItems(server);
  listContracts(server);
  listProperties(server);
  getProperty(server);
  findContact(server);
}

const offsetInput = z.number().int().min(0).default(0)
  .describe('Cuántos resultados saltar para ver la siguiente página')

function getPortfolioSummary(server: McpServer) {
  server.registerTool(
    'get_portfolio_summary',
    {
      title: 'Resumen de la cartera',
      description: `Resumen de la cartera: renta mensual vigente, ocupación y contratos vigentes.
                    Úsala cuando el gestor pregunte cómo va su cartera, cuánto renta al mes o qué ocupación tiene.`,
      annotations: {
        readOnlyHint: true
      }
    },

    async () => runTool('get_portfolio_summary', async (userId) => {
      const kpis = await getDesktopKpis(userId);

      const lines = kpis.map((kpi) => {
        const line = `${kpi.label}: ${kpi.value} (${kpi.caption})`;
        return kpi.atRisk ?`${line}. Renta de contratos sin renovar: ${kpi.atRisk}` : line
      })

      const text = lines.join('\n')

      return {
        content: [{ type: 'text', text}],
      };
    }),
  )
}

function listAttentionItems(server: McpServer) {
  server.registerTool(
    'list_attention_items',
    {
      title: 'Pendientes de la cartera',
      description: `Contratos e inmuebles que requieren atención, del más urgente al menos urgente:
                    vencidos sin renovar, por vencer, sin firmar y rentados sin contrato.
                     Úsala cuando el gestor pregunte qué tiene pendiente o qué contratos debe renovar.`,
      inputSchema: z.object({
        kind: z.enum(['expired', 'expiring', 'draft', 'orphan']).optional()
          .describe('expired: vencidos sin renovar; expiring: vencen en 60 días o menos; draft: falta firmar; orphan: rentados sin contrato'),
        offset: z.number().int().min(0).default(0)
          .describe('Cuántos pendientes saltar para ver la siguiente página'),
      }),
      annotations: {
        readOnlyHint: true
      }
    },
    async ({ kind, offset }) => runTool('list_attention_items', async (userId) => {
      const items = await getAttentionItems(userId);

      const filtered = kind ? items.filter((item) => item.kind === kind) : items
      const total = filtered.length
      const page = filtered.slice(offset, offset + 25)

      if (total === 0) {
        return { content: [{ type: 'text', text: 'No hay pendientes' }] }
      }
      if (page.length === 0) {
        return { content: [{ type: 'text', text: `No hay más resultados. Hay ${total} pendientes en total.` }] }
      }

      const lines = page.map(({ title, due, meta }) => `- ${title} (${due}): ${meta}`)
      const next = offset + page.length
      if (next < total) lines.push(`Para ver más, usa offset ${next}`)

      return {
        content: [{ type: 'text', text: [`${total} pendientes en total`, ...lines].join('\n') }],
      }

    })
  )
}

function listContracts(server: McpServer) {
  server.registerTool(
    'list_contracts',
    {
      title: 'Contratos',
      description: `Lista contratos por fecha de fin, con inquilino, inmueble, propietario, renta, día de pago, fechas y estado.
Úsala para buscar contratos de una persona o inmueble, por estado, o los que vencen pronto.
Para saber qué requiere atención hoy, usa list_attention_items.`,
      inputSchema: z.object({
        search: z.string().trim().max(100).optional()
          .describe('Nombre del inquilino, del inmueble o del propietario'),
        state: z.enum(['borrador', 'proximo', 'vigente', 'sinRenovar', 'terminado']).optional()
          .describe('borrador: sin firmar; proximo: firmado, aún no empieza; vigente: en curso; sinRenovar: venció y el inquilino sigue ahí; terminado: historial'),
        expiresWithinDays: z.number().int().min(1).max(365).optional()
          .describe('Solo contratos vigentes que vencen en este número de días o menos'),
        offset: offsetInput,
      }),
      annotations: { readOnlyHint: true }
    },
    async ({ search, state, expiresWithinDays, offset }) => runTool('list_contracts', async (userId) => {
      const { rows } = await getContractsIndex(userId);

      const filtered = rows
        .filter((row) => !state || row.state === state)
        // Ended contracts have negative days, so the state matters too.
        .filter((row) => !expiresWithinDays || (row.state === 'vigente' && row.days <= expiresWithinDays))
        .filter((row) => matches(search, row.tenant, row.house, row.owner))

      return listResult('Contratos', filtered, offset, (row) => [
        `${row.tenant} en ${row.house}`,
        CONTRACT_STATE_LABEL[row.state],
        `${formatDay(row.start)} a ${formatDay(row.expiration)}`,
        ...(row.moveOut ? [`salida ${formatDay(row.moveOut)}`] : []),
        `${formatMoney(row.rent)}/mes, pago el día ${row.payDay}`,
        `propietario ${row.owner}`,
        `ID del inmueble: ${row.houseId}`,
      ].join(' · '))
    })
  )
}

function listProperties(server: McpServer) {
  server.registerTool(
    'list_properties',
    {
      title: 'Inmuebles',
      description: `Lista inmuebles con su dirección, propietario, estado e inquilino actual.
Úsala cuando el gestor pregunte qué inmuebles tiene, cuáles están libres o rentados, o para obtener el ID que pide get_property.`,
      inputSchema: z.object({
        search: z.string().trim().max(100).optional()
          .describe('Nombre o dirección del inmueble, propietario o inquilino actual'),
        status: z.enum(['AVAILABLE', 'RESERVED', 'RENTED', 'MAINTENANCE']).optional()
          .describe('AVAILABLE: libre; RESERVED: apartado, con un contrato sin firmar; RENTED: rentado; MAINTENANCE: en mantenimiento'),
        offset: offsetInput,
      }),
      annotations: { readOnlyHint: true }
    },
    async ({ search, status, offset }) => runTool('list_properties', async (userId) => {
      const { houses } = await getPortfolio(userId);

      const filtered = houses
        .filter((house) => !status || house.status === status)
        .filter((house) => matches(search, house.label, house.street, house.number, house.colony, house.owner.name,
          house.leases.current?.tenant.fullName ?? ''))
        .sort((a, b) => a.label.localeCompare(b.label, 'es') || a.id.localeCompare(b.id))

      return listResult('Inmuebles', filtered, offset, (house) => {
        const { current, state } = house.leases
        return [
          house.label,
          `${house.street} #${house.number}, ${house.colony}, ${house.state}`,
          HOUSE_STATUS_LABEL[house.status],
          ...(current && state
            ? [`${current.tenant.fullName}, contrato ${CONTRACT_STATE_LABEL[state].toLowerCase()}, fecha de fin ${formatDay(current.expirationDate)}, ${formatMoney(Number(current.rentPrice))}/mes`]
            : []),
          `propietario ${house.owner.name}`,
          `ID: ${house.id}`,
        ].join(' · ')
      })
    })
  )
}

function getProperty(server: McpServer) {
  server.registerTool(
    'get_property',
    {
      title: 'Detalle de un inmueble',
      description: `Detalle de un inmueble: dirección, propietario, estado y su historial de contratos con renta, depósito y fechas.
Úsala cuando el gestor pregunte por un inmueble concreto. Si no tienes su ID, búscalo antes con list_properties.`,
      inputSchema: z.object({
        id: z.string().min(1).max(50).describe('ID del inmueble, tal como lo devuelve list_properties o list_contracts'),
      }),
      annotations: { readOnlyHint: true }
    },
    async ({ id }) => runTool('get_property', async (userId) => {
      // Only this user's properties are searched, so another account's ID is simply not found.
      const { houses } = await getPortfolio(userId);
      const house = houses.find((h) => h.id === id)
      if (!house) return errorResult('No encontré ese inmueble. Busca su ID con list_properties.')

      const contracts = [...house.contracts].sort((a, b) => b.startDate.getTime() - a.startDate.getTime())
      const shown = contracts.slice(0, PAGE_SIZE)

      return textResult([
        house.label,
        `Dirección: ${house.street} #${house.number}, ${house.colony}, ${house.state}`,
        `Estado: ${HOUSE_STATUS_LABEL[house.status]}`,
        `Propietario: ${house.owner.name}`,
        `Ficha en la web: ${webUrl(`/houses/${house.id}`)}`,
        contracts.length === 0
          ? 'Contratos: ninguno'
          : `Contratos: ${contracts.length} en total, del más reciente al más antiguo${shown.length < contracts.length ? ` (se muestran ${shown.length})` : ''}`,
        ...shown.map((contract) => `- ${[
          contract.tenant.fullName,
          CONTRACT_STATE_LABEL[house.leases.stateOf(contract.id)],
          `${formatDay(contract.startDate)} a ${formatDay(contract.expirationDate)}`,
          ...(contract.terminatedOn ? [`salida ${formatDay(contract.terminatedOn)}`] : []),
          `renta ${formatMoney(Number(contract.rentPrice))}/mes, pago el día ${contract.startDateDay}`,
          `depósito ${formatMoney(Number(contract.depositPrice))}`,
          `PDF: ${webUrl(`/api/contracts/${contract.id}/pdf`)}`,
        ].join(' · ')}`),
      ].join('\n'))
    })
  )
}

function findContact(server: McpServer) {
  server.registerTool(
    'find_contact',
    {
      title: 'Contacto de un inquilino o propietario',
      description: `Teléfono y correo de un inquilino o propietario.
Úsala cuando el gestor quiera llamar o escribir a alguien. Si coinciden varias personas, devuelve solo sus nombres e IDs:
pregunta al gestor a quién se refiere y vuelve a llamarla con ese ID.`,
      inputSchema: z.object({
        search: z.string().trim().min(2).max(100)
          .describe('Nombre de la persona, o el ID que devolvió esta herramienta'),
        kind: z.enum(['tenant', 'owner']).optional()
          .describe('tenant: solo inquilinos; owner: solo propietarios'),
        offset: offsetInput,
      }),
      annotations: { readOnlyHint: true }
    },
    async ({ search, kind, offset }) => runTool('find_contact', async (userId) => {
      const [tenants, owners] = await Promise.all([
        kind === 'owner' ? [] : prisma.tenant.findMany({ where: { userId }, select: { id: true, fullName: true } }),
        kind === 'tenant' ? [] : prisma.owner.findMany({ where: { userId }, select: { id: true, name: true } }),
      ])
      const people = [
        ...tenants.map((t) => ({ id: t.id, name: t.fullName, kind: 'tenant' as const })),
        ...owners.map((o) => ({ id: o.id, name: o.name, kind: 'owner' as const })),
      ]
      const byId = people.find((person) => person.id === search)
      const found = byId ? [byId] : people
        .filter((person) => matches(search, person.name))
        .sort((a, b) => a.name.localeCompare(b.name, 'es') || a.id.localeCompare(b.id))

      const label = { tenant: 'Inquilino', owner: 'Propietario' }
      if (found.length !== 1)
        return listResult('Personas', found, offset, (person) => `${person.name} · ${label[person.kind]} · ID: ${person.id}`)

      // Contact details are read only for the one person asked about.
      const [person] = found
      const where = { id: person.id, userId }
      const select = { phone: true, email: true }
      const contact = person.kind === 'tenant'
        ? await prisma.tenant.findFirst({ where, select })
        : await prisma.owner.findFirst({ where, select })
      if (!contact) return errorResult('Esa persona ya no existe.')

      return textResult([
        `${person.name} (${label[person.kind]})`,
        `Teléfono: ${contact.phone || 'sin registrar'}`,
        `Correo: ${contact.email || 'sin registrar'}`,
        `Ficha en la web: ${webUrl(`/${person.kind}s?editar=${person.id}`)}`,
      ].join('\n'))
    })
  )
}
