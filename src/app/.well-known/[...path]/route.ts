import { auth } from '@/lib/auth'

/** Where Claude and ChatGPT find out how to ask for access. */
export const GET = (request: Request) => auth.handler(request)
