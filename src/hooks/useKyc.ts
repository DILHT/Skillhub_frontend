// src/hooks/useKyc.ts
// KYC status query. null status (backend returns null) means "never submitted".
// Any failure resolves to null-with-error so callers can gate on it safely.

import { useQuery } from '@tanstack/react-query';
import { kycService } from '../service/kycService';

export const KYC_QUERY_KEYS = {
  all: ['kyc'] as const,
  status: ['kyc', 'status'] as const,
};

export function useKycStatus() {
  return useQuery({
    queryKey: KYC_QUERY_KEYS.status,
    queryFn: () => kycService.getMyStatus(),
    staleTime: 60 * 1000,
  });
}
