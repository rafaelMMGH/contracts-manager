import { getServerSession } from 'next-auth'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { getSidebarLinks } from '@/lib/sidebarLinks'
import Sidebar from '@/components/Sidebar'
import { SIDEBAR_COOKIE } from '@/lib/sidebarState'
import TopHeader from '@/components/TopHeader'
import MobileChrome from '@/components/mobile/MobileChrome'
import MobileScrollContent from '@/components/mobile/MobileScrollContent'
import { Toaster } from 'sonner'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getServerSession(authOptions)
  if (!session) redirect('/login')
  const [sidebarLinks, cookieStore] = await Promise.all([
    getSidebarLinks(session.user.id),
    cookies(),
  ])
  const sidebarCollapsed = cookieStore.get(SIDEBAR_COOKIE)?.value === '1'

  return (
    <MobileChrome user={session.user}>
      <div className="flex h-[100dvh] overflow-hidden bg-bg">
        <div className="hidden h-full md:flex">
          <Sidebar
            user={session.user}
            links={sidebarLinks}
            initialCollapsed={sidebarCollapsed}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden md:my-2 md:mr-2 md:rounded-xl md:border md:border-border md:bg-surface">
          <div className="hidden md:block">
            <TopHeader />
          </div>
          <main
            id="main-content"
            className="workspace-mesh flex-1 overflow-y-auto scroll-smooth [scrollbar-gutter:stable]"
          >
            <MobileScrollContent user={session.user}>
              {children}
            </MobileScrollContent>
          </main>
        </div>
        <Toaster richColors position="top-center" expand={false} closeButton />
      </div>
    </MobileChrome>
  )
}
