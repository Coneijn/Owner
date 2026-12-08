import assert from 'node:assert/strict';
import test from 'node:test';
import {
  documentLang,
  operatorsDisplayLang,
  operatorsLinkLang,
  operatorsReturnHref,
} from './operators-lang';

test('operators defaults to English when nothing is saved', () => {
  assert.equal(operatorsDisplayLang(undefined, undefined), 'en');
  assert.equal(operatorsLinkLang('/operators', undefined, undefined), 'es');
  assert.equal(documentLang('/operators', undefined, undefined), 'en');
});

test('an explicit operators URL is the current view and travels from the landing page', () => {
  assert.equal(operatorsDisplayLang('es', undefined), 'es');
  assert.equal(operatorsLinkLang('/operators', 'es', undefined), 'es');
  assert.equal(operatorsDisplayLang('en', undefined), 'en');
  assert.equal(operatorsLinkLang('/operators', 'en', undefined), 'en');
});

test('a saved choice wins over the operators English default', () => {
  assert.equal(operatorsDisplayLang(undefined, 'es'), 'es');
  assert.equal(operatorsLinkLang('/operators', undefined, 'es'), 'es');
  assert.equal(operatorsDisplayLang(undefined, 'en'), 'en');
  assert.equal(operatorsLinkLang('/operators', undefined, 'en'), 'en');
  assert.equal(documentLang('/operators', undefined, 'es'), 'es');
});

test('the current operators URL overrides a saved choice for this visit', () => {
  assert.equal(operatorsDisplayLang('es', 'en'), 'es');
  assert.equal(operatorsLinkLang('/operators', 'es', 'en'), 'es');
  assert.equal(operatorsDisplayLang('en', 'es'), 'en');
  assert.equal(operatorsLinkLang('/operators', 'en', 'es'), 'en');
});

test('Stripe return URLs do not copy the echoed lang onto the rest of the site', () => {
  assert.equal(operatorsDisplayLang('en', undefined), 'en');
  assert.equal(operatorsLinkLang('/operators/success', 'en', undefined), 'es');
  assert.equal(operatorsLinkLang('/operators/cancel', 'en', undefined), 'es');
  assert.equal(operatorsLinkLang('/operators/success', 'es', 'en'), 'en');
  assert.equal(operatorsReturnHref('en', 'es'), '/operators');
  assert.equal(operatorsReturnHref('es', 'es'), '/operators?lang=es');
  assert.equal(operatorsReturnHref('en', 'en'), '/operators?lang=en');
});

test('other pages keep a Spanish document language', () => {
  assert.equal(documentLang('/', 'en', 'en'), 'es');
  assert.equal(documentLang('/properties', undefined, undefined), 'es');
  assert.equal(documentLang('/operators/success', undefined, undefined), 'en');
  assert.equal(documentLang('/operators/cancel', 'es', undefined), 'es');
});
