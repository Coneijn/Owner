import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canUpdateDraftPropertyMedia,
  isAdminRole,
  sellerRestrictedPropertyFields,
} from './security-guards';
import { issueDraftMediaToken, verifyDraftMediaToken } from './draft-media-token';

test('admin-only user actions accept only ADMIN', () => {
  assert.equal(isAdminRole('ADMIN'), true);
  assert.equal(isAdminRole('USER'), false);
  assert.equal(isAdminRole('STAFF'), false);
  assert.equal(isAdminRole(undefined), false);
  assert.equal(isAdminRole(null), false);
});

test('draft media updates require DRAFT status and a valid token', () => {
  assert.equal(canUpdateDraftPropertyMedia({ status: 'DRAFT', tokenValid: true }), true);
  assert.equal(canUpdateDraftPropertyMedia({ status: 'AVAILABLE', tokenValid: true }), false);
  assert.equal(canUpdateDraftPropertyMedia({ status: 'SOLD', tokenValid: true }), false);
  assert.equal(canUpdateDraftPropertyMedia({ status: 'DRAFT', tokenValid: false }), false);
  assert.equal(canUpdateDraftPropertyMedia({ status: undefined, tokenValid: true }), false);
});

test('draft media tokens are bound to the property id', () => {
  process.env.AUTH_SECRET = 'test-draft-media-secret';
  const token = issueDraftMediaToken('draft-1');
  assert.equal(verifyDraftMediaToken('draft-1', token), true);
  assert.equal(verifyDraftMediaToken('draft-2', token), false);
  assert.equal(verifyDraftMediaToken('draft-1', 'forged'), false);
  assert.equal(verifyDraftMediaToken('draft-1', ''), false);
});

test('sellers cannot change sellerProfileId or isFeatured', () => {
  const current = { sellerProfileId: 'seller-1', isFeatured: false };
  const incoming = { sellerProfileId: 'seller-2', isFeatured: true };

  assert.deepEqual(
    sellerRestrictedPropertyFields('USER', current, incoming),
    current,
  );
  assert.deepEqual(
    sellerRestrictedPropertyFields('ADMIN', current, incoming),
    incoming,
  );
});
