import { HOSPITAL_ID } from './surinGenerators';
import {
  DutyShiftType,
  ElectricalShiftEntry,
  ElectricalShiftReport,
  ShiftReportStatus,
} from '../types/electricalDuty';

export const DUTY_SHIFT_META: Record<
  DutyShiftType,
  { label: string; shortLabel: string; timeRange: string; textColor: string }
> = {
  morning: {
    label: 'เวรเช้า (08:30 – 16:30 น.)',
    shortLabel: 'เวรเช้า',
    timeRange: '08:30–16:30',
    textColor: 'text-sky-700 dark:text-sky-400',
  },
  afternoon: {
    label: 'เวรบ่าย (16:30 – 00:30 น.)',
    shortLabel: 'เวรบ่าย',
    timeRange: '16:30–00:30',
    textColor: 'text-amber-700 dark:text-amber-400',
  },
  night: {
    label: 'เวรดึก (00:30 – 08:30 น.)',
    shortLabel: 'เวรดึก',
    timeRange: '00:30–08:30',
    textColor: 'text-indigo-700 dark:text-indigo-400',
  },
};

export const SHIFT_REPORT_STATUS_META: Record<
  ShiftReportStatus,
  { label: string; shortLabel: string; textColor: string; rowHighlight?: string }
> = {
  normal: {
    label: 'เรียบร้อยปกติ',
    shortLabel: 'ปกติ',
    textColor: 'text-emerald-700 dark:text-emerald-400',
  },
  handover: {
    label: 'มีงานส่งต่อเวรถัดไป',
    shortLabel: 'ส่งต่อเวร',
    textColor: 'text-amber-700 dark:text-amber-400',
    rowHighlight: 'bg-amber-50/40 dark:bg-amber-950/20',
  },
  urgent: {
    label: 'พบเหตุฉุกเฉิน / เร่งด่วน',
    shortLabel: 'ฉุกเฉิน',
    textColor: 'text-rose-700 dark:text-rose-400',
    rowHighlight: 'bg-rose-50/60 dark:bg-rose-950/30',
  },
};

export const ELECTRICAL_TECH_PRESETS = [
  'วิชัย ไฟฟ้า',
  'ธนากร ช่างกล',
  'นพดล รักษา',
  'สมชาย ระบบไฟ',
  'อนุชา เทคนิค',
  'สุรศักดิ์ เวรไฟฟ้า',
];

export const UTILITY_TECH_PRESETS = [
  'ประเสริฐ ประปา',
  'เกรียงไกร สาธารณูปโภค',
  'มานะ ระบบท่อ',
  'สมพงษ์ แอร์-น้ำ',
  'วีระชัย แก๊สการแพทย์',
  'ชัยวัฒน์ บำรุงรักษา',
];

function formatDateOffset(base: Date, offsetDays: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildStarterElectricalShifts(refDate = new Date()): ElectricalShiftEntry[] {
  const entries: ElectricalShiftEntry[] = [];
  const elecRotation = [
    { name: 'วิชัย ไฟฟ้า', phone: 'ว.101 / 081-xxx-1101' },
    { name: 'ธนากร ช่างกล', phone: 'ว.102 / 081-xxx-1102' },
    { name: 'นพดล รักษา', phone: 'ว.103 / 081-xxx-1103' },
    { name: 'สมชาย ระบบไฟ', phone: 'ว.104 / 081-xxx-1104' },
    { name: 'อนุชา เทคนิค', phone: 'ว.105 / 081-xxx-1105' },
  ];
  const utilityRotation = [
    { name: 'ประเสริฐ ประปา', phone: 'ว.201 / 081-xxx-2201' },
    { name: 'เกรียงไกร สาธารณูปโภค', phone: 'ว.202 / 081-xxx-2202' },
    { name: 'มานะ ระบบท่อ', phone: 'ว.203 / 081-xxx-2203' },
    { name: 'สมพงษ์ แอร์-น้ำ', phone: 'ว.204 / 081-xxx-2204' },
    { name: 'วีระชัย แก๊สการแพทย์', phone: 'ว.205 / 081-xxx-2205' },
  ];

  // Build 7 days around today (-1 to +5 days) => 21 shift entries (2 techs per shift)
  const shiftTypes: DutyShiftType[] = ['morning', 'afternoon', 'night'];
  let idx = 0;
  for (let offset = -1; offset <= 5; offset++) {
    const shiftDate = formatDateOffset(refDate, offset);
    for (const shiftType of shiftTypes) {
      const elec = elecRotation[idx % elecRotation.length];
      const util = utilityRotation[idx % utilityRotation.length];
      entries.push({
        id: `shift-${shiftDate}-${shiftType}`,
        hospitalId: HOSPITAL_ID,
        shiftDate,
        shiftType,
        technicianName: elec.name,
        technicianPhone: elec.phone,
        utilityTechName: util.name,
        utilityTechPhone: util.phone,
        zoneResponsibility:
          'ไฟฟ้าหลัก ตู้ MDB ไฟสำรอง และสาธารณูปโภค (ประปา/แอร์/ออกซิเจน)',
        notes: shiftType === 'night' ? 'สแตนด์บายรับแจ้งเหตุฉุกเฉิน 24 ชม.' : '',
        updatedByUid: 'system-seed',
      });
      idx += 1;
    }
  }
  return entries;
}

export const INITIAL_ELECTRICAL_SHIFTS: ElectricalShiftEntry[] = buildStarterElectricalShifts(
  new Date()
);

export const INITIAL_ELECTRICAL_SHIFT_REPORTS: ElectricalShiftReport[] = [
  {
    id: 'eshift-rep-01',
    hospitalId: HOSPITAL_ID,
    reportDate: formatDateOffset(new Date(), 0),
    reportTime: '08:15',
    shiftType: 'night',
    technicianName: 'วิชัย ไฟฟ้า',
    technicianUid: 'system-seed',
    contactInfo: 'ว.101',
    utilityTechName: 'ประเสริฐ ประปา',
    utilityTechPhone: 'ว.201',
    mainPowerCheck: 'normal',
    backupPowerCheck: 'normal',
    lightingCheck: 'normal',
    utilitySystemCheck: 'normal',
    voltageReading: '382 / 221 V',
    workSummary:
      'ตรวจเช็กตู้ MDB อาคาร 100 ปี สธ. ห้องฉุกเฉิน และปั๊มน้ำประปา-แรงดันท่อออกซิเจนปกติ ไม่มีเหตุขัดข้อง',
    handoverNote: 'ไม่มีงานค้าง ส่งต่อเวรเช้าเรียบร้อยทั้งไฟฟ้าและสาธารณูปโภค',
    nextShiftReceiver: 'ธนากร ช่างกล / เกรียงไกร สาธารณูปโภค',
    shiftStatus: 'normal',
    acknowledgedBy: 'หัวหน้ากลุ่มงานโครงสร้างพื้นฐานฯ',
    acknowledgedStatus: 'acknowledged',
  },
  {
    id: 'eshift-rep-02',
    hospitalId: HOSPITAL_ID,
    reportDate: formatDateOffset(new Date(), -1),
    reportTime: '16:20',
    shiftType: 'morning',
    technicianName: 'ธนากร ช่างกล',
    technicianUid: 'system-seed',
    contactInfo: 'ว.102',
    utilityTechName: 'เกรียงไกร สาธารณูปโภค',
    utilityTechPhone: 'ว.202',
    mainPowerCheck: 'normal',
    backupPowerCheck: 'normal',
    lightingCheck: 'abnormal',
    utilitySystemCheck: 'normal',
    voltageReading: '380 / 220 V',
    workSummary:
      'ตรวจสอบระบบไฟฟ้าหลักและระบบประปาปกติ เปลี่ยนเบรกเกอร์ย่อย 20A โซนห้องตรวจ OPD ชั้น 1 และไล่อากาศท่อน้ำอาคารไตเทียมแล้ว',
    handoverNote: 'รอเปลี่ยนโคมไฟฉุกเฉิน 2 จุด บริเวณทางเดินอาคาร 16 (เบิกพัสดุแล้ว)',
    nextShiftReceiver: 'นพดล รักษา / มานะ ระบบท่อ',
    shiftStatus: 'handover',
    acknowledgedBy: '',
    acknowledgedStatus: 'pending',
  },
];
