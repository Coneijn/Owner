import { NextResponse } from 'next/server';
import { getAdminUser } from '@/lib/admin-auth';

export async function unauthorizedIfNotAdmin() {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}
