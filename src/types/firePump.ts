export type FirePumpType = 'electric' | 'diesel' | 'jockey';

export type FirePumpStatus = 'ready' | 'needs_attention' | 'maintenance' | 'offline';

export type FirePumpCheckResult = 'normal' | 'abnormal';

export type FirePumpLastResult = 'normal' | 'abnormal' | 'pending';

export type FirePumpInspectionFrequency = 'daily' | 'weekly' | 'monthly';

export type FirePumpTestRunType = 'visual_only' | 'no_flow_test' | 'flow_test';

export type FirePumpAcknowledgedStatus = 'pending' | 'acknowledged';

export interface FirePump {
  id: string;
  hospitalId: string;
  unitNumber: number;
  code: string;
  name: string;
  pumpType: FirePumpType;
  building: string;
  flowCapacity: string;
  brand: string;
  serialNumber: string;
  status: FirePumpStatus;
  lastCheckedAt: string;
  lastInspectorName: string;
  lastResult: FirePumpLastResult;
  notes: string;
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FirePumpInspectionRecord {
  id: string;
  hospitalId: string;
  pumpId: string;
  pumpCode: string;
  pumpName: string;
  pumpType: FirePumpType;
  building: string;
  inspectorName: string;
  inspectorUid: string;
  inspectionDate: string; // YYYY-MM-DD
  inspectionTime: string; // HH:mm
  inspectionFrequency: FirePumpInspectionFrequency;
  testRunType: FirePumpTestRunType;
  systemPressurePsi: number | null;
  dieselFuelPercent: number | null;
  batteryVoltageV: number | null;
  runningHours: number | null;
  controllerAutoCheck: FirePumpCheckResult;
  suctionDischargeValvesCheck: FirePumpCheckResult;
  pressureGaugeReliefCheck: FirePumpCheckResult;
  packingLeakSealCheck: FirePumpCheckResult;
  dieselFuelBatteryCheck: FirePumpCheckResult;
  pumpHouseVentilationCheck: FirePumpCheckResult;
  testRunResultCheck: FirePumpCheckResult;
  pumpStatus: FirePumpStatus;
  overallResult: FirePumpCheckResult;
  issueDetails: string;
  correctiveAction: string;
  acknowledgedBy: string;
  acknowledgedStatus: FirePumpAcknowledgedStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const FIELD_LIMITS_FIRE_PUMP = {
  id: 64,
  recordId: 128,
  code: 40,
  name: 120,
  building: 160,
  flowCapacity: 60,
  brand: 80,
  serialNumber: 80,
  lastCheckedAt: 64,
  inspectorName: 120,
  notes: 500,
  issueDetails: 1000,
  correctiveAction: 1000,
  acknowledgedBy: 120,
} as const;
