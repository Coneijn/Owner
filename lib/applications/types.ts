export const ENTITIES = ['Dueno a Dueno LLC', 'Volunteer Homes LLC'] as const;
export type EntityName = (typeof ENTITIES)[number];

export const PAYMENT_METHODS = ['Cash', 'Check', 'Zelle', 'Money Order', 'Other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const DEPOSIT_PURPOSES = ['Hold Deposit', 'Down Payment', 'First Month', 'Other'] as const;
export type DepositPurpose = (typeof DEPOSIT_PURPOSES)[number];

export type RefundChoice = 'non-refundable' | 'refundable';
export type PrepayChoice = 'none' | 'years';

export type ClientFields = {
  name: string;
  phone: string;
  address: string;
  email: string;
  workplace: string;
  income: string;
};

export type EmergencyContact = {
  name: string;
  phone: string;
  address: string;
};

export type ReferenceContact = {
  name: string;
  phone: string;
  relationship: string;
};

export type ResidenceFields = {
  address: string;
  landlordName: string;
  landlordPhone: string;
  monthlyRent: string;
};

export type ChecklistFlags = {
  completedApplication: boolean;
  validPhotoId: boolean;
  bankStatements: boolean;
  employmentInfo: boolean;
  residentialHistory: boolean;
};

export type ApplicationFormData = {
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  zipCode: string;
  entity: EntityName;
  totalAmount: string;
  downPayment: string;
  initialDeposit: string;
  remainingDownPayment: string;
  termYears: string;
  annualInterestRate: string;
  paymentsPerYear: string;
  /** Printed principal-and-interest payment. Empty uses the amortization result. */
  monthlyPayment: string;
  monthlyTaxes: string;
  monthlyInsurance: string;
  monthlyServiceFee: string;
  startDate: string;
  signingDeadline: string;
  signingFee: string;
  refundable: RefundChoice;
  prepayment: PrepayChoice;
  prepaymentYears: string;
  estimatedInspectionCost: string;
  estimatedAppraisalCost: string;
  client1: ClientFields;
  client2: ClientFields;
  emergency1: EmergencyContact;
  emergency2: EmergencyContact;
  references: [ReferenceContact, ReferenceContact, ReferenceContact];
  checklist: ChecklistFlags;
  residences: [ResidenceFields, ResidenceFields, ResidenceFields];
  receiptNumber: string;
  receiptDate: string;
  receivedFrom: string;
  receivedBy: string;
  receiptEmail: string;
  receiptPhone: string;
  depositAmount: string;
  paymentMethod: PaymentMethod;
  checkOrRefNumber: string;
  depositPurpose: DepositPurpose;
};

export type PropertyContractPrefill = {
  totalAmount: number;
  downPayment: number;
  interestRate: number | null;
  termInYears: number | null;
  startDate: string | null;
  monthlyTaxes: number | null;
  monthlyInsurance: number | null;
  monthlyServFee: number | null;
};

export type PropertyPrefill = {
  id: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  price: number;
  downPayment: number;
  interestRate: number;
  annualTaxes: number;
  annualInsurance: number;
  contract: PropertyContractPrefill | null;
};

export type PdfKind = 'checklist' | 'agreement' | 'receipt';

export function emptyClient(): ClientFields {
  return { name: '', phone: '', address: '', email: '', workplace: '', income: '' };
}

export function emptyEmergency(): EmergencyContact {
  return { name: '', phone: '', address: '' };
}

export function emptyReference(): ReferenceContact {
  return { name: '', phone: '', relationship: '' };
}

export function emptyResidence(): ResidenceFields {
  return { address: '', landlordName: '', landlordPhone: '', monthlyRent: '' };
}

export function emptyApplication(): ApplicationFormData {
  return {
    addressLine1: '',
    addressLine2: '',
    city: '',
    state: '',
    zipCode: '',
    entity: 'Dueno a Dueno LLC',
    totalAmount: '',
    downPayment: '',
    initialDeposit: '',
    remainingDownPayment: '',
    termYears: '30',
    annualInterestRate: '',
    paymentsPerYear: '12',
    monthlyPayment: '',
    monthlyTaxes: '',
    monthlyInsurance: '',
    monthlyServiceFee: '39.00',
    startDate: '',
    signingDeadline: '',
    signingFee: '750.00',
    refundable: 'non-refundable',
    prepayment: 'none',
    prepaymentYears: '',
    estimatedInspectionCost: '',
    estimatedAppraisalCost: '',
    client1: emptyClient(),
    client2: emptyClient(),
    emergency1: emptyEmergency(),
    emergency2: emptyEmergency(),
    references: [emptyReference(), emptyReference(), emptyReference()],
    checklist: {
      completedApplication: false,
      validPhotoId: false,
      bankStatements: false,
      employmentInfo: false,
      residentialHistory: false,
    },
    residences: [emptyResidence(), emptyResidence(), emptyResidence()],
    receiptNumber: '',
    receiptDate: '',
    receivedFrom: '',
    receivedBy: '',
    receiptEmail: '',
    receiptPhone: '',
    depositAmount: '',
    paymentMethod: 'Cash',
    checkOrRefNumber: '',
    depositPurpose: 'Hold Deposit',
  };
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function bool(value: unknown): boolean {
  return value === true;
}

function obj(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function clientFrom(value: unknown): ClientFields {
  const row = obj(value);
  return {
    name: str(row.name),
    phone: str(row.phone),
    address: str(row.address),
    email: str(row.email),
    workplace: str(row.workplace),
    income: str(row.income),
  };
}

function emergencyFrom(value: unknown): EmergencyContact {
  const row = obj(value);
  return { name: str(row.name), phone: str(row.phone), address: str(row.address) };
}

function referenceFrom(value: unknown): ReferenceContact {
  const row = obj(value);
  return {
    name: str(row.name),
    phone: str(row.phone),
    relationship: str(row.relationship),
  };
}

function residenceFrom(value: unknown): ResidenceFields {
  const row = obj(value);
  return {
    address: str(row.address),
    landlordName: str(row.landlordName),
    landlordPhone: str(row.landlordPhone),
    monthlyRent: str(row.monthlyRent),
  };
}

function trio<T>(value: unknown, map: (item: unknown) => T, blank: () => T): [T, T, T] {
  const rows = Array.isArray(value) ? value : [];
  return [map(rows[0] ?? blank()), map(rows[1] ?? blank()), map(rows[2] ?? blank())];
}

export function normalizeApplication(value: unknown): ApplicationFormData {
  const row = obj(value);
  const checklist = obj(row.checklist);
  const base = emptyApplication();
  return {
    ...base,
    addressLine1: str(row.addressLine1),
    addressLine2: str(row.addressLine2),
    city: str(row.city),
    state: str(row.state),
    zipCode: str(row.zipCode),
    entity: oneOf(row.entity, ENTITIES, base.entity),
    totalAmount: str(row.totalAmount),
    downPayment: str(row.downPayment),
    initialDeposit: str(row.initialDeposit),
    remainingDownPayment: str(row.remainingDownPayment),
    termYears: str(row.termYears) || base.termYears,
    annualInterestRate: str(row.annualInterestRate),
    paymentsPerYear: str(row.paymentsPerYear) || base.paymentsPerYear,
    monthlyPayment: str(row.monthlyPayment),
    monthlyTaxes: str(row.monthlyTaxes),
    monthlyInsurance: str(row.monthlyInsurance),
    monthlyServiceFee: str(row.monthlyServiceFee) || base.monthlyServiceFee,
    startDate: str(row.startDate),
    signingDeadline: str(row.signingDeadline),
    signingFee: str(row.signingFee) || base.signingFee,
    refundable: oneOf(row.refundable, ['non-refundable', 'refundable'] as const, base.refundable),
    prepayment: oneOf(row.prepayment, ['none', 'years'] as const, base.prepayment),
    prepaymentYears: str(row.prepaymentYears),
    estimatedInspectionCost: str(row.estimatedInspectionCost),
    estimatedAppraisalCost: str(row.estimatedAppraisalCost),
    client1: clientFrom(row.client1),
    client2: clientFrom(row.client2),
    emergency1: emergencyFrom(row.emergency1),
    emergency2: emergencyFrom(row.emergency2),
    references: trio(row.references, referenceFrom, emptyReference),
    checklist: {
      completedApplication: bool(checklist.completedApplication),
      validPhotoId: bool(checklist.validPhotoId),
      bankStatements: bool(checklist.bankStatements),
      employmentInfo: bool(checklist.employmentInfo),
      residentialHistory: bool(checklist.residentialHistory),
    },
    residences: trio(row.residences, residenceFrom, emptyResidence),
    receiptNumber: str(row.receiptNumber),
    receiptDate: str(row.receiptDate),
    receivedFrom: str(row.receivedFrom),
    receivedBy: str(row.receivedBy),
    receiptEmail: str(row.receiptEmail),
    receiptPhone: str(row.receiptPhone),
    depositAmount: str(row.depositAmount),
    paymentMethod: oneOf(row.paymentMethod, PAYMENT_METHODS, base.paymentMethod),
    checkOrRefNumber: str(row.checkOrRefNumber),
    depositPurpose: oneOf(row.depositPurpose, DEPOSIT_PURPOSES, base.depositPurpose),
  };
}
