import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import UserCreatorForm from './user-creator-form';

export default async function UserCreatorPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');
  if (session.user.role !== 'ADMIN') redirect('/');
  return <UserCreatorForm />;
}
