import {
  FuelStatus,
  Generator,
  HospitalSettings,
  InspectionRecord,
  MachineStatus,
} from '../types/generator';

export const HOSPITAL_ID = 'surin-hospital';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'surin.hospital11@gmail.com';

export const DEFAULT_THRESHOLDS = {
  sufficient: 75,
  watch: 50,
  refill: 25,
} as const;

export const GENERATOR_BRAND_PRESETS: string[] = [
  'Cummins',
  'Caterpillar (CAT)',
  'Perkins',
  'FG Wilson',
  'MTU',
  'Volvo Penta',
  'Mitsubishi',
  'Denyo',
  'Kohler',
  'Yanmar',
  'Honda',
  'ยังไม่ระบุยี่ห้อ',
];

export const DEFAULT_HOSPITAL_SETTINGS: HospitalSettings = {
  hospitalId: HOSPITAL_ID,
  hospitalName: 'โรงพยาบาลสุรินทร์',
  departmentName: 'กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์',
  inspectionSchedule: 'daily_with_weekly_summary',
  sufficientThreshold: 75,
  watchThreshold: 50,
  refillThreshold: 25,
  alertLineEnabled: true,
  alertEmailEnabled: true,
  alertRecipientNote: 'หัวหน้ากลุ่มงานโครงสร้างพื้นฐานฯ และทีมช่างไฟฟ้าเวรประจำวัน',
  updatedByUid: 'system',
};

export const INSPECTOR_PRESETS: string[] = [
  'นายสมชาย วิศวกรรม (ช่างไฟฟ้าชำนาญงาน)',
  'นายกิตติพงษ์ สุขเจริญ (นายช่างเทคนิค)',
  'นายประเสริฐ มั่นคง (เจ้าหน้าที่วิศวกรรม)',
  'นายธนวัฒน์ ช่างชำนาญ (เวรตรวจเช็กประจำวัน)',
  'หัวหน้ากลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์',
];

export interface FuelCalculation {
  percent: number;
  rawPercent: number;
  status: FuelStatus;
  isInvalid: boolean;
  reason?: string;
}

export function calculateFuelMetrics(
  tankCapacityLiters: number | null | undefined,
  remainingFuelLiters: number | null | undefined,
  thresholds: { sufficient: number; watch: number; refill: number } = DEFAULT_THRESHOLDS
): FuelCalculation {
  if (
    tankCapacityLiters === null ||
    tankCapacityLiters === undefined ||
    remainingFuelLiters === null ||
    remainingFuelLiters === undefined ||
    Number.isNaN(tankCapacityLiters) ||
    Number.isNaN(remainingFuelLiters)
  ) {
    return {
      percent: 0,
      rawPercent: 0,
      status: 'pending',
      isInvalid: false,
      reason: 'ยังไม่มีข้อมูลปริมาณน้ำมัน',
    };
  }

  if (tankCapacityLiters <= 0 || remainingFuelLiters < 0 || remainingFuelLiters > tankCapacityLiters) {
    const rawPercent =
      tankCapacityLiters > 0
        ? Number(((remainingFuelLiters / tankCapacityLiters) * 100).toFixed(2))
        : 0;
    return {
      percent: Math.min(rawPercent, 1000),
      rawPercent,
      status: 'invalid_data',
      isInvalid: true,
      reason:
        remainingFuelLiters > tankCapacityLiters
          ? `ปริมาณน้ำมันคงเหลือ (${remainingFuelLiters.toLocaleString()} ลิตร) เกินความจุถัง (${tankCapacityLiters.toLocaleString()} ลิตร)`
          : 'ค่าความจุถังหรือปริมาณน้ำมันไม่ถูกต้อง',
    };
  }

  const percent = Number(((remainingFuelLiters / tankCapacityLiters) * 100).toFixed(2));
  let status: FuelStatus = 'sufficient';
  if (percent < thresholds.refill) {
    status = 'urgent';
  } else if (percent < thresholds.watch) {
    status = 'refill';
  } else if (percent < thresholds.sufficient) {
    status = 'watch';
  }

  return {
    percent,
    rawPercent: percent,
    status,
    isInvalid: false,
  };
}

export const FUEL_STATUS_META: Record<
  FuelStatus,
  {
    label: string;
    shortLabel: string;
    rangeText: string;
    textColor: string;
    barColor: string;
    surfaceBg: string;
    borderColor: string;
  }
> = {
  sufficient: {
    label: 'ปริมาณเพียงพอ',
    shortLabel: 'เพียงพอ',
    rangeText: '≥ 75%',
    textColor: 'text-emerald-700 dark:text-emerald-400',
    barColor: 'bg-emerald-600 dark:bg-emerald-500',
    surfaceBg: 'bg-emerald-50/70 dark:bg-emerald-950/35',
    borderColor: 'border-emerald-200 dark:border-emerald-900',
  },
  watch: {
    label: 'เฝ้าระวัง',
    shortLabel: 'เฝ้าระวัง',
    rangeText: '50–74%',
    textColor: 'text-amber-700 dark:text-amber-400',
    barColor: 'bg-amber-500',
    surfaceBg: 'bg-amber-50/70 dark:bg-amber-950/35',
    borderColor: 'border-amber-200 dark:border-amber-900',
  },
  refill: {
    label: 'ควรเติมน้ำมัน',
    shortLabel: 'ควรเติม',
    rangeText: '25–49%',
    textColor: 'text-orange-700 dark:text-orange-400',
    barColor: 'bg-orange-500',
    surfaceBg: 'bg-orange-50/70 dark:bg-orange-950/35',
    borderColor: 'border-orange-200 dark:border-orange-900',
  },
  urgent: {
    label: 'เร่งด่วน',
    shortLabel: 'เร่งด่วน',
    rangeText: 'ต่ำกว่า 25%',
    textColor: 'text-red-700 dark:text-red-400',
    barColor: 'bg-red-600 dark:bg-red-500',
    surfaceBg: 'bg-red-50/70 dark:bg-red-950/35',
    borderColor: 'border-red-200 dark:border-red-900',
  },
  invalid_data: {
    label: 'ตรวจสอบข้อมูล',
    shortLabel: 'ข้อมูลผิดปกติ',
    rangeText: 'เกินความจุถัง',
    textColor: 'text-rose-800 dark:text-rose-400',
    barColor: 'bg-rose-600 dark:bg-rose-500',
    surfaceBg: 'bg-rose-50 dark:bg-rose-950/40',
    borderColor: 'border-rose-300 dark:border-rose-900',
  },
  pending: {
    label: 'รอตรวจสอบ',
    shortLabel: 'รอตรวจ',
    rangeText: 'ยังไม่บันทึก',
    textColor: 'text-slate-600 dark:text-slate-400',
    barColor: 'bg-slate-400 dark:bg-slate-500',
    surfaceBg: 'bg-slate-50 dark:bg-slate-800/50',
    borderColor: 'border-slate-200 dark:border-slate-700',
  },
};

export const MACHINE_STATUS_LABELS: Record<MachineStatus, string> = {
  ready: 'พร้อมใช้งาน',
  not_ready: 'ไม่พร้อมใช้งาน',
  maintenance: 'อยู่ระหว่างซ่อม',
};

export const INITIAL_SURIN_GENERATORS: Generator[] = [
  {
    id: 'gen-01',
    hospitalId: HOSPITAL_ID,
    unitNumber: 1,
    name: 'เครื่องที่ 1',
    building: 'อาคารพยาธิ, อาคารไตเทียม',
    powerRating: '625 kVA',
    brand: 'Cummins',
    tankCapacityLiters: 1500,
    currentFuelLiters: 1170,
    fuelPercent: 78,
    fuelStatus: 'sufficient',
    machineStatus: 'ready',
    lastCheckedAt: '10/12/2026, 16:40:00',
    lastInspectorName: 'ข้อมูลฐานตารางตรวจเช็กล่าสุด',
    sufficientThreshold: 75,
    watchThreshold: 50,
    refillThreshold: 25,
    notes: 'จ่ายไฟสำรองหลักให้แผนกพยาธิวิทยาและหน่วยไตเทียม (สามารถแก้ไขยี่ห้อจริงได้ในหน้าทะเบียนเครื่อง)',
    updatedByUid: 'initial',
  },
  {
    id: 'gen-02',
    hospitalId: HOSPITAL_ID,
    unitNumber: 2,
    name: 'เครื่องที่ 2',
    building: 'อ.4, อ.6, อ.12, อ.14',
    powerRating: '1,000 kVA',
    brand: 'Caterpillar (CAT)',
    tankCapacityLiters: 2000,
    currentFuelLiters: 1560,
    fuelPercent: 78,
    fuelStatus: 'sufficient',
    machineStatus: 'ready',
    lastCheckedAt: '10/12/2026, 16:40:00',
    lastInspectorName: 'ข้อมูลฐานตารางตรวจเช็กล่าสุด',
    sufficientThreshold: 75,
    watchThreshold: 50,
    refillThreshold: 25,
    notes: 'รองรับกลุ่มอาคาร 4, 6, 12 และ 14',
    updatedByUid: 'initial',
  },
  {
    id: 'gen-03',
    hospitalId: HOSPITAL_ID,
    unitNumber: 3,
    name: 'เครื่องที่ 3',
    building: 'อาคาร 2',
    powerRating: '1,000 kVA',
    brand: 'Perkins',
    tankCapacityLiters: 1400,
    currentFuelLiters: 940,
    fuelPercent: 67.14,
    fuelStatus: 'watch',
    machineStatus: 'ready',
    lastCheckedAt: '10/12/2026, 16:30:00',
    lastInspectorName: 'ข้อมูลฐานตารางตรวจเช็กล่าสุด',
    sufficientThreshold: 75,
    watchThreshold: 50,
    refillThreshold: 25,
    notes: 'ระดับน้ำมันอยู่ในเกณฑ์เฝ้าระวัง (50–74%) ตามเกณฑ์มาตรฐานข้อ 1',
    updatedByUid: 'initial',
  },
  {
    id: 'gen-04',
    hospitalId: HOSPITAL_ID,
    unitNumber: 4,
    name: 'เครื่องที่ 4',
    building: 'อาคาร 16',
    powerRating: '500 kVA',
    brand: 'FG Wilson',
    tankCapacityLiters: 1000,
    currentFuelLiters: 910,
    fuelPercent: 91,
    fuelStatus: 'sufficient',
    machineStatus: 'ready',
    lastCheckedAt: '10/12/2026, 16:20:00',
    lastInspectorName: 'ข้อมูลฐานตารางตรวจเช็กล่าสุด',
    sufficientThreshold: 75,
    watchThreshold: 50,
    refillThreshold: 25,
    notes: 'ระดับน้ำมันอยู่ในเกณฑ์เพียงพอ',
    updatedByUid: 'initial',
  },
  {
    id: 'gen-05',
    hospitalId: HOSPITAL_ID,
    unitNumber: 5,
    name: 'เครื่องที่ 5',
    building: 'อาคาร 100 ปี สธ.',
    powerRating: '1,250 kVA',
    brand: 'MTU',
    tankCapacityLiters: 2200,
    currentFuelLiters: 2050,
    fuelPercent: 93.18,
    fuelStatus: 'sufficient',
    machineStatus: 'ready',
    lastCheckedAt: '10/12/2026, 16:00:00',
    lastInspectorName: 'ข้อมูลฐานตารางตรวจเช็กล่าสุด',
    sufficientThreshold: 75,
    watchThreshold: 50,
    refillThreshold: 25,
    notes: 'เครื่องกำเนิดไฟฟ้าขนาดใหญ่สุดของโรงพยาบาล ระดับน้ำมันพร้อมใช้งาน',
    updatedByUid: 'initial',
  },
  {
    id: 'gen-06',
    hospitalId: HOSPITAL_ID,
    unitNumber: 6,
    name: 'เครื่องที่ 6',
    building: 'อาคาร 9',
    powerRating: '625 kVA',
    brand: 'Cummins',
    tankCapacityLiters: 1000,
    currentFuelLiters: 500,
    fuelPercent: 50,
    fuelStatus: 'watch',
    machineStatus: 'ready',
    lastCheckedAt: '10/12/2026, 17:00:00',
    lastInspectorName: 'ข้อมูลฐานตารางตรวจเช็กล่าสุด',
    sufficientThreshold: 75,
    watchThreshold: 50,
    refillThreshold: 25,
    notes: 'ปริมาณน้ำมันแตะขอบล่างเกณฑ์เฝ้าระวัง (50%) ควรติดตามและวางแผนเติมน้ำมัน',
    updatedByUid: 'initial',
  },
  {
    id: 'gen-07',
    hospitalId: HOSPITAL_ID,
    unitNumber: 7,
    name: 'เครื่องที่ 7',
    building: 'อาคารศูนย์แพทย์',
    powerRating: '625 kVA',
    brand: 'Volvo Penta',
    tankCapacityLiters: 800,
    currentFuelLiters: 700,
    fuelPercent: 87.5,
    fuelStatus: 'sufficient',
    machineStatus: 'ready',
    lastCheckedAt: '10/12/2026, 16:10:00',
    lastInspectorName: 'ข้อมูลฐานตารางตรวจเช็กล่าสุด',
    sufficientThreshold: 75,
    watchThreshold: 50,
    refillThreshold: 25,
    notes: 'ประจำอาคารศูนย์แพทย์ พร้อมใช้งานปกติ',
    updatedByUid: 'initial',
  },
  {
    id: 'gen-08',
    hospitalId: HOSPITAL_ID,
    unitNumber: 8,
    name: 'เครื่องที่ 8',
    building: 'โมบายแบกแบกเกอร์ - ฉุกเฉิน',
    powerRating: '13.5 kW',
    brand: 'Denyo',
    tankCapacityLiters: 30,
    currentFuelLiters: 80,
    fuelPercent: 266.67,
    fuelStatus: 'invalid_data',
    machineStatus: 'ready',
    lastCheckedAt: '20/8/2026, 14:35:00',
    lastInspectorName: 'ข้อมูลฐานตารางตรวจเช็กล่าสุด',
    sufficientThreshold: 75,
    watchThreshold: 50,
    refillThreshold: 25,
    notes: 'พบข้อมูลผิดปกติ: ความจุถังระบุ 30 ลิตร แต่ปริมาณน้ำมันระบุ 80 ลิตร (266.67%) และตรวจเช็กล่าสุดตั้งแต่ 20/8/2026 ควรตรวจสอบหน้างานเพื่อแก้ไข',
    updatedByUid: 'initial',
  },
  {
    id: 'gen-09',
    hospitalId: HOSPITAL_ID,
    unitNumber: 9,
    name: 'เครื่องที่ 9',
    building: 'อาคารสนับสนุนบริการ',
    powerRating: '500 kVA',
    brand: 'Mitsubishi',
    tankCapacityLiters: 1000,
    currentFuelLiters: 980,
    fuelPercent: 98,
    fuelStatus: 'sufficient',
    machineStatus: 'ready',
    lastCheckedAt: '10/12/2026, 17:10:00',
    lastInspectorName: 'ข้อมูลฐานตารางตรวจเช็กล่าสุด',
    sufficientThreshold: 75,
    watchThreshold: 50,
    refillThreshold: 25,
    notes: 'ปริมาณน้ำมันเกือบเต็มถัง พร้อมใช้งาน',
    updatedByUid: 'initial',
  },
  {
    id: 'gen-10',
    hospitalId: HOSPITAL_ID,
    unitNumber: 10,
    name: 'เครื่องที่ 10',
    building: 'อาคาร 75 ปี',
    powerRating: '1,100 kVA',
    brand: 'Caterpillar (CAT)',
    tankCapacityLiters: 2000,
    currentFuelLiters: 1770,
    fuelPercent: 88.5,
    fuelStatus: 'sufficient',
    machineStatus: 'ready',
    lastCheckedAt: '10/12/2026, 16:50:00',
    lastInspectorName: 'ข้อมูลฐานตารางตรวจเช็กล่าสุด',
    sufficientThreshold: 75,
    watchThreshold: 50,
    refillThreshold: 25,
    notes: 'ประจำอาคาร 75 ปี ปริมาณน้ำมันเพียงพอ',
    updatedByUid: 'initial',
  },
];

export const INITIAL_SAMPLE_INSPECTIONS: InspectionRecord[] = [
  {
    id: 'sample-insp-06',
    hospitalId: HOSPITAL_ID,
    generatorId: 'gen-06',
    generatorName: 'เครื่องที่ 6',
    building: 'อาคาร 9',
    powerRating: '625 kVA',
    brand: 'Cummins',
    inspectorName: 'นายสมชาย วิศวกรรม (ช่างไฟฟ้าชำนาญงาน)',
    inspectorUid: 'initial',
    inspectionDate: '2026-12-10',
    inspectionTime: '17:00',
    inspectionFrequency: 'daily',
    machineStatus: 'ready',
    tankCapacityLiters: 1000,
    remainingFuelLiters: 500,
    fuelPercent: 50,
    tankCondition: 'normal',
    leakCheck: 'none',
    gaugeCheck: 'normal',
    pipeJointCheck: 'normal',
    waterContamination: 'none',
    areaCleanliness: 'normal',
    fuelStatus: 'watch',
    overallResult: 'normal',
    issueDetails: 'ระดับน้ำมันอยู่ที่ 50% (500/1,000 ลิตร) เข้าเกณฑ์เฝ้าระวัง',
    correctiveAction: 'แจ้งแผนจัดซื้อน้ำมันสำรองรอบสัปดาห์ถัดไป',
    photoEvidenceNote: 'บันทึกจากข้อมูลตั้งต้นตารางโรงพยาบาลสุรินทร์',
    photoUrl: '',
    acknowledgedBy: 'หัวหน้ากลุ่มงานโครงสร้างพื้นฐานฯ',
    acknowledgedStatus: 'acknowledged',
  },
  {
    id: 'sample-insp-03',
    hospitalId: HOSPITAL_ID,
    generatorId: 'gen-03',
    generatorName: 'เครื่องที่ 3',
    building: 'อาคาร 2',
    powerRating: '1,000 kVA',
    brand: 'Perkins',
    inspectorName: 'นายกิตติพงษ์ สุขเจริญ (นายช่างเทคนิค)',
    inspectorUid: 'initial',
    inspectionDate: '2026-12-10',
    inspectionTime: '16:30',
    inspectionFrequency: 'daily',
    machineStatus: 'ready',
    tankCapacityLiters: 1400,
    remainingFuelLiters: 940,
    fuelPercent: 67.14,
    tankCondition: 'normal',
    leakCheck: 'none',
    gaugeCheck: 'normal',
    pipeJointCheck: 'normal',
    waterContamination: 'none',
    areaCleanliness: 'normal',
    fuelStatus: 'watch',
    overallResult: 'normal',
    issueDetails: 'ระดับน้ำมัน 67.14% อยู่ในช่วงเฝ้าระวัง (50–74%)',
    correctiveAction: 'ติดตามผลการตรวจเช็กประจำวันต่อเนื่อง',
    photoEvidenceNote: 'บันทึกจากข้อมูลตั้งต้นตารางโรงพยาบาลสุรินทร์',
    photoUrl: '',
    acknowledgedBy: '',
    acknowledgedStatus: 'pending',
  },
  {
    id: 'sample-insp-08',
    hospitalId: HOSPITAL_ID,
    generatorId: 'gen-08',
    generatorName: 'เครื่องที่ 8',
    building: 'โมบายแบกแบกเกอร์ - ฉุกเฉิน',
    powerRating: '13.5 kW',
    brand: 'Denyo',
    inspectorName: 'นายประเสริฐ มั่นคง (เจ้าหน้าที่วิศวกรรม)',
    inspectorUid: 'initial',
    inspectionDate: '2026-08-20',
    inspectionTime: '14:35',
    inspectionFrequency: 'weekly',
    machineStatus: 'ready',
    tankCapacityLiters: 30,
    remainingFuelLiters: 80,
    fuelPercent: 266.67,
    tankCondition: 'normal',
    leakCheck: 'none',
    gaugeCheck: 'abnormal',
    pipeJointCheck: 'normal',
    waterContamination: 'not_checked',
    areaCleanliness: 'normal',
    fuelStatus: 'invalid_data',
    overallResult: 'abnormal',
    issueDetails: 'ตัวเลขคงเหลือ 80 ลิตร เกินความจุถังที่ระบุ 30 ลิตร (คิดเป็น 266.67%)',
    correctiveAction: 'ต้องตรวจสอบขนาดถังจริงหน้างาน หรือยืนยันปริมาณน้ำมันคงเหลือใหม่',
    photoEvidenceNote: 'แจ้งเตือนข้อมูลผิดปกติจากตารางตั้งต้น',
    photoUrl: '',
    acknowledgedBy: '',
    acknowledgedStatus: 'pending',
  },
];

export const GOOGLE_SHEETS_FORMULAS = {
  percentFormula: '=IFERROR(IF(OR(E2<=0,F2<0,F2>E2),"",F2/E2),"")',
  statusFormula:
    '=IF(OR(E2="",F2=""),"รอตรวจสอบ",IF(OR(E2<=0,F2<0,F2>E2),"ตรวจสอบข้อมูล",IF(F2/E2<25%,"เร่งด่วน",IF(F2/E2<50%,"ควรเติมน้ำมัน",IF(F2/E2<75%,"เฝ้าระวัง","ปกติ")))))',
  columns: [
    { col: 'A', label: 'หมายเลขเครื่อง', example: 'เครื่องที่ 1' },
    { col: 'B', label: 'ชื่ออาคาร / สถานที่ตั้ง', example: 'อาคารพยาธิ, อาคารไตเทียม' },
    { col: 'C', label: 'ยี่ห้อเครื่อง', example: 'Cummins' },
    { col: 'D', label: 'ขนาดเครื่อง (kVA / kW)', example: '625 kVA' },
    { col: 'E', label: 'ความจุถัง (ลิตร)', example: '1500' },
    { col: 'F', label: 'น้ำมันคงเหลือ (ลิตร)', example: '1170' },
    { col: 'G', label: 'เปอร์เซ็นต์คงเหลือ (%)', example: '78.00%' },
    { col: 'H', label: 'วันและเวลาตรวจสอบ', example: '10/12/2026, 16:40:00' },
    { col: 'I', label: 'สถานะน้ำมันอัตโนมัติ', example: 'ปกติ' },
  ],
};

export function formatThaiDateTimeNow(): { date: string; time: string; display: string } {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const sec = String(now.getSeconds()).padStart(2, '0');
  return {
    date: `${yyyy}-${mm}-${dd}`,
    time: `${hh}:${min}`,
    display: `${Number(dd)}/${Number(mm)}/${yyyy}, ${hh}:${min}:${sec}`,
  };
}
