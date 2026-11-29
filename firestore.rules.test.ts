/**
 * Phase 0 Adversarial Security Test Specification for La fuentecita Firestore Rules.
 * Covers the "Dirty Dozen" payloads documented in security_spec.md.
 */
export interface AdversarialTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  description: string;
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Staff Read',
    collectionPath: 'staff_members',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Unauthenticated user cannot list staff_members.',
  },
  {
    id: 2,
    name: 'Unverified Email Spoof',
    collectionPath: 'staff_members/dxjdegford_gmail_com',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'User with email_verified=false is denied even if email matches admin.',
  },
  {
    id: 3,
    name: 'Self-Role Escalation on Create',
    collectionPath: 'staff_members/attacker_gmail_com',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Non-admin cannot create an admin staff_members document.',
  },
  {
    id: 4,
    name: 'Self-Role Escalation on Update',
    collectionPath: 'staff_members/operador_gmail_com',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Operador cannot elevate role to admin in affectedKeys.',
  },
  {
    id: 5,
    name: 'Cross-User PII Read',
    collectionPath: 'staff_members/gerente_gmail_com',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Operador cannot read another staff member profile.',
  },
  {
    id: 6,
    name: 'Ghost Field / Shadow Update',
    collectionPath: 'payment_settings/current',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Extra undeclared key isSuperUser rejected by hasOnly().',
  },
  {
    id: 7,
    name: 'Forged Timestamp',
    collectionPath: 'payment_settings/current',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Client timestamp not equal to request.time is rejected.',
  },
  {
    id: 8,
    name: 'Immutable Field Tampering',
    collectionPath: 'staff_members/gerente_gmail_com',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Changing createdAt, createdByUid, or email on update is rejected.',
  },
  {
    id: 9,
    name: 'Public Link Enumeration',
    collectionPath: 'public_payment_links',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Listing public_payment_links is unconditionally denied.',
  },
  {
    id: 10,
    name: 'Paused QR/NFC Read',
    collectionPath: 'public_payment_links/valid_token_1234567890',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Public customer get is denied when qrNfcEnabled is false.',
  },
  {
    id: 11,
    name: 'Operador Payment Write',
    collectionPath: 'payment_settings/current',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Operador cannot modify bank transfer details.',
  },
  {
    id: 12,
    name: 'Resource Poisoning / Oversized String',
    collectionPath: 'payment_settings/current',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Oversized clabe (>26 chars) or malformed accessToken is rejected.',
  },
];
