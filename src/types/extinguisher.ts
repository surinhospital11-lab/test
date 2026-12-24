export type ExtinguisherType =
  | 'dry_chemical'
  | 'co2'
  | 'foam'
  | 'clean_agent'
  | 'water';

export type ExtinguisherStatus =
  | 'ready'
  | 'needs_attention'
  | 'expired'
  | 'maintenance';

export type ExtinguisherCheckResult = 'normal' | 'abnormal';

export type ExtinguisherLastResult = 'normal' | 'abnormal' | 'pending';

export type ExtinguisherAcknowledgedStatus = 'pending' | 'acknowledged';

export interface Extinguisher {
  id: string;
  hospitalId: string;
  unitNumber: number;
  code: string;
  building: string;
  floor?: string;
  department?: string;
  floorZone: string;
  extinguisherType: ExtinguisherType;
  capacityLabel: string;
  brand: string;
  serialNumber: string;
  expiryDate: string;
  status: ExtinguisherStatus;
  lastCheckedAt: string;
  lastInspectorName: string;
  lastResult: ExtinguisherLastResult;
  notes: string;
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExtinguisherInspectionRecord {
  id: string;
  hospitalId: string;
  extinguisherId: string;
  extinguisherCode: string;
  building: string;
  floor?: string;
  department?: string;
  floorZone: string;
  extinguisherType: ExtinguisherType;
  capacityLabel: string;
  inspectorName: string;
  inspectorUid: string;
  inspectionDate: string;
  inspectionTime: string;
  pressureGaugeCheck: ExtinguisherCheckResult;
  safetyPinSealCheck: ExtinguisherCheckResult;
  hoseNozzleCheck: ExtinguisherCheckResult;
  cylinderBodyCheck: ExtinguisherCheckResult;
  mountAndSignCheck: ExtinguisherCheckResult;
  accessibilityCheck: ExtinguisherCheckResult;
  extinguisherStatus: ExtinguisherStatus;
  overallResult: ExtinguisherCheckResult;
  issueDetails: string;
  correctiveAction: string;
  acknowledgedBy: string;
  acknowledgedStatus: ExtinguisherAcknowledgedStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const FIELD_LIMITS_EXTINGUISHER = {
  id: 64,
  recordId: 128,
  code: 40,
  building: 160,
  floor: 40,
  department: 120,
  floorZone: 120,
  capacityLabel: 40,
  brand: 80,
  serialNumber: 80,
  expiryDate: 20,
  lastCheckedAt: 64,
  inspectorName: 120,
  notes: 500,
  issueDetails: 1000,
  correctiveAction: 1000,
  acknowledgedBy: 120,
} as const;
