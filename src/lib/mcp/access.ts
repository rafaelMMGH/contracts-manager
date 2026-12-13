import { getCurrentUserId } from "@/lib/mcp/currentUser";
import { prisma } from "@/lib/prisma";
import { hitRateLimit } from "@/lib/rateLimit";

/** A message written for the gestor. Any other error stays on the server. */
export class AccessError extends Error {}

export async function getAuthorizedUserId(): Promise<string> {
  const userId = await getCurrentUserId();

  const access = await prisma.mcpAccess.findUnique({
    where: { userId },
    select: { enabled: true },
  })

  if(!access?.enabled) throw new AccessError("Tu cuenta no tiene acceso al conector. Pídelo al administrador.");

  const rateLimit = await hitRateLimit(`mcp:${userId}`, 60, 60);
  if (!rateLimit) throw new AccessError('Demasiadas consultas. Espera un minuto e inténtalo de nuevo.');

  return userId;
}