import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import type { Lang } from './copy';

export type OperatorStats = {
  sold: number;
  inventory: number;
  families: number;
};

async function loadOperatorStats(): Promise<OperatorStats> {
  const [sold, inventory, families] = await Promise.all([
    prisma.property.count({ where: { status: 'SOLD' } }),
    prisma.property.count({
      where: {
        status: { in: ['AVAILABLE', 'COMING_SOON'] },
        isOffMarket: false,
      },
    }),
    prisma.buyerProfile.count({
      where: { contracts: { some: {} } },
    }),
  ]);

  return { sold, inventory, families };
}

const getCachedOperatorStats = unstable_cache(
  loadOperatorStats,
  ['operators-public-stats'],
  { revalidate: 3600 },
);

export async function getOperatorStats(): Promise<OperatorStats | null> {
  try {
    return await getCachedOperatorStats();
  } catch (error) {
    console.error('Operator stats unavailable:', error);
    return null;
  }
}

export function formatOperatorCount(value: number, lang: Lang) {
  return new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'es-US').format(value);
}
