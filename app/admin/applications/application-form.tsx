'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  amountInput,
  applicationWarnings,
  deriveTerms,
  parseAmount,
} from '@/lib/applications/calc';
import {
  DEPOSIT_PURPOSES,
  ENTITIES,
  PAYMENT_METHODS,
  emptyApplication,
  type ApplicationFormData,
  type ClientFields,
  type DepositPurpose,
  type EntityName,
  type PaymentMethod,
  type PdfKind,
  type PropertyPrefill,
  type RefundChoice,
  type PrepayChoice,
} from '@/lib/applications/types';

const inputClass =
  'w-full min-h-11 rounded-lg bg-[#111318] border border-[#2a2d38] px-3 text-sm text-white placeholder:text-[#4b5563] focus:border-[#F8ED1A] focus:outline-none';
const readOnlyClass = `${inputClass} text-[#F8ED1A]`;

type SectionId = 'property' | 'clients' | 'contacts' | 'checklist' | 'receipt';

const SECTION_COPY: Record<SectionId, { title: string; subtitle: string }> = {
  property: {
    title: 'Property & terms',
    subtitle: 'Entered once and copied onto every matching line',
  },
  clients: {
    title: 'Clients',
    subtitle: 'Client #2 is optional',
  },
  contacts: {
    title: 'Emergency contacts & references',
    subtitle: 'Three references and two emergency contacts',
  },
  checklist: {
    title: 'Application checklist',
    subtitle: 'Requirement boxes and the last two years of residences',
  },
  receipt: {
    title: 'Paid deposit receipt',
    subtitle: 'Recibo de depósito. Signature lines stay blank',
  },
};

function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block min-w-0 ${className ?? ''}`}>
      <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#8892a4]">
        {label}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-[#6b7280]">{hint}</span> : null}
    </label>
  );
}

function Choice({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-11 rounded-lg border px-3 text-left text-sm font-semibold ${
        active
          ? 'border-[#F8ED1A] bg-[rgba(248,237,26,.12)] text-[#F8ED1A]'
          : 'border-[#2a2d38] text-[#c5cdd8] hover:border-[#4b5563]'
      }`}
    >
      {label}
    </button>
  );
}

function filePart(value: string): string {
  const clean = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return clean || 'property';
}

function localDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function pdfFileName(kind: PdfKind, data: ApplicationFormData): string {
  const date = localDate();
  const address = filePart(data.addressLine1 || data.city || 'property');
  if (kind === 'checklist') return `Checklist_${address}_${date}.pdf`;
  if (kind === 'agreement') return `Agreement_${address}_${date}.pdf`;
  return `Receipt_${filePart(data.receiptNumber || data.addressLine1 || 'receipt')}_${date}.pdf`;
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 20000);
}

function printBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('title', 'Print application PDF');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.src = url;
  iframe.onload = () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(() => {
      iframe.remove();
      URL.revokeObjectURL(url);
    }, 60000);
  };
  document.body.appendChild(iframe);
}

function moneyText(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '';
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export default function ApplicationForm({ properties }: { properties: PropertyPrefill[] }) {
  const [form, setForm] = useState<ApplicationFormData>(emptyApplication);
  const [propertyId, setPropertyId] = useState('');
  const [prefillNote, setPrefillNote] = useState('');
  const [paymentOverride, setPaymentOverride] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<SectionId, boolean>>({
    property: true,
    clients: true,
    contacts: true,
    checklist: true,
    receipt: true,
  });
  const [busy, setBusy] = useState<PdfKind | 'all' | null>(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{ url: string; name: string; blob: Blob } | null>(null);
  const previewUrl = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    };
  }, []);

  function rememberPreview(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = url;
    setPreview({ url, name, blob });
  }

  function closePreview() {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
    setPreview(null);
  }

  const derived = useMemo(() => deriveTerms(form, null), [form]);
  const paymentText =
    paymentOverride != null
      ? paymentOverride
      : derived.principalAndInterest == null
        ? ''
        : amountInput(derived.principalAndInterest);
  const paymentNumber = parseAmount(paymentText);
  const monthlyTotal =
    paymentNumber == null && !form.monthlyTaxes && !form.monthlyInsurance && !form.monthlyServiceFee
      ? null
      : (paymentNumber ?? 0) +
        (parseAmount(form.monthlyTaxes) ?? 0) +
        (parseAmount(form.monthlyInsurance) ?? 0) +
        (parseAmount(form.monthlyServiceFee) ?? 0);

  const payload = useMemo<ApplicationFormData>(
    () => ({ ...form, monthlyPayment: paymentText }),
    [form, paymentText],
  );
  const warnings = useMemo(
    () => applicationWarnings(payload, derived, paymentText),
    [payload, derived, paymentText],
  );
  const warningList = [
    ...warnings.general,
    ...warnings.checklist.map((item) => `Checklist: ${item}`),
    ...warnings.agreement.map((item) => `Agreement: ${item}`),
    ...warnings.receipt.map((item) => `Receipt: ${item}`),
  ];

  function patch(partial: Partial<ApplicationFormData>) {
    setForm((current) => ({ ...current, ...partial }));
  }

  function patchClient(which: 'client1' | 'client2', partial: Partial<ClientFields>) {
    setForm((current) => ({ ...current, [which]: { ...current[which], ...partial } }));
  }

  function selectProperty(id: string) {
    setPropertyId(id);
    setPaymentOverride(null);
    const property = properties.find((item) => item.id === id);
    if (!property) {
      setPrefillNote('');
      return;
    }
    const contract = property.contract;
    const cityLine = [property.city, [property.state, property.zipCode].filter(Boolean).join(' ')]
      .filter(Boolean)
      .join(', ');
    patch({
      addressLine1: property.address,
      addressLine2: cityLine,
      city: property.city,
      state: property.state,
      zipCode: property.zipCode,
      totalAmount: amountInput(contract?.totalAmount ?? property.price),
      downPayment: amountInput(contract?.downPayment ?? property.downPayment),
      annualInterestRate: amountInput(contract?.interestRate ?? property.interestRate),
      termYears: String(contract?.termInYears ?? 30),
      monthlyTaxes: amountInput(contract?.monthlyTaxes ?? property.annualTaxes / 12),
      monthlyInsurance: amountInput(contract?.monthlyInsurance ?? property.annualInsurance / 12),
      monthlyServiceFee: amountInput(contract?.monthlyServFee ?? 39),
      startDate: contract?.startDate ?? form.startDate,
    });
    setPrefillNote(
      contract
        ? 'Filled from the active contract. Taxes and insurance are the contract monthly amounts.'
        : 'Filled from the property. Monthly taxes and insurance are the annual figures divided by 12.',
    );
  }

  async function fetchPdf(kind: PdfKind): Promise<Blob> {
    const response = await fetch('/api/admin/applications/pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, data: payload }),
    });
    if (!response.ok) {
      if (response.status === 401) throw new Error('Admin session expired. Sign in again.');
      throw new Error('Could not generate the PDF.');
    }
    return response.blob();
  }

  async function run(kind: PdfKind, action: 'preview' | 'download' | 'print') {
    setBusy(kind);
    setError('');
    try {
      const blob = await fetchPdf(kind);
      const name = pdfFileName(kind, payload);
      if (action === 'download') downloadBlob(blob, name);
      else if (action === 'print') printBlob(blob);
      else if (window.innerWidth < 768) {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener');
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else {
        rememberPreview(blob, name);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not generate the PDF.');
    } finally {
      setBusy(null);
    }
  }

  async function generateAll() {
    setBusy('all');
    setError('');
    try {
      const kinds: PdfKind[] = ['checklist', 'agreement', 'receipt'];
      for (const kind of kinds) {
        const blob = await fetchPdf(kind);
        downloadBlob(blob, pdfFileName(kind, payload));
        await new Promise((resolve) => window.setTimeout(resolve, 350));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not generate the PDFs.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="pb-24 md:pb-8">
      <div className="mb-5">
        <h1 className="text-[21px] font-black uppercase tracking-tight text-white">
          Applications <span className="text-[#F8ED1A]">& receipts</span>
        </h1>
        <p className="mt-1 max-w-3xl text-[13px] text-[#8892a4]">
          Fill this once. Signature lines, date-of-signature lines, and initials stay blank for
          handwriting. Three Letter PDFs are generated in the browser session and are not saved.
        </p>
      </div>

      <Section
        id="property"
        open={open.property}
        onToggle={() => setOpen((current) => ({ ...current, property: !current.property }))}
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="Property" className="md:col-span-2">
            <select
              className={inputClass}
              value={propertyId}
              onChange={(event) => selectProperty(event.target.value)}
            >
              <option value="">Enter manually</option>
              {properties.map((property) => (
                <option key={property.id} value={property.id}>
                  {property.address}, {property.city} {property.state}
                  {property.contract ? ' · active contract' : ''}
                </option>
              ))}
            </select>
            {prefillNote ? <span className="mt-1 block text-[12px] text-[#F8ED1A]">{prefillNote}</span> : null}
          </Field>
          <Field label="Street address" className="md:col-span-2">
            <input className={inputClass} value={form.addressLine1} onChange={(event) => patch({ addressLine1: event.target.value })} />
          </Field>
          <Field label="City, state, ZIP line" className="md:col-span-2" hint="Second address line on the agreement">
            <input className={inputClass} value={form.addressLine2} onChange={(event) => patch({ addressLine2: event.target.value })} />
          </Field>
          <Field label="City">
            <input className={inputClass} value={form.city} onChange={(event) => patch({ city: event.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="State">
              <input className={inputClass} value={form.state} onChange={(event) => patch({ state: event.target.value })} />
            </Field>
            <Field label="ZIP">
              <input className={inputClass} value={form.zipCode} onChange={(event) => patch({ zipCode: event.target.value })} />
            </Field>
          </div>
          <Field label="Entity" className="md:col-span-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ENTITIES.map((entity) => (
                <Choice
                  key={entity}
                  label={entity}
                  active={form.entity === entity}
                  onClick={() => patch({ entity: entity as EntityName })}
                />
              ))}
            </div>
          </Field>
          <Field label="Total amount">
            <input inputMode="decimal" className={inputClass} value={form.totalAmount} onChange={(event) => patch({ totalAmount: event.target.value })} />
          </Field>
          <Field label="Down payment">
            <input inputMode="decimal" className={inputClass} value={form.downPayment} onChange={(event) => patch({ downPayment: event.target.value })} />
          </Field>
          <Field label="Initial deposit">
            <input inputMode="decimal" className={inputClass} value={form.initialDeposit} onChange={(event) => patch({ initialDeposit: event.target.value })} />
          </Field>
          <Field label="Remaining down payment">
            <input inputMode="decimal" className={inputClass} value={form.remainingDownPayment} onChange={(event) => patch({ remainingDownPayment: event.target.value })} />
          </Field>
          <Field label="Remaining balance" hint="Total minus down payment">
            <input readOnly className={readOnlyClass} value={derived.remainingBalance == null ? '' : amountInput(derived.remainingBalance)} />
          </Field>
          <Field label="Term in years">
            <input inputMode="decimal" className={inputClass} value={form.termYears} onChange={(event) => patch({ termYears: event.target.value })} />
          </Field>
          <Field label="Annual interest rate (%)">
            <input inputMode="decimal" className={inputClass} value={form.annualInterestRate} onChange={(event) => patch({ annualInterestRate: event.target.value })} />
          </Field>
          <Field label="Payments per year">
            <input inputMode="decimal" className={inputClass} value={form.paymentsPerYear} onChange={(event) => patch({ paymentsPerYear: event.target.value })} />
          </Field>
          <Field
            label="Monthly payment"
            hint={
              derived.principalAndInterest == null
                ? 'Enter price, down payment, and term to calculate'
                : `Amortized ${moneyText(derived.principalAndInterest)}`
            }
          >
            <input
              inputMode="decimal"
              className={inputClass}
              value={paymentText}
              onChange={(event) => setPaymentOverride(event.target.value)}
            />
            {paymentOverride != null ? (
              <button type="button" className="mt-1 min-h-11 text-left text-[12px] font-bold text-[#F8ED1A]" onClick={() => setPaymentOverride(null)}>
                Use calculated payment
              </button>
            ) : null}
          </Field>
          <Field label="Monthly taxes">
            <input inputMode="decimal" className={inputClass} value={form.monthlyTaxes} onChange={(event) => patch({ monthlyTaxes: event.target.value })} />
          </Field>
          <Field label="Monthly insurance">
            <input inputMode="decimal" className={inputClass} value={form.monthlyInsurance} onChange={(event) => patch({ monthlyInsurance: event.target.value })} />
          </Field>
          <Field label="Monthly service fee">
            <input inputMode="decimal" className={inputClass} value={form.monthlyServiceFee} onChange={(event) => patch({ monthlyServiceFee: event.target.value })} />
          </Field>
          <Field label="Monthly total" hint="Payment + taxes + insurance + service fee">
            <input readOnly className={readOnlyClass} value={monthlyTotal == null ? '' : amountInput(monthlyTotal)} />
          </Field>
          <Field label="Start date">
            <input type="date" className={inputClass} value={form.startDate} onChange={(event) => patch({ startDate: event.target.value })} />
          </Field>
          <Field label="Signing / move-in deadline">
            <input type="date" className={inputClass} value={form.signingDeadline} onChange={(event) => patch({ signingDeadline: event.target.value })} />
          </Field>
          <Field label="Signing fee">
            <input inputMode="decimal" className={inputClass} value={form.signingFee} onChange={(event) => patch({ signingFee: event.target.value })} />
          </Field>
          <Field label="Estimated inspection cost">
            <input inputMode="decimal" className={inputClass} value={form.estimatedInspectionCost} onChange={(event) => patch({ estimatedInspectionCost: event.target.value })} />
          </Field>
          <Field label="Estimated appraisal cost">
            <input inputMode="decimal" className={inputClass} value={form.estimatedAppraisalCost} onChange={(event) => patch({ estimatedAppraisalCost: event.target.value })} />
          </Field>
          <Field label="Deposit and down payment" className="md:col-span-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Choice label="Non-refundable" active={form.refundable === 'non-refundable'} onClick={() => patch({ refundable: 'non-refundable' satisfies RefundChoice })} />
              <Choice label="Refundable" active={form.refundable === 'refundable'} onClick={() => patch({ refundable: 'refundable' satisfies RefundChoice })} />
            </div>
          </Field>
          <Field label="Prepayment penalty" className="md:col-span-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_8rem]">
              <Choice label="No penalty" active={form.prepayment === 'none'} onClick={() => patch({ prepayment: 'none' satisfies PrepayChoice })} />
              <Choice label="No prepay for X years" active={form.prepayment === 'years'} onClick={() => patch({ prepayment: 'years' satisfies PrepayChoice })} />
              <input
                inputMode="decimal"
                aria-label="Prepayment years"
                placeholder="Years"
                disabled={form.prepayment !== 'years'}
                className={inputClass}
                value={form.prepaymentYears}
                onChange={(event) => patch({ prepaymentYears: event.target.value })}
              />
            </div>
          </Field>
        </div>
      </Section>

      <Section
        id="clients"
        open={open.clients}
        onToggle={() => setOpen((current) => ({ ...current, clients: !current.clients }))}
      >
        <ClientBlock title="Client #1" value={form.client1} onChange={(partial) => patchClient('client1', partial)} />
        <ClientBlock title="Client #2" value={form.client2} onChange={(partial) => patchClient('client2', partial)} />
      </Section>

      <Section
        id="contacts"
        open={open.contacts}
        onToggle={() => setOpen((current) => ({ ...current, contacts: !current.contacts }))}
      >
        {[0, 1].map((index) => {
          const key = index === 0 ? 'emergency1' : 'emergency2';
          const contact = form[key];
          return (
            <div key={key} className="mb-4">
              <h3 className="mb-2 text-sm font-black text-white">Emergency contact #{index + 1}</h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <Field label="Name">
                  <input className={inputClass} value={contact.name} onChange={(event) => patch({ [key]: { ...contact, name: event.target.value } })} />
                </Field>
                <Field label="Phone">
                  <input className={inputClass} value={contact.phone} onChange={(event) => patch({ [key]: { ...contact, phone: event.target.value } })} />
                </Field>
                <Field label="Address" className="md:col-span-2">
                  <input className={inputClass} value={contact.address} onChange={(event) => patch({ [key]: { ...contact, address: event.target.value } })} />
                </Field>
              </div>
            </div>
          );
        })}
        {form.references.map((reference, index) => (
          <div key={index} className="mb-4">
            <h3 className="mb-2 text-sm font-black text-white">Reference #{index + 1}</h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <Field label="Name">
                <input
                  className={inputClass}
                  value={reference.name}
                  onChange={(event) => {
                    const references = [...form.references] as ApplicationFormData['references'];
                    references[index] = { ...reference, name: event.target.value };
                    patch({ references });
                  }}
                />
              </Field>
              <Field label="Phone">
                <input
                  className={inputClass}
                  value={reference.phone}
                  onChange={(event) => {
                    const references = [...form.references] as ApplicationFormData['references'];
                    references[index] = { ...reference, phone: event.target.value };
                    patch({ references });
                  }}
                />
              </Field>
              <Field label="Relationship">
                <input
                  className={inputClass}
                  value={reference.relationship}
                  onChange={(event) => {
                    const references = [...form.references] as ApplicationFormData['references'];
                    references[index] = { ...reference, relationship: event.target.value };
                    patch({ references });
                  }}
                />
              </Field>
            </div>
          </div>
        ))}
      </Section>

      <Section
        id="checklist"
        open={open.checklist}
        onToggle={() => setOpen((current) => ({ ...current, checklist: !current.checklist }))}
      >
        <div className="mb-4 grid grid-cols-1 gap-2">
          {(
            [
              ['completedApplication', 'Completed application / Solicitud completada'],
              ['validPhotoId', 'Valid photo ID / Identificación con foto'],
              ['bankStatements', 'Bank statements / Estados de cuenta'],
              ['employmentInfo', 'Employment information / Información de empleo'],
              ['residentialHistory', 'Residential history / Historial de residencia'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex min-h-11 items-center gap-3 rounded-lg border border-[#2a2d38] px-3">
              <input
                type="checkbox"
                className="size-5 accent-[#F8ED1A]"
                checked={form.checklist[key]}
                onChange={(event) =>
                  patch({ checklist: { ...form.checklist, [key]: event.target.checked } })
                }
              />
              <span className="text-sm text-white">{label}</span>
            </label>
          ))}
        </div>
        {form.residences.map((residence, index) => (
          <div key={index} className="mb-4">
            <h3 className="mb-2 text-sm font-black text-white">Residence #{index + 1}</h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <Field label="Address" className="md:col-span-2">
                <input
                  className={inputClass}
                  value={residence.address}
                  onChange={(event) => {
                    const residences = [...form.residences] as ApplicationFormData['residences'];
                    residences[index] = { ...residence, address: event.target.value };
                    patch({ residences });
                  }}
                />
              </Field>
              <Field label="Landlord name">
                <input
                  className={inputClass}
                  value={residence.landlordName}
                  onChange={(event) => {
                    const residences = [...form.residences] as ApplicationFormData['residences'];
                    residences[index] = { ...residence, landlordName: event.target.value };
                    patch({ residences });
                  }}
                />
              </Field>
              <Field label="Landlord phone">
                <input
                  className={inputClass}
                  value={residence.landlordPhone}
                  onChange={(event) => {
                    const residences = [...form.residences] as ApplicationFormData['residences'];
                    residences[index] = { ...residence, landlordPhone: event.target.value };
                    patch({ residences });
                  }}
                />
              </Field>
              <Field label="Monthly rent">
                <input
                  inputMode="decimal"
                  className={inputClass}
                  value={residence.monthlyRent}
                  onChange={(event) => {
                    const residences = [...form.residences] as ApplicationFormData['residences'];
                    residences[index] = { ...residence, monthlyRent: event.target.value };
                    patch({ residences });
                  }}
                />
              </Field>
            </div>
          </div>
        ))}
      </Section>

      <Section
        id="receipt"
        open={open.receipt}
        onToggle={() => setOpen((current) => ({ ...current, receipt: !current.receipt }))}
      >
        <div className="mb-3">
          <button
            type="button"
            className="min-h-11 rounded-lg border border-[#2a2d38] px-3 text-sm font-bold text-[#F8ED1A]"
            onClick={() =>
              patch({
                receivedFrom: form.client1.name,
                receiptEmail: form.client1.email,
                receiptPhone: form.client1.phone,
                depositAmount: form.depositAmount || form.initialDeposit,
              })
            }
          >
            Copy client #1 into the receipt
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="Receipt number">
            <input className={inputClass} value={form.receiptNumber} onChange={(event) => patch({ receiptNumber: event.target.value })} />
          </Field>
          <Field label="Receipt date">
            <input type="date" className={inputClass} value={form.receiptDate} onChange={(event) => patch({ receiptDate: event.target.value })} />
          </Field>
          <Field label="Received from" className="md:col-span-2">
            <input className={inputClass} value={form.receivedFrom} onChange={(event) => patch({ receivedFrom: event.target.value })} />
          </Field>
          <Field label="Received by">
            <input className={inputClass} value={form.receivedBy} onChange={(event) => patch({ receivedBy: event.target.value })} />
          </Field>
          <Field label="Phone">
            <input className={inputClass} value={form.receiptPhone} onChange={(event) => patch({ receiptPhone: event.target.value })} />
          </Field>
          <Field label="Email" className="md:col-span-2">
            <input className={inputClass} value={form.receiptEmail} onChange={(event) => patch({ receiptEmail: event.target.value })} />
          </Field>
          <Field label="Deposit amount">
            <input inputMode="decimal" className={inputClass} value={form.depositAmount} onChange={(event) => patch({ depositAmount: event.target.value })} />
          </Field>
          <Field label="Check or reference number">
            <input className={inputClass} value={form.checkOrRefNumber} onChange={(event) => patch({ checkOrRefNumber: event.target.value })} />
          </Field>
          <Field label="Payment method" className="md:col-span-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {PAYMENT_METHODS.map((method) => (
                <Choice key={method} label={method} active={form.paymentMethod === method} onClick={() => patch({ paymentMethod: method as PaymentMethod })} />
              ))}
            </div>
          </Field>
          <Field label="Deposit purpose" className="md:col-span-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {DEPOSIT_PURPOSES.map((purpose) => (
                <Choice key={purpose} label={purpose} active={form.depositPurpose === purpose} onClick={() => patch({ depositPurpose: purpose as DepositPurpose })} />
              ))}
            </div>
          </Field>
        </div>
      </Section>

      {warningList.length > 0 ? (
        <div className="mb-4 rounded-xl border border-[rgba(248,237,26,.35)] bg-[rgba(248,237,26,.08)] px-4 py-3 text-[13px] text-[#F8ED1A]">
          <p className="font-black">Check these before printing. Generation is not blocked.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {warningList.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {error ? (
        <p className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>
      ) : null}

      <div className="rounded-xl border border-[#2a2d38] bg-[#0d1117] px-4 py-3">
        <div className="flex flex-col gap-2">
          {(['checklist', 'agreement', 'receipt'] as const).map((kind) => (
            <div key={kind} className="grid grid-cols-3 gap-2 sm:grid-cols-[7.5rem_1fr_1fr_1fr] sm:items-center">
              <span className="col-span-3 text-[11px] font-bold uppercase tracking-wide text-[#8892a4] sm:col-span-1">
                {kind === 'checklist' ? 'Checklist' : kind === 'agreement' ? 'Agreement' : 'Receipt'}
              </span>
              <button type="button" disabled={busy !== null} className="min-h-11 rounded-lg border border-[#2a2d38] text-sm font-bold text-white disabled:opacity-50" onClick={() => run(kind, 'preview')}>
                {busy === kind ? '…' : 'Preview'}
              </button>
              <button type="button" disabled={busy !== null} className="min-h-11 rounded-lg bg-[#F8ED1A] text-sm font-black text-[#0d1117] disabled:opacity-50" onClick={() => run(kind, 'download')}>
                Download
              </button>
              <button type="button" disabled={busy !== null} className="min-h-11 rounded-lg border border-[#2a2d38] text-sm font-bold text-white disabled:opacity-50" onClick={() => run(kind, 'print')}>
                Print
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={busy !== null}
            onClick={generateAll}
            className="min-h-11 rounded-lg border border-[#F8ED1A] text-sm font-black text-[#F8ED1A] disabled:opacity-50"
          >
            {busy === 'all' ? 'Generating all 3…' : 'Generate all 3'}
          </button>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#2a2d38] bg-[#0d1117]/95 px-4 py-2 backdrop-blur md:hidden">
        <button
          type="button"
          disabled={busy !== null}
          onClick={generateAll}
          className="min-h-11 w-full rounded-lg bg-[#F8ED1A] text-sm font-black text-[#0d1117] disabled:opacity-50"
        >
          {busy === 'all' ? 'Generating all 3…' : 'Generate all 3'}
        </button>
      </div>

      {preview ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 md:items-center">
          <div className="flex h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#2a2d38] bg-[#0d1117]">
            <div className="flex items-center justify-between gap-2 border-b border-[#2a2d38] px-3 py-2">
              <p className="truncate text-sm font-bold text-white">{preview.name}</p>
              <div className="flex shrink-0 gap-2">
                <button type="button" className="min-h-11 rounded-lg border border-[#2a2d38] px-3 text-sm font-bold text-white" onClick={() => printBlob(preview.blob)}>
                  Print
                </button>
                <button type="button" className="min-h-11 rounded-lg bg-[#F8ED1A] px-3 text-sm font-black text-[#0d1117]" onClick={() => downloadBlob(preview.blob, preview.name)}>
                  Download
                </button>
                <button
                  type="button"
                  className="min-h-11 rounded-lg border border-[#2a2d38] px-3 text-sm font-bold text-white"
                  onClick={closePreview}
                >
                  Close
                </button>
              </div>
            </div>
            <iframe title={preview.name} src={preview.url} className="min-h-0 w-full flex-1 bg-white" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Section({
  id,
  open,
  onToggle,
  children,
}: {
  id: SectionId;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const copy = SECTION_COPY[id];
  return (
    <section className="mb-3 overflow-hidden rounded-xl border border-[#2a2d38] bg-[#0d1117]">
      <button type="button" onClick={onToggle} className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left">
        <span>
          <span className="block font-black tracking-tight text-white">{copy.title}</span>
          <span className="block text-[12px] text-[#8892a4]">{copy.subtitle}</span>
        </span>
        <span className="text-xl leading-none text-[#F8ED1A]" aria-hidden>
          {open ? '−' : '+'}
        </span>
      </button>
      {open ? <div className="border-t border-[#2a2d38] px-4 py-4">{children}</div> : null}
    </section>
  );
}

function ClientBlock({
  title,
  value,
  onChange,
}: {
  title: string;
  value: ClientFields;
  onChange: (partial: Partial<ClientFields>) => void;
}) {
  return (
    <div className="mb-5">
      <h3 className="mb-2 text-sm font-black text-white">{title}</h3>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Field label="Full name">
          <input className={inputClass} value={value.name} onChange={(event) => onChange({ name: event.target.value })} />
        </Field>
        <Field label="Phone">
          <input className={inputClass} value={value.phone} onChange={(event) => onChange({ phone: event.target.value })} />
        </Field>
        <Field label="Address" className="md:col-span-2">
          <input className={inputClass} value={value.address} onChange={(event) => onChange({ address: event.target.value })} />
        </Field>
        <Field label="Email">
          <input className={inputClass} value={value.email} onChange={(event) => onChange({ email: event.target.value })} />
        </Field>
        <Field label="Workplace">
          <input className={inputClass} value={value.workplace} onChange={(event) => onChange({ workplace: event.target.value })} />
        </Field>
        <Field label="Monthly income">
          <input inputMode="decimal" className={inputClass} value={value.income} onChange={(event) => onChange({ income: event.target.value })} />
        </Field>
      </div>
    </div>
  );
}
