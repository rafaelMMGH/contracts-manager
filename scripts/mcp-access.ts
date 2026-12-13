import { PrismaClient  } from '@prisma/client'

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const [email, action] = process.argv.slice(2)
  if (!email || (action !== 'on' && action !== 'off')) {
    throw new Error('Uso: npm run mcp:access -- correo@ejemplo.com on|off')
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  })

  if (!user) throw new Error("User not found");

  await prisma.mcpAccess.upsert({
    where: { userId: user.id },
    update: { enabled: action === 'on' },
    create: {userId: user.id , enabled: action === 'on' },
  });

  console.log(`Acceso MCP ${action === 'on' ? 'activado' : 'desactivado'} para ${email}`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
