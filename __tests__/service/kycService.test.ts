// __tests__/service/kycService.test.ts
// KYC status normalization, id-back rule per document type, trust summary.

import { kycService, isIdBackRequired } from '../../src/service/kycService';
import { apiClient } from '../../src/service/api';
import { installAdapter, toRequest, MockReply } from '../helpers/axiosMock';

let adapter!: jest.Mock;
let route!: (cfg: any) => MockReply;

beforeEach(() => {
  route = () => ({ status: 200, data: { success: true, data: {} } });
  adapter = installAdapter(apiClient, (config) => route(config));
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('isIdBackRequired', () => {
  test('passport is single-sided; national IDs and licences need the back', () => {
    expect(isIdBackRequired('passport')).toBe(false);
    expect(isIdBackRequired('national_id')).toBe(true);
    expect(isIdBackRequired('drivers_license')).toBe(true);
  });
});

describe('getMyStatus', () => {
  test('GET /kyc/status; null payload means never submitted', async () => {
    route = () => ({ status: 200, data: { success: true, data: null } });
    await expect(kycService.getMyStatus()).resolves.toBeNull();
  });

  test('normalizes UPPERCASE backend status to lowercase', async () => {
    route = (config) => {
      expect(toRequest(config).fullUrl).toContain('/kyc/status');
      return {
        status: 200,
        data: {
          success: true,
          data: {
            id: 'kyc-1',
            userId: 'u-1',
            verificationLevel: 'BASIC',
            status: 'PENDING_REVIEW',
            identityDocumentType: 'passport',
            submittedAt: '2026-07-01',
            rejectionReason: null,
          },
        },
      };
    };
    const s = await kycService.getMyStatus();
    expect(s?.status).toBe('pending_review');
    expect(s?.verificationLevel).toBe('BASIC');
    expect(s?.id).toBe('kyc-1');
  });
});

describe('submitKyc', () => {
  test('posts multipart /kyc/submit with level, documentType, idFront and selfie', async () => {
    route = () => ({
      status: 200,
      data: { success: true, data: { id: 'kyc-2', status: 'UNDER_REVIEW' } },
    });
    const img = { uri: 'file://front.jpg', fileName: 'front.jpg', type: 'image/jpeg' };
    const res = await kycService.submitKyc({ documentType: 'passport', idFront: img as any, selfie: img as any });
    const config = adapter.mock.calls[0][0];
    expect(toRequest(config).fullUrl).toContain('/kyc/submit');
    expect(config.headers['Content-Type']).toBe('multipart/form-data');
    expect((res as any).status).toBe('under_review');
  });
});

describe('getTrustSummary', () => {
  test('maps the trust card shown during booking', async () => {
    route = (config) => {
      expect(toRequest(config).fullUrl).toContain('/kyc/trust/u-9');
      return {
        status: 200,
        data: {
          success: true,
          data: {
            userId: 'u-9',
            kycStatus: 'APPROVED',
            kycLevel: 'BASIC',
            isVerified: true,
            trustLabel: 'Verified',
            riskWarning: null,
          },
        },
      };
    };
    const t = await kycService.getTrustSummary('u-9');
    expect(t.kycStatus).toBe('approved');
    expect(t.isVerified).toBe(true);
    expect(t.trustLabel).toBe('Verified');
  });
});
