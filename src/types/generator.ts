export type FuelStatus =
  | 'sufficient'
  | 'watch'
  | 'refill'
  | 'urgent'
  | 'invalid_data'
  | 'pending';

export type MachineStatus = 'ready' | 'not_ready' | 'maintenance';

export type InspectionFrequency = 'daily' | 'weekly' | 'refill_check';

export type BinaryCondition = 'normal' | 'abnormal';

export type LeakStatus = 'none' | 'found';

export type WaterContaminationStatus = 'none' | 'found' | 'not_checked';

export type CleanlinessStatus = 'normal' | 'needs_improvement';

export type TestRunStatus = 'not_tested' | 'no_load' | 'with_load';

export type AcknowledgedStatus = 'pending' | 'acknowledged';

export type StaffRole = 'viewer' | 'inspector' | 'supervisor' | 'admin';

export type AccountStatus = 'active' | 'suspended';

export type HospitalSchedule = 'daily' | 'weekly' | 'daily_with_weekly_summary';

export type ThemeMode = 'light' | 'dark' | 'emerald';

export type AppModuleId =
  | 'generators'
  | 'extinguishers'
  | 'electrical'
  | 'firepumps';

export interface StaffProfile {
  uid: string;
  displayName: string;
  email: string;
  role: StaffRole;
  status?: AccountStatus;
  department: string;
  hospitalId: string;
  allowedModules?: AppModuleId[];
  assignedExtinguisherZones?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoleInvite {
  id: string;
  hospitalId: string;
  email: string;
  displayName: string;
  role: StaffRole;
  department: string;
  allowedModules?: AppModuleId[];
  assignedExtinguisherZones?: string[];
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Generator {
  id: string;
  hospitalId: string;
  unitNumber: number;
  name: string;
  building: string;
  powerRating: string;
  brand: string;
  tankCapacityLiters: number;
  currentFuelLiters: number;
  fuelPercent: number;
  fuelStatus: FuelStatus;
  machineStatus: MachineStatus;
  lastCheckedAt: string;
  lastInspectorName: string;
  sufficientThreshold: number;
  watchThreshold: number;
  refillThreshold: number;
  notes: string;
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InspectionRecord {
  id: string;
  hospitalId: string;
  generatorId: string;
  generatorName: string;
  building: string;
  powerRating: string;
  brand?: string;
  inspectorName: string;
  inspectorUid: string;
  inspectionDate: string;
  inspectionTime: string;
  inspectionFrequency: InspectionFrequency;
  machineStatus: MachineStatus;
  tankCapacityLiters: number;
  remainingFuelLiters: number;
  fuelPercent: number;
  tankCondition: BinaryCondition;
  leakCheck: LeakStatus;
  gaugeCheck: BinaryCondition;
  pipeJointCheck: BinaryCondition;
  waterContamination: WaterContaminationStatus;
  areaCleanliness: CleanlinessStatus;
  // Part 3: Generator Electrical, Battery & Mechanical Checks
  voltageOutputV?: number | null;
  frequencyHz?: number | null;
  batteryVoltageV?: number | null;
  runningHours?: number | null;
  coolantTempC?: number | null;
  oilPressureBar?: number | null;
  voltageCheck?: BinaryCondition;
  batteryCondition?: BinaryCondition;
  batteryChargerCheck?: BinaryCondition;
  engineOilLevel?: BinaryCondition;
  coolantLevel?: BinaryCondition;
  beltHoseCheck?: BinaryCondition;
  atsModeCheck?: BinaryCondition;
  airExhaustCheck?: BinaryCondition;
  testRunStatus?: TestRunStatus;
  fuelStatus: FuelStatus;
  overallResult: BinaryCondition;
  issueDetails: string;
  correctiveAction: string;
  photoEvidenceNote: string;
  photoUrl: string;
  photoIds?: string[];
  acknowledgedBy: string;
  acknowledgedStatus: AcknowledgedStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InspectionPhoto {
  id: string;
  hospitalId: string;
  inspectionId: string;
  generatorId: string;
  fileName: string;
  caption: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  dataUrl: string;
  uploadedByUid: string;
  createdAt?: unknown;
}

export interface PendingInspectionPhoto {
  tempId: string;
  fileName: string;
  caption: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  dataUrl: string;
  sizeKb: number;
}

export interface RefillLog {
  id: string;
  hospitalId: string;
  generatorId: string;
  generatorName: string;
  building: string;
  refillDate: string;
  litersAdded: number;
  beforeLiters: number;
  afterLiters: number;
  recordedByName: string;
  recordedByUid: string;
  notes: string;
  createdAt?: unknown;
}

export interface HospitalSettings {
  hospitalId: string;
  hospitalName: string;
  departmentName: string;
  inspectionSchedule: HospitalSchedule;
  sufficientThreshold: number;
  watchThreshold: number;
  refillThreshold: number;
  alertLineEnabled: boolean;
  alertEmailEnabled: boolean;
  alertRecipientNote: string;
  updatedByUid: string;
  updatedAt?: unknown;
}

// Validation constants synchronized verbatim with firebase-blueprint.json
export const FIELD_LIMITS = {
  id: 64,
  recordId: 128,
  name: 80,
  brand: 80,
  building: 160,
  powerRating: 40,
  inspectorName: 120,
  lastCheckedAt: 64,
  notes: 500,
  issueDetails: 1000,
  correctiveAction: 1000,
  photoEvidenceNote: 300,
  photoUrl: 500,
  photoFileName: 160,
  photoCaption: 200,
  photoDataUrl: 300000,
  maxPhotosPerInspection: 3,
  acknowledgedBy: 120,
  department: 160,
  hospitalName: 160,
  departmentName: 200,
  alertRecipientNote: 200,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const TIME_PATTERN = /^[0-9]{2}:[0-9]{2}$/;

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Allows only explicit http:// or https:// URLs to prevent javascript:, data:, or vbscript: link execution.
 */
export function getSafeHttpUrl(rawUrl: string | undefined | null): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim().slice(0, FIELD_LIMITS.photoUrl);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * Escapes CSV cells and neutralizes spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function escapeCsvCell(val: string | number | null | undefined): string {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(val) : '';
  }
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}
