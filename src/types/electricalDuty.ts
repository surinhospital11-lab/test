export type DutyShiftType = 'morning' | 'afternoon' | 'night';

export type ElectricalCheckResult = 'normal' | 'abnormal';

export type ShiftReportStatus = 'normal' | 'handover' | 'urgent';

export type ShiftAcknowledgedStatus = 'pending' | 'acknowledged';

export interface ElectricalShiftEntry {
  id: string;
  hospitalId: string;
  shiftDate: string; // YYYY-MM-DD
  shiftType: DutyShiftType;
  technicianName: string; // ช่างเวรไฟฟ้า
  technicianPhone: string;
  utilityTechName?: string; // ช่างเวรสาธารณูปโภค
  utilityTechPhone?: string;
  zoneResponsibility: string;
  notes: string;
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ElectricalShiftReport {
  id: string;
  hospitalId: string;
  reportDate: string; // YYYY-MM-DD
  reportTime: string; // HH:mm
  shiftType: DutyShiftType;
  technicianName: string; // ช่างเวรไฟฟ้า
  technicianUid: string;
  contactInfo: string;
  utilityTechName?: string; // ช่างเวรสาธารณูปโภค
  utilityTechPhone?: string;
  mainPowerCheck: ElectricalCheckResult;
  backupPowerCheck: ElectricalCheckResult;
  lightingCheck: ElectricalCheckResult;
  utilitySystemCheck?: ElectricalCheckResult;
  voltageReading: string;
  workSummary: string;
  handoverNote: string;
  nextShiftReceiver: string;
  shiftStatus: ShiftReportStatus;
  acknowledgedBy: string;
  acknowledgedStatus: ShiftAcknowledgedStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const FIELD_LIMITS_ELECTRICAL = {
  recordId: 128,
  dateStr: 20,
  timeStr: 10,
  technicianName: 120,
  phone: 40,
  contactInfo: 60,
  zoneResponsibility: 160,
  notes: 500,
  voltageReading: 40,
  workSummary: 1000,
  handoverNote: 1000,
  acknowledgedBy: 120,
} as const;
