import { prisma } from "@/lib/prisma"

export async function getCurrentUserId(): Promise<string> {
  if (process.env.NODE_ENV !== "development") {
    throw new Error('MCP: no hay usuario fuera de desarrollo');
  }

  const email = process.env.MCP_DEV_USER_MAIL
  if (!email) throw new Error('MCP: falta MCP_DEV_USER_MAIL')


  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true }
  })
  if (!user) throw new Error('MCP: El usuario de MCP_DEV_USER_MAIL no existe')

  return user.id;
}