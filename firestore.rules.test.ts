/**
 * Red Huehuetl — Dirty Dozen Security Rules Verification Spec
 * Run against Firebase Rules Unit Testing Emulator when evaluating locally.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update';
  expected: 'PERMISSION_DENIED';
  description: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Alert Write',
    collectionPath: '/circles/c1/alerts/a1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects alert creation when request.auth is null.'
  },
  {
    id: 2,
    name: 'Unverified Email Spoof',
    collectionPath: '/circles/c1/alerts/a2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects writes when email_verified is false.'
  },
  {
    id: 3,
    name: 'Cross-User PII Snooping',
    collectionPath: '/users/userA/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks userB from reading userA private PII document.'
  },
  {
    id: 4,
    name: 'Shadow Field Injection',
    collectionPath: '/circles/c1/alerts/a3',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects payload containing unapproved key isAdminOverride.'
  },
  {
    id: 5,
    name: 'Identity Spoofing on Message',
    collectionPath: '/circles/c1/messages/m1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects message where authorUid !== request.auth.uid.'
  },
  {
    id: 6,
    name: 'ID Poisoning',
    collectionPath: '/circles/c1/alerts/invalid..id',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects path IDs failing ^[a-zA-Z0-9_\\-]+$ regex.'
  },
  {
    id: 7,
    name: 'Timestamp Forgery',
    collectionPath: '/circles/c1/visits/v1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects client-forged createdAt not matching request.time.'
  },
  {
    id: 8,
    name: 'Immortal Field Mutation',
    collectionPath: '/circles/c1/alerts/a1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects updates attempting to modify ownerUid or createdAt.'
  },
  {
    id: 9,
    name: 'Terminal State Bypass',
    collectionPath: '/circles/c1/alerts/resolvedAlert',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects non-admin updates on already resolved alerts.'
  },
  {
    id: 10,
    name: 'Array Overflow DoS',
    collectionPath: '/circles/c_overflow',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects memberUids arrays exceeding max length of 10.'
  },
  {
    id: 11,
    name: 'Unscoped List Scraping',
    collectionPath: '/circles/c1/messages',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects list queries when caller is not in memberUids or ownerUid.'
  },
  {
    id: 12,
    name: 'Value Type Poisoning',
    collectionPath: '/circles/c1/visits/v1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects visit status updates with invalid non-enum values.'
  }
];
