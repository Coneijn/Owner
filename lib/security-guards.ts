export function isAdminRole(role: string | null | undefined) {
  return role === 'ADMIN';
}

export function canUpdateDraftPropertyMedia(input: {
  status: string | null | undefined;
  tokenValid: boolean;
}) {
  return input.status === 'DRAFT' && input.tokenValid;
}

export function sellerRestrictedPropertyFields(
  role: string | null | undefined,
  current: { sellerProfileId: string | null; isFeatured: boolean },
  incoming: { sellerProfileId: string | null | undefined; isFeatured: boolean },
) {
  if (isAdminRole(role)) {
    return incoming;
  }

  return {
    sellerProfileId: current.sellerProfileId,
    isFeatured: current.isFeatured,
  };
}
