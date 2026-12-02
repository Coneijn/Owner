import { auth } from '@/auth';
import AdminTopNav from './AdminTopNav';
import AdminSidebar from './AdminSidebar';
import { AdminDrawerProvider, AdminMenuButton } from './AdminDrawer';

type AdminSession = {
  user?: {
    name?: string | null;
    email?: string | null;
  } | null;
} | null;

export function AdminShellFrame({
  session,
  children,
}: {
  session: AdminSession;
  children: React.ReactNode;
}) {
  return (
    <AdminDrawerProvider>
      <div className="min-h-screen bg-[#111318] font-sans text-gray-200">
        <AdminTopNav session={session} menuButton={<AdminMenuButton />} />
        <div className="flex">
          <AdminSidebar />
          <main className="flex-1 min-w-0 px-4 py-6 md:px-6 max-w-[1600px]">
            {children}
          </main>
        </div>
      </div>
    </AdminDrawerProvider>
  );
}

export default async function AdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  return <AdminShellFrame session={session}>{children}</AdminShellFrame>;
}
