import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import AdminShell from '../_components/AdminShell';
import ApplicationForm from './application-form';
import type { PropertyPrefill } from '@/lib/applications/types';

export const dynamic = 'force-dynamic';

function amount(value: { toString(): string } | number | null | undefined): number {
  if (value == null) return 0;
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function amountOrNull(value: { toString(): string } | number | null | undefined): number | null {
  if (value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function isoDate(value: Date | null | undefined): string | null {
  if (!value) return null;
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, '0');
  const day = String(value.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default async function ApplicationsPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');
  if (session.user.role !== 'ADMIN') redirect('/');

  const rows = await prisma.property.findMany({
    orderBy: [{ address: 'asc' }],
    select: {
      id: true,
      address: true,
      city: true,
      state: true,
      zipCode: true,
      price: true,
      downPayment: true,
      interestRate: true,
      taxes: true,
      insurance: true,
      contracts: {
        where: { isActive: true },
        orderBy: { startDate: 'desc' },
        take: 1,
        select: {
          totalAmount: true,
          downPayment: true,
          interestRate: true,
          termInYears: true,
          startDate: true,
          monthlyTaxes: true,
          monthlyInsurance: true,
          monthlyServFee: true,
        },
      },
    },
  });

  const properties: PropertyPrefill[] = rows.map((property) => {
    const contract = property.contracts[0];
    return {
      id: property.id,
      address: property.address,
      city: property.city,
      state: property.state,
      zipCode: property.zipCode,
      price: amount(property.price),
      downPayment: amount(property.downPayment),
      interestRate: amount(property.interestRate),
      annualTaxes: amount(property.taxes),
      annualInsurance: amount(property.insurance),
      contract: contract
        ? {
            totalAmount: amount(contract.totalAmount),
            downPayment: amount(contract.downPayment),
            interestRate: amountOrNull(contract.interestRate),
            termInYears: contract.termInYears,
            startDate: isoDate(contract.startDate),
            monthlyTaxes: amountOrNull(contract.monthlyTaxes),
            monthlyInsurance: amountOrNull(contract.monthlyInsurance),
            monthlyServFee: amountOrNull(contract.monthlyServFee),
          }
        : null,
    };
  });

  return (
    <AdminShell>
      <ApplicationForm properties={properties} />
    </AdminShell>
  );
}
