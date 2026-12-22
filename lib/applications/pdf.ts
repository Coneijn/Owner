import fs from 'fs';
import path from 'path';
import { PDFDocument, PDFFont, PDFPage, rgb, type RGB } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {
  deriveTerms,
  formatAmount,
  formatPlain,
  formatSlashDate,
  fullAddress,
  isApproxAmount,
  parseAmount,
  splitDate,
} from './calc';
import type { ApplicationFormData, EmergencyContact, PdfKind, ReferenceContact, ResidenceFields } from './types';

const PAGE_HEIGHT = 792;
/** Arial/Liberation descender share of the em box. Baseline sits this far above the glyph-box bottom. */
const BASELINE_FROM_TOP = 0.79;
const BASELINE_LIFT = 0.35;
const INK: RGB = rgb(0.05, 0.08, 0.16);
const BLACK: RGB = rgb(0, 0, 0);
const WHITE: RGB = rgb(1, 1, 1);

type Fonts = { regular: PDFFont; bold: PDFFont };

type Field = {
  text: string;
  x: number;
  /** pdfplumber distance from the top of the page to the top of the template glyphs on this line. */
  top: number;
  /** Template font size used to place the shared baseline. */
  size: number;
  maxX: number;
  bold?: boolean;
  align?: 'left' | 'right' | 'center';
  /** Paint size before shrink-to-fit. Defaults to `size`. */
  drawSize?: number;
  minSize?: number;
  /** Explicit pdf-lib baseline. Used for the image receipt, which has no text glyphs. */
  baseline?: number;
  /** Printed template repairs use black so they match the original type. */
  color?: RGB;
};

const templateBytes = new Map<string, Uint8Array>();
const fontBytes = new Map<string, Uint8Array>();

function readAsset(folder: string, name: string, cache: Map<string, Uint8Array>): Uint8Array {
  const hit = cache.get(name);
  if (hit) return hit;
  const bytes = fs.readFileSync(path.join(process.cwd(), folder, name));
  const copy = new Uint8Array(bytes);
  cache.set(name, copy);
  return copy;
}

function baselineFromTop(top: number, templateSize: number): number {
  return PAGE_HEIGHT - top - templateSize * BASELINE_FROM_TOP + BASELINE_LIFT;
}

function drawField(page: PDFPage, fonts: Fonts, field: Field) {
  const text = field.text.trim();
  if (!text) return;
  const font = field.bold ? fonts.bold : fonts.regular;
  const maxWidth = Math.max(6, field.maxX - field.x);
  let size = field.drawSize ?? field.size;
  const minSize = field.minSize ?? 6.5;
  while (size > minSize && font.widthOfTextAtSize(text, size) > maxWidth - 0.5) {
    size = Math.round((size - 0.25) * 100) / 100;
  }
  const width = font.widthOfTextAtSize(text, size);
  let x = field.x;
  if (field.align === 'right') x = field.maxX - width;
  if (field.align === 'center') x = field.x + (maxWidth - width) / 2;
  if (x < field.x) x = field.x;
  const y = field.baseline ?? baselineFromTop(field.top, field.size);
  page.drawText(text, { x, y, size, font, color: field.color ?? INK });
}

function mask(page: PDFPage, x: number, top: number, width: number, height: number) {
  page.drawRectangle({
    x,
    y: PAGE_HEIGHT - top - height,
    width,
    height,
    color: WHITE,
    borderWidth: 0,
  });
}

function drawBoxX(page: PDFPage, x: number, top: number, width: number, height: number) {
  const y = PAGE_HEIGHT - top - height;
  const inset = Math.min(width, height) * 0.22;
  const line = { thickness: 1.25, color: INK };
  page.drawLine({ start: { x: x + inset, y: y + inset }, end: { x: x + width - inset, y: y + height - inset }, ...line });
  page.drawLine({ start: { x: x + inset, y: y + height - inset }, end: { x: x + width - inset, y: y + inset }, ...line });
}

function markBlank(page: PDFPage, fonts: Fonts, x0: number, x1: number, top: number, size: number) {
  drawField(page, fonts, { text: 'X', x: x0, top, size, maxX: x1, bold: true, align: 'center', minSize: size });
}

async function prepare(templateName: string, pageIndexes: number[]) {
  const source = await PDFDocument.load(readAsset('public/templates', templateName, templateBytes));
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fonts: Fonts = {
    regular: await doc.embedFont(readAsset('public/fonts', 'LiberationSans-Regular.ttf', fontBytes), { subset: true }),
    bold: await doc.embedFont(readAsset('public/fonts', 'LiberationSans-Bold.ttf', fontBytes), { subset: true }),
  };
  const copied = await doc.copyPages(source, pageIndexes);
  copied.forEach((page) => doc.addPage(page));
  return { doc, fonts, pages: doc.getPages() };
}

function money(value: string): string {
  return formatAmount(value, false);
}

function moneyDollar(value: string): string {
  return formatAmount(value, true);
}

function fromNumber(value: number | null, withDollar: boolean): string {
  if (value == null || !Number.isFinite(value)) return '';
  return formatAmount(String(value), withDollar);
}

function printedTerms(data: ApplicationFormData) {
  const derived = deriveTerms(data, null);
  const payment = data.monthlyPayment.trim() ? parseAmount(data.monthlyPayment) : derived.principalAndInterest;
  const taxes = parseAmount(data.monthlyTaxes) ?? 0;
  const insurance = parseAmount(data.monthlyInsurance) ?? 0;
  const fee = parseAmount(data.monthlyServiceFee) ?? 0;
  const total = payment == null ? null : payment + taxes + insurance + fee;
  return {
    payment: fromNumber(payment, false),
    paymentDollar: fromNumber(payment, true),
    balance: fromNumber(derived.remainingBalance, false),
    balanceDollar: fromNumber(derived.remainingBalance, true),
    total: fromNumber(total, false),
    totalDollar: fromNumber(total, true),
  };
}

function plain(value: string): string {
  return formatPlain(value);
}

function writeDateParts(
  page: PDFPage,
  fonts: Fonts,
  iso: string,
  parts: { month: [number, number]; day: [number, number]; year: [number, number] },
  top: number,
  size: number,
) {
  const date = splitDate(iso);
  if (!date) return;
  drawField(page, fonts, { text: date.month, x: parts.month[0], top, size, maxX: parts.month[1], align: 'center' });
  drawField(page, fonts, { text: date.day, x: parts.day[0], top, size, maxX: parts.day[1], align: 'center' });
  drawField(page, fonts, { text: date.year, x: parts.year[0], top, size, maxX: parts.year[1], align: 'center' });
}

function patchTypos(kind: PdfKind, pages: PDFPage[], fonts: Fonts) {
  if (kind === 'checklist') {
    // Checklist p2, Residence #3: stray "l" after "Nombre del arrendador:".
    mask(pages[1], 299.95, 570.9, 3.05, 12.6);
    return;
  }
  if (kind !== 'agreement') return;

  const references = pages[1];
  // "Teleforno" → "Teléfono" on reference rows a and b (Arial Bold 10).
  for (const top of [59.5, 105.5]) {
    mask(references, 362.4, top - 1.1, 46.2, 12.2);
    drawField(references, fonts, {
      text: 'Teléfono',
      x: 362.88,
      top,
      size: 10,
      maxX: 416,
      bold: true,
      minSize: 9,
      color: BLACK,
    });
  }

  // Agreement p4: "Costo Estimado de de tasación" → "Costo Estimado de tasación".
  // Cover the extra "de" and the original word, then set "tasación" one space after "de".
  mask(pages[3], 194.8, 615.8, 52.8, 12.2);
  drawField(pages[3], fonts, {
    text: 'tasación',
    x: 195.23,
    top: 617.01,
    size: 10,
    maxX: 290,
    minSize: 10,
    color: BLACK,
  });
}

function fillChecklist(pages: PDFPage[], fonts: Fonts, data: ApplicationFormData) {
  const address = fullAddress(data);
  drawField(pages[0], fonts, { text: address, x: 74, top: 44.3, size: 11, maxX: 357 });
  drawField(pages[1], fonts, { text: address, x: 286, top: 43.1, size: 11, maxX: 582 });

  const boxes: Array<[keyof ApplicationFormData['checklist'], number]> = [
    ['completedApplication', 184.82],
    ['validPhotoId', 250.94],
    ['bankStatements', 425.5],
    ['employmentInfo', 520.71],
    ['residentialHistory', 621.78],
  ];
  for (const [key, top] of boxes) {
    if (data.checklist[key]) drawBoxX(pages[0], 73.4, top + 1.15, 10.2, 10.2);
  }

  const rows: Array<{ topAddress: number; topLandlord: number; topPhone: number; topRent: number; rentX: number; rentMax: number }> = [
    { topAddress: 219.8, topLandlord: 260.7, topPhone: 302.1, topRent: 322.8, rentX: 368, rentMax: 497 },
    { topAddress: 385.2, topLandlord: 426.3, topPhone: 467.7, topRent: 488.4, rentX: 366, rentMax: 494 },
    { topAddress: 550.8, topLandlord: 591.9, topPhone: 633.3, topRent: 654.0, rentX: 368, rentMax: 504 },
  ];
  data.residences.forEach((residence, index) => {
    const row = rows[index];
    writeResidence(pages[1], fonts, residence, row);
  });
}

function writeResidence(
  page: PDFPage,
  fonts: Fonts,
  residence: ResidenceFields,
  row: { topAddress: number; topLandlord: number; topPhone: number; topRent: number; rentX: number; rentMax: number },
) {
  drawField(page, fonts, { text: residence.address, x: 74, top: row.topAddress, size: 12, maxX: 497 });
  drawField(page, fonts, { text: residence.landlordName, x: 74, top: row.topLandlord, size: 12, maxX: 497 });
  drawField(page, fonts, { text: residence.landlordPhone, x: 74, top: row.topPhone, size: 12, maxX: 497 });
  drawField(page, fonts, { text: money(residence.monthlyRent), x: row.rentX, top: row.topRent, size: 12, maxX: row.rentMax });
}

function fillAgreement(pages: PDFPage[], fonts: Fonts, data: ApplicationFormData) {
  const page1 = pages[0];
  drawField(page1, fonts, { text: data.addressLine1, x: 256, top: 84.5, size: 10, maxX: 563 });
  drawField(page1, fonts, { text: data.addressLine2, x: 254, top: 108, size: 10, maxX: 561 });

  writeClient(page1, fonts, data.client1, 148.7);
  writeClient(page1, fonts, data.client2, 289.5);

  const terms = printedTerms(data);
  const payment = terms.payment;
  const taxes = money(data.monthlyTaxes);
  const insurance = money(data.monthlyInsurance);
  const total = terms.total;
  drawField(page1, fonts, { text: payment, x: 354, top: 430.2, size: 10, maxX: 455 });
  drawField(page1, fonts, { text: taxes, x: 355, top: 447.5, size: 10, maxX: 456 });
  drawField(page1, fonts, { text: insurance, x: 356, top: 464.7, size: 10, maxX: 457 });
  // The template prints "39.00" between underscore runs. Replace that whole run with one amount.
  if (data.monthlyServiceFee.trim()) {
    mask(page1, 352, 480.6, 112, 12.2);
    drawField(page1, fonts, { text: money(data.monthlyServiceFee), x: 356, top: 482, size: 10, maxX: 458 });
  }
  drawField(page1, fonts, { text: total, x: 354, top: 499.2, size: 10, maxX: 455 });

  writeEmergency(page1, fonts, data.emergency1, 570.9);
  writeEmergency(page1, fonts, data.emergency2, 639.9);

  const page2 = pages[1];
  data.references.forEach((reference, index) => {
    const tops = [
      { name: 59.5, phone: 59.5, relation: 82.5, nameX: 186, nameMax: 310, phoneX: 420, phoneMax: 516, relX: 258, relMax: 460 },
      { name: 105.5, phone: 105.5, relation: 128.5, nameX: 188, nameMax: 312, phoneX: 415, phoneMax: 511, relX: 258, relMax: 466 },
      { name: 151.5, phone: 151.5, relation: 174.5, nameX: 186, nameMax: 310, phoneX: 414, phoneMax: 510, relX: 258, relMax: 477 },
    ][index];
    writeReference(page2, fonts, reference, tops);
  });
  drawField(page2, fonts, { text: data.client1.name, x: 226, top: 244.5, size: 10, maxX: 449 });
  if (data.client2.name.trim()) {
    drawField(page2, fonts, { text: data.client2.name, x: 231, top: 315, size: 10, maxX: 449 });
  }

  const page3 = pages[2];
  drawField(page3, fonts, { text: money(data.initialDeposit), x: 324, top: 39.4, size: 10, maxX: 398 });
  writeDateParts(page3, fonts, data.signingDeadline, {
    month: [297, 319.2],
    day: [322, 355.3],
    year: [358.1, 411],
  }, 56.7, 10);
  drawField(page3, fonts, { text: money(data.remainingDownPayment), x: 336, top: 73.9, size: 10, maxX: 409 });
  drawField(page3, fonts, { text: terms.balance, x: 168, top: 91.2, size: 10, maxX: 247 });
  drawField(page3, fonts, { text: plain(data.termYears), x: 323, top: 91.2, size: 10, maxX: 358, align: 'center' });
  drawField(page3, fonts, { text: plain(data.annualInterestRate), x: 403, top: 91.2, size: 10, maxX: 438, align: 'center' });

  if (data.refundable === 'non-refundable') markBlank(page3, fonts, 247.4, 271.9, 125.8, 11);
  else markBlank(page3, fonts, 373.9, 398.3, 125.8, 11);

  if (!isApproxAmount(data.signingFee, 750)) {
    mask(page3, 153.3, 162.3, 67.2, 12);
    drawField(page3, fonts, { text: moneyDollar(data.signingFee), x: 155, top: 163.6, size: 10, maxX: 218, bold: true });
  }
  drawField(page3, fonts, { text: taxes, x: 153, top: 180.9, size: 10, maxX: 221 });
  drawField(page3, fonts, { text: insurance, x: 315, top: 180.9, size: 10, maxX: 405 });
  if (data.monthlyServiceFee.trim() && !isApproxAmount(data.monthlyServiceFee, 39)) {
    mask(page3, 539.2, 179.6, 18.5, 12);
    drawField(page3, fonts, { text: moneyDollar(data.monthlyServiceFee), x: 539.5, top: 180.9, size: 10, maxX: 590, bold: true });
  }

  drawField(page3, fonts, { text: money(data.initialDeposit), x: 329, top: 272.7, size: 10, maxX: 393 });
  writeDateParts(page3, fonts, data.signingDeadline, {
    month: [388.6, 424.6],
    day: [428.8, 473.9],
    year: [478, 526],
  }, 290.7, 10);
  drawField(page3, fonts, { text: money(data.remainingDownPayment), x: 354, top: 308.7, size: 10, maxX: 454 });
  drawField(page3, fonts, { text: terms.balance, x: 158, top: 326.7, size: 10, maxX: 244 });
  drawField(page3, fonts, { text: plain(data.termYears), x: 338.3, top: 326.7, size: 10, maxX: 356, align: 'center' });
  drawField(page3, fonts, { text: plain(data.annualInterestRate), x: 391, top: 326.7, size: 10, maxX: 421, align: 'center' });

  if (data.refundable === 'non-refundable') drawBoxX(page3, 55.7, 386.2, 10.1, 10.1);
  else drawBoxX(page3, 55.7, 408.6, 10.1, 10.1);

  if (!isApproxAmount(data.signingFee, 750)) {
    mask(page3, 245.7, 446.2, 67.5, 12);
    drawField(page3, fonts, { text: moneyDollar(data.signingFee), x: 248, top: 447.5, size: 10, maxX: 312, bold: true });
  }
  drawField(page3, fonts, { text: taxes, x: 187, top: 464.8, size: 10, maxX: 261 });
  drawField(page3, fonts, { text: insurance, x: 413, top: 464.8, size: 10, maxX: 486 });
  if (data.monthlyServiceFee.trim() && !isApproxAmount(data.monthlyServiceFee, 39)) {
    mask(page3, 229.1, 480.7, 26.2, 12.2);
    drawField(page3, fonts, { text: moneyDollar(data.monthlyServiceFee), x: 229.4, top: 482, size: 10, maxX: 255.5, bold: true, minSize: 6 });
  }

  writeEntity(page3, fonts, data.entity, [
    { x: 315, top: 604.9, size: 10, maxX: 511, bold: false },
    { x: 52, top: 697.5, size: 10, maxX: 236, bold: false },
  ]);
  if (data.entity !== 'Dueno a Dueno LLC') {
    mask(page3, 437.4, 38.2, 132.5, 12.2);
    drawField(page3, fonts, { text: data.entity, x: 442, top: 39.4, size: 10, maxX: 568, bold: true });
    mask(page3, 494, 271.1, 96.5, 12.2);
    drawField(page3, fonts, { text: data.entity, x: 494.4, top: 272.4, size: 10, maxX: 590, bold: true, minSize: 7.5 });
  }

  const page4 = pages[3];
  const years = data.prepayment === 'years';
  drawBoxX(page4, 91.7, years ? 66.2 : 94.6, 10.1, 10.1);
  drawBoxX(page4, 91.7, years ? 156.3 : 182.1, 10.1, 10.1);
  if (years) {
    drawField(page4, fonts, { text: plain(data.prepaymentYears), x: 327.5, top: 67.1, size: 10, maxX: 349.5, align: 'center' });
    drawField(page4, fonts, { text: plain(data.prepaymentYears), x: 481, top: 156.9, size: 10.5, maxX: 509, align: 'center' });
  }
  writeEntity(page4, fonts, data.entity, [
    { x: 38, top: 419, size: 10, maxX: 140, bold: false },
    { x: 38, top: 547.5, size: 10, maxX: 158, bold: false },
  ]);
  drawField(page4, fonts, { text: moneyDollar(data.estimatedInspectionCost), x: 254, top: 470.6, size: 10, maxX: 322 });
  drawField(page4, fonts, { text: moneyDollar(data.estimatedAppraisalCost), x: 254, top: 495.8, size: 10, maxX: 322 });
  drawField(page4, fonts, { text: moneyDollar(data.estimatedInspectionCost), x: 301, top: 593.5, size: 10, maxX: 369 });
  drawField(page4, fonts, { text: moneyDollar(data.estimatedAppraisalCost), x: 301, top: 617, size: 10, maxX: 369 });

  const page6 = pages[5];
  writeEntity(page6, fonts, data.entity, [
    { x: 332, top: 69.2, size: 11, maxX: 452, bold: false },
    { x: 266, top: 171, size: 11, maxX: 384, bold: false },
    { x: 344, top: 270.3, size: 11, maxX: 471, bold: false },
    { x: 311, top: 415.8, size: 11, maxX: 431, bold: false },
  ]);

  writeLoanTable(pages[7], fonts, data);
}

function writeClient(
  page: PDFPage,
  fonts: Fonts,
  client: ApplicationFormData['client1'],
  nameTop: number,
) {
  const addressTop = nameTop + 34.5;
  drawField(page, fonts, { text: client.name, x: 186, top: nameTop, size: 10, maxX: 349 });
  drawField(page, fonts, { text: client.phone, x: 448, top: nameTop, size: 10, maxX: 577 });
  drawField(page, fonts, { text: client.address, x: 110, top: addressTop, size: 10, maxX: nameTop < 200 ? 528 : 578 });
  drawField(page, fonts, { text: client.email, x: 281, top: addressTop + 17.3, size: 10, maxX: 582 });
  drawField(page, fonts, { text: client.workplace, x: 268, top: addressTop + 34.5, size: 10, maxX: 581 });
  drawField(page, fonts, { text: moneyDollar(client.income), x: 242, top: addressTop + 56, size: 10, maxX: 327 });
}

function writeEmergency(page: PDFPage, fonts: Fonts, contact: EmergencyContact, nameTop: number) {
  drawField(page, fonts, { text: contact.name, x: 237, top: nameTop, size: 10, maxX: 528 });
  drawField(page, fonts, { text: contact.phone, x: 237, top: nameTop + 17.3, size: 10, maxX: 528 });
  drawField(page, fonts, { text: contact.address, x: 237, top: nameTop + 34.5, size: 10, maxX: 528 });
}

function writeReference(
  page: PDFPage,
  fonts: Fonts,
  reference: ReferenceContact,
  box: { name: number; phone: number; relation: number; nameX: number; nameMax: number; phoneX: number; phoneMax: number; relX: number; relMax: number },
) {
  drawField(page, fonts, { text: reference.name, x: box.nameX, top: box.name, size: 10, maxX: box.nameMax });
  drawField(page, fonts, { text: reference.phone, x: box.phoneX, top: box.phone, size: 10, maxX: box.phoneMax });
  drawField(page, fonts, { text: reference.relationship, x: box.relX, top: box.relation, size: 10, maxX: box.relMax });
}

function writeEntity(
  page: PDFPage,
  fonts: Fonts,
  entity: string,
  spots: Array<{ x: number; top: number; size: number; maxX: number; bold: boolean }>,
) {
  for (const spot of spots) {
    drawField(page, fonts, { text: entity, ...spot, minSize: 7.5 });
  }
}

function writeLoanTable(page: PDFPage, fonts: Fonts, data: ApplicationFormData) {
  const cell = (text: string, top: number) =>
    drawField(page, fonts, { text, x: 252, top, size: 13, drawSize: 11, maxX: 350, align: 'right', minSize: 7 });

  cell(moneyDollar(data.totalAmount), 97.1);
  cell(moneyDollar(data.downPayment), 118.8);
  const terms = printedTerms(data);
  cell(terms.balanceDollar, 136.8);
  cell(plain(data.termYears), 154.7);
  cell(data.annualInterestRate.trim() ? `${plain(data.annualInterestRate)}%` : '', 172.6);
  cell(plain(data.paymentsPerYear), 190.6);
  cell(terms.paymentDollar, 208.5);
  cell(moneyDollar(data.monthlyTaxes), 226.5);
  cell(moneyDollar(data.monthlyInsurance), 244.4);
  if (data.monthlyServiceFee.trim()) {
    mask(page, 297.5, 261.6, 39.5, 14.2);
    cell(moneyDollar(data.monthlyServiceFee), 262.3);
  }
  cell(terms.totalDollar, 280.3);
  cell(formatSlashDate(data.startDate), 298.2);
}

function fillReceipt(page: PDFPage, fonts: Fonts, data: ApplicationFormData) {
  const line = (text: string, x: number, lineTop: number, maxX: number, size = 10) =>
    drawField(page, fonts, {
      text,
      x,
      top: lineTop,
      size,
      maxX,
      baseline: PAGE_HEIGHT - lineTop + 3.1,
      minSize: 7,
    });

  line(data.receiptNumber, 160, 222, 302);
  line(formatSlashDate(data.receiptDate), 430, 222, 545);
  line(fullAddress(data), 152, 259.8, 545);
  line(data.receivedFrom, 272, 313.2, 545);
  line(data.receivedBy, 250, 327.6, 545);
  line(data.receiptEmail, 180, 342, 545);
  line(data.receiptPhone, 148, 357, 545);
  line(money(data.depositAmount), 240, 411.6, 545);
  line(data.checkOrRefNumber, 260, 457.8, 540);

  const methods: Record<ApplicationFormData['paymentMethod'], number> = {
    Cash: 54,
    Check: 148.2,
    Zelle: 240,
    'Money Order': 286.8,
    Other: 367.8,
  };
  drawBoxX(page, methods[data.paymentMethod], 431, 9.6, 9.6);

  const purposes: Record<ApplicationFormData['depositPurpose'], number> = {
    'Hold Deposit': 54,
    'Down Payment': 232.2,
    'First Month': 349.8,
    Other: 465,
  };
  drawBoxX(page, purposes[data.depositPurpose], 478.2, 9.6, 9.4);

  if (data.entity === 'Volunteer Homes LLC') {
    mask(page, 114, 262.4, 80, 14);
    line(data.entity, 116, 274.2, 540, 9);
    mask(page, 184, 361.4, 100, 13);
    drawField(page, fonts, {
      text: data.entity,
      x: 186,
      top: 364.2,
      size: 9,
      maxX: 545,
      baseline: PAGE_HEIGHT - 364.2 - 9 * BASELINE_FROM_TOP + 0.4,
      bold: true,
      minSize: 7.5,
    });
  }
}

export async function buildApplicationPdf(kind: PdfKind, data: ApplicationFormData): Promise<Uint8Array> {
  if (kind === 'checklist') {
    const { doc, fonts, pages } = await prepare('application-checklist.pdf', [0, 1]);
    patchTypos('checklist', pages, fonts);
    fillChecklist(pages, fonts, data);
    doc.setTitle('Application Checklist');
    doc.setAuthor(data.entity);
    return doc.save();
  }
  if (kind === 'agreement') {
    const { doc, fonts, pages } = await prepare('application-agreement-sheet.pdf', [0, 1, 2, 3, 4, 5, 6, 7]);
    patchTypos('agreement', pages, fonts);
    fillAgreement(pages, fonts, data);
    doc.setTitle('Application & Agreement Sheet');
    doc.setAuthor(data.entity);
    return doc.save();
  }
  const { doc, fonts, pages } = await prepare('application-agreement-sheet.pdf', [8]);
  fillReceipt(pages[0], fonts, data);
  doc.setTitle('Paid Deposit Receipt');
  doc.setAuthor(data.entity);
  return doc.save();
}
