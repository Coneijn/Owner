import crypto from 'crypto';

function draftMediaSecret() {
  return process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || '';
}

export function issueDraftMediaToken(propertyId: string) {
  const secret = draftMediaSecret();
  if (!secret || !propertyId) return '';
  return crypto
    .createHmac('sha256', secret)
    .update(`draft-media:${propertyId}`)
    .digest('hex');
}

export function verifyDraftMediaToken(propertyId: string, token: string | null | undefined) {
  const expected = issueDraftMediaToken(propertyId);
  if (!expected || !token) return false;

  const expectedBuffer = Buffer.from(expected);
  const tokenBuffer = Buffer.from(token);
  if (expectedBuffer.length !== tokenBuffer.length) return false;
  return crypto.timingSafeEqual(expectedBuffer, tokenBuffer);
}
