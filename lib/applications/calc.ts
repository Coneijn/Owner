import type { ApplicationFormData, PdfKind } from './types';

export type ApplicationWarnings = Record<PdfKind | 'general', string[]>;

export function parseAmount(value: string | null | undefined): number | null {
  if (value == null) return null;
  const cleaned = String(value).replace(/[$,\s]/g, '');
  if (cleaned === '' || cleaned === '-' || cleaned === '.' || cleaned === '-.') return null;
  const amount = Number(cleaned);
  return Number.isFinite(amount) ? amount : null;
}

/** Standard amortization payment for `paymentsPerYear` periods. */
export function monthlyPrincipalAndInterest(
  principal: number,
  annualRatePercent: number,
  termYears: number,
  paymentsPerYear: number,
): number | null {
  if (!(principal > 0) || !(termYears > 0) || !(paymentsPerYear > 0)) return null;
  const periods = termYears * paymentsPerYear;
  if (!Number.isFinite(periods) || periods <= 0) return null;
  const periodRate = annualRatePercent / 100 / paymentsPerYear;
  if (!Number.isFinite(periodRate)) return null;
  if (Math.abs(periodRate) < 1e-12) return principal / periods;
  const growth = Math.pow(1 + periodRate, periods);
  if (!Number.isFinite(growth) || growth === 1) return principal / periods;
  const payment = (principal * periodRate * growth) / (growth - 1);
  return Number.isFinite(payment) ? payment : null;
}

export function formatAmount(value: string, withDollar = false): string {
  const amount = parseAmount(value);
  if (amount == null) return '';
  const body = amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return withDollar ? `$${body}` : body;
}

export function formatPlain(value: string): string {
  const amount = parseAmount(value);
  if (amount == null) return '';
  const rounded = Math.round(amount * 1000) / 1000;
  return String(rounded);
}

export function splitDate(value: string): { month: string; day: string; year: string } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  return { year: match[1], month: match[2], day: match[3] };
}

export function formatSlashDate(value: string): string {
  const parts = splitDate(value);
  if (!parts) return '';
  return `${parts.month}/${parts.day}/${parts.year}`;
}

export function fullAddress(data: Pick<ApplicationFormData, 'addressLine1' | 'addressLine2'>): string {
  return [data.addressLine1, data.addressLine2]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
}

export function isApproxAmount(value: string, target: number): boolean {
  const amount = parseAmount(value);
  return amount != null && Math.abs(amount - target) < 0.001;
}

export type DerivedTerms = {
  remainingBalance: number | null;
  principalAndInterest: number | null;
  monthlyTotal: number | null;
};

export function deriveTerms(
  data: Pick<
    ApplicationFormData,
    | 'totalAmount'
    | 'downPayment'
    | 'termYears'
    | 'annualInterestRate'
    | 'paymentsPerYear'
    | 'monthlyTaxes'
    | 'monthlyInsurance'
    | 'monthlyServiceFee'
  >,
  monthlyPaymentOverride: string | null,
): DerivedTerms {
  const total = parseAmount(data.totalAmount);
  const down = parseAmount(data.downPayment);
  const remainingBalance = total != null && down != null ? total - down : total != null && !data.downPayment.trim() ? total : null;
  const rate = parseAmount(data.annualInterestRate) ?? 0;
  const years = parseAmount(data.termYears);
  const perYear = parseAmount(data.paymentsPerYear) ?? 12;
  const principalAndInterest =
    remainingBalance != null && years != null
      ? monthlyPrincipalAndInterest(remainingBalance, rate, years, perYear)
      : null;
  const payment = monthlyPaymentOverride != null && monthlyPaymentOverride.trim() !== ''
    ? parseAmount(monthlyPaymentOverride)
    : principalAndInterest;
  const taxes = parseAmount(data.monthlyTaxes) ?? 0;
  const insurance = parseAmount(data.monthlyInsurance) ?? 0;
  const fee = parseAmount(data.monthlyServiceFee) ?? 0;
  const monthlyTotal = payment == null && !data.monthlyTaxes && !data.monthlyInsurance && !data.monthlyServiceFee
    ? null
    : (payment ?? 0) + taxes + insurance + fee;
  return { remainingBalance, principalAndInterest, monthlyTotal };
}

function moneyLabel(amount: number): string {
  return amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export function applicationWarnings(
  data: ApplicationFormData,
  derived: DerivedTerms,
  monthlyPayment: string,
): ApplicationWarnings {
  const general: string[] = [];
  const total = parseAmount(data.totalAmount);
  const down = parseAmount(data.downPayment);
  const initial = parseAmount(data.initialDeposit);
  const remainingDown = parseAmount(data.remainingDownPayment);
  const perYear = parseAmount(data.paymentsPerYear);

  if (total != null && down != null && down - total > 0.009) {
    general.push('Down payment is greater than the total amount, so the remaining balance is negative.');
  }
  if (initial != null && remainingDown != null && down != null) {
    const sum = initial + remainingDown;
    if (Math.abs(sum - down) > 1) {
      general.push(
        `Initial deposit plus remaining down payment (${moneyLabel(sum)}) does not match the down payment (${moneyLabel(down)}).`,
      );
    }
  }
  if (perYear != null && Math.abs(perYear - 12) > 0.001) {
    general.push('Payments per year is not 12, so the calculated payment is the periodic payment rather than a monthly one.');
  }
  if (
    derived.principalAndInterest != null &&
    monthlyPayment.trim() &&
    Math.abs((parseAmount(monthlyPayment) ?? 0) - derived.principalAndInterest) > 1
  ) {
    general.push(
      `Monthly payment ${moneyLabel(parseAmount(monthlyPayment) ?? 0)} differs from the amortization result ${moneyLabel(derived.principalAndInterest)}. The PDF will use the amount in the field.`,
    );
  }

  const checklist: string[] = [];
  if (!fullAddress(data)) checklist.push('Property address is empty on the checklist.');

  const agreement: string[] = [];
  if (!fullAddress(data)) agreement.push('Property address is empty on the agreement.');
  if (!data.client1.name.trim()) agreement.push('Client #1 name is empty.');
  if (!data.totalAmount.trim()) agreement.push('Total amount is empty.');
  if (!data.signingDeadline.trim()) agreement.push('Signing and move-in deadline is empty.');

  const receipt: string[] = [];
  if (!data.receiptNumber.trim()) receipt.push('Receipt number is empty.');
  if (!data.receiptDate.trim()) receipt.push('Receipt date is empty.');
  if (!data.receivedFrom.trim()) receipt.push('Received-from name is empty.');
  if (!data.depositAmount.trim()) receipt.push('Deposit amount is empty.');

  return { general, checklist, agreement, receipt };
}

export function amountInput(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '';
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}
