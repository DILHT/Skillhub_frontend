// __tests__/hooks/useKyc.test.ts
// KYC status query — null means "never submitted"; the hook passes the
// kycService contract straight through to the screens.

import { waitFor } from '@testing-library/react-native';
import { createQueryHarness, renderHook } from '../helpers/testWrappers';

import { kycService } from '../../src/service/kycService';
import { useKycStatus } from '../../src/hooks/useKyc';

jest.mock('../../src/service/kycService', () => ({
  kycService: { getMyStatus: jest.fn(), getTrustSummary: jest.fn(), submitKyc: jest.fn() },
}));

const mocked = kycService as unknown as { getMyStatus: jest.Mock };

beforeEach(() => jest.clearAllMocks());

describe('useKycStatus', () => {
  test('a signed profile (status present) is returned as-is', async () => {
    mocked.getMyStatus.mockResolvedValue({
      id: 'kyc-1',
      userId: 'u-1',
      verificationLevel: 'BASIC',
      status: 'pending_review',
      identityDocumentType: 'passport',
    });
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useKycStatus(), { wrapper });
    await waitFor(() => expect(result.current.data).toMatchObject({ status: 'pending_review' }));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isError).toBe(false);
  });

  test('null means the member never submitted KYC yet', async () => {
    mocked.getMyStatus.mockResolvedValue(null);
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useKycStatus(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeNull());
    expect(result.current.isError).toBe(false);
    expect(result.current.isLoading).toBe(false);
  });

  test('backend failures surface as query errors (screen gates safely)', async () => {
    mocked.getMyStatus.mockRejectedValue(Object.assign(new Error('kyc down'), { status: 500 }));
    const { wrapper } = createQueryHarness();
    const { result } = renderHook(() => useKycStatus(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe('kyc down');
    expect(result.current.data).toBeUndefined();
  });
});
