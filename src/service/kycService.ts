// src/service/kycService.ts
// Identity verification (KYC) endpoints. Contract verified against the backend:
//   POST /kyc/submit   — multipart/form-data:
//       text fields: level (BASIC|STANDARD|ENHANCED|PREMIUM), documentType
//         (passport|national_id|drivers_license|residence_permit|voter_id)
//       files: idFront (required), selfie (required), idBack, addressProof, video
//       BASIC needs only idFront + selfie.
//   GET  /kyc/status   — KycStatusDto | null (never submitted yet)
//   GET  /kyc/trust/:userId — KycTrustSummaryDto (shown during booking)
// Statuses are UPPERCASE on the backend (APPROVED, PENDING_REVIEW, …) —
// normalized to lowercase here for UI consistency with everything else.

import { apiClient } from './api';
import type { PickedImage } from '../utils/imagePicker';

export type KycDocumentType = 'passport' | 'national_id' | 'drivers_license';
export type KycStatus =
  | 'not_started'
  | 'in_progress'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'expired';

export interface KycVerification {
  id: string;
  userId: string;
  verificationLevel: string;
  status: KycStatus;
  identityDocumentType?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  approvedAt?: string | null;
  rejectionReason?: string | null;
}

export interface KycTrustSummary {
  userId: string;
  kycStatus: KycStatus;
  kycLevel: string | null;
  isVerified: boolean;
  trustLabel: string;
  riskWarning: string | null;
}

function normalizeStatus(raw: unknown): KycStatus {
  return (String(raw ?? 'not_started').toLowerCase() as KycStatus);
}

function transformStatus(raw: any): KycVerification {
  return {
    id: raw?.id ?? '',
    userId: raw?.userId ?? '',
    verificationLevel: raw?.verificationLevel ?? 'BASIC',
    status: normalizeStatus(raw?.status),
    identityDocumentType: raw?.identityDocumentType ?? null,
    submittedAt: raw?.submittedAt ?? null,
    reviewedAt: raw?.reviewedAt ?? null,
    approvedAt: raw?.approvedAt ?? null,
    rejectionReason: raw?.rejectionReason ?? null,
  };
}

// Documents marked REQUIRED on the API schema for our chosen level (BASIC):
// idFront + selfie always. The backend's document validator additionally
// expects the back of two-sided documents — passport is single-sided.
export function isIdBackRequired(documentType: KycDocumentType): boolean {
  return documentType !== 'passport';
}

export const kycService = {
  getMyStatus: async (): Promise<KycVerification | null> => {
    const response = await apiClient.get('/kyc/status');
    const data = response.data as any;
    return data ? transformStatus(data) : null;
  },

  // multipart/form-data upload. apiClient's global JSON Content-Type is
  // overridden per request; RN axios fills in the boundary for FormData.
  submitKyc: async (data: {
    documentType: KycDocumentType;
    idFront: PickedImage;
    selfie: PickedImage;
    idBack?: PickedImage | null;
  }): Promise<KycVerification> => {
    const form = new FormData();
    form.append('level', 'BASIC');
    form.append('documentType', data.documentType);
    const appendFile = (name: string, img: PickedImage) =>
      form.append(name, {
        uri: img.uri,
        name: img.fileName ?? `${name}.jpg`,
        type: img.type ?? 'image/jpeg',
      } as any);
    appendFile('idFront', data.idFront);
    appendFile('selfie', data.selfie);
    if (data.idBack && isIdBackRequired(data.documentType)) {
      appendFile('idBack', data.idBack);
    }
    const response = await apiClient.post('/kyc/submit', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000, // image upload on mobile data — give it room
    });
    return transformStatus(response.data);
  },

  getTrustSummary: async (userId: string): Promise<KycTrustSummary> => {
    const response = await apiClient.get(`/kyc/trust/${userId}`);
    const data = response.data as any;
    return {
      userId: data.userId,
      kycStatus: normalizeStatus(data.kycStatus),
      kycLevel: data.kycLevel ?? null,
      isVerified: Boolean(data.isVerified),
      trustLabel: data.trustLabel ?? '',
      riskWarning: data.riskWarning ?? null,
    };
  },
};
