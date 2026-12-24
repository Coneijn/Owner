import { auth } from '@/auth';

export async function getSessionUser() {
  const session = await auth();
  return session?.user ?? null;
}

export async function getAdminUser() {
  const user = await getSessionUser();
  if (!user || user.role !== 'ADMIN') return null;
  return user;
}

export async function isAdminSession() {
  return (await getAdminUser()) !== null;
}
