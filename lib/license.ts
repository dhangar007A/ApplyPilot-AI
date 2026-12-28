/**
 * Future-ready Pro Licensing & Feature Flag Interface.
 * MVP runs 100% free local-first BYOK with zero backend calls.
 * When launching ApplyPilot Pro (e.g., LemonSqueezy / Stripe / ExtensionPay),
 * replace getPlanStatus() with signed license verification.
 */

export type PlanTier = 'free_byok' | 'pro_cloud';

export interface PlanStatus {
  tier: PlanTier;
  label: string;
  features: {
    byokAutofill: boolean;
    qaBank: boolean;
    managedAiCredits: boolean;
    multiProfilePersonas: boolean;
    cloudSync: boolean;
    coverLetterPdf: boolean;
  };
}

export function getPlanStatus(): PlanStatus {
  return {
    tier: 'free_byok',
    label: 'Free (BYOK Local-First)',
    features: {
      byokAutofill: true,
      qaBank: true,
      managedAiCredits: false,
      multiProfilePersonas: false,
      cloudSync: false,
      coverLetterPdf: false,
    },
  };
}
