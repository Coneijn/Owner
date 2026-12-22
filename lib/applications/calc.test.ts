import assert from 'node:assert/strict';
import test from 'node:test';
import { deriveTerms, monthlyPrincipalAndInterest, parseAmount } from './calc';
import { emptyApplication } from './types';

test('amortizes a standard 30-year monthly loan', () => {
  const payment = monthlyPrincipalAndInterest(100000, 10, 30, 12);
  assert.ok(payment != null);
  assert.ok(Math.abs(payment - 877.57) < 0.01);
});

test('remaining balance is price minus down payment', () => {
  const data = {
    ...emptyApplication(),
    totalAmount: '200000',
    downPayment: '15000',
    annualInterestRate: '10',
    termYears: '30',
    paymentsPerYear: '12',
    monthlyTaxes: '120',
    monthlyInsurance: '80',
    monthlyServiceFee: '39',
  };
  const derived = deriveTerms(data, null);
  assert.equal(derived.remainingBalance, 185000);
  assert.ok(derived.principalAndInterest != null);
  assert.ok(Math.abs((derived.principalAndInterest ?? 0) - 1623.51) < 0.05);
  assert.ok(derived.monthlyTotal != null);
  assert.ok(Math.abs((derived.monthlyTotal ?? 0) - ((derived.principalAndInterest ?? 0) + 120 + 80 + 39)) < 0.001);
});

test('parseAmount accepts currency text', () => {
  assert.equal(parseAmount('$1,250.50'), 1250.5);
  assert.equal(parseAmount(''), null);
});
