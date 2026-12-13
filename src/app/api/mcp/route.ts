import { createMcpHandler } from "mcp-handler";
import {registerTools} from "@/lib/mcp/tools"

async function devOnly(request: Request) {
  if (process.env.NODE_ENV === "development") {
    return handler(request);
  }
  return new Response('Not found', { status: 404 });
}

const handler = createMcpHandler(registerTools, {
  serverInfo: { name: 'contracts-manager', version: '1.0' },
  instructions: ['Conector de Contratos para gestores de inmuebles en renta en México.',
    'Solo consulta: para crear, firmar o terminar contratos, pide al gestor que use la web.',
    'Montos en MXN. Fechas según el día de la Ciudad de México.',
    'Las listas muestran hasta 25 resultados; usa offset para ver más.',
    'No inventes datos: si una herramienta no devuelve algo, dilo.'
  ].join('\n'),
});


export { devOnly as GET, devOnly as POST};