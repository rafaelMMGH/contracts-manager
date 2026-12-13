import { AccessError, getAuthorizedUserId } from "@/lib/mcp/access";
import { prisma } from "@/lib/prisma";
import type { CallToolResult } from '@modelcontextprotocol/server'
import { plusDays } from "@/lib/leaseRules";
import { errorResult } from "@/lib/mcp/format";

const FAILED = 'No se pudo completar la consulta. Intenta de nuevo.'

export async function runTool(tool: string, work: (userId: string) => Promise<CallToolResult>): Promise<CallToolResult> {
  let userId: string
  try {
    userId = await getAuthorizedUserId();
  } catch (error) {
    if (error instanceof AccessError) return errorResult(error.message)
    console.error('MCP: falló la revisión de acceso', error)
    return errorResult(FAILED)
  }

  const start = Date.now()
  let ok = false
  try {
    const result = await work(userId)
    ok = !result.isError;
    return result
  } catch (error) {
    console.error(`MCP: falló ${tool}`, error)
    return errorResult(FAILED)
  } finally {
    try {
      await prisma.mcpCall.create({
        data: { userId, tool, ok, durationMs: Date.now() - start },
      })
      await prisma.mcpCall.deleteMany({
        where: { createdAt: { lt: plusDays(new Date(), - 90) }  },
      })
    } catch (e) {
      console.error(`MCP: no se pudo registrar la llamada ${e}`)
    }
  }
}
