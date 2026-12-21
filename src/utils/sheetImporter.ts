import {
  calculateFuelMetrics,
  HOSPITAL_ID,
  INITIAL_SURIN_GENERATORS,
} from '../data/surinGenerators';
import {
  BinaryCondition,
  clampNumber,
  FIELD_LIMITS,
  Generator,
  HospitalSettings,
  InspectionRecord,
  sanitizeText,
  TestRunStatus,
} from '../types/generator';

export interface ParsedSheetResult {
  records: InspectionRecord[];
  skippedRows: number;
  warnings: string[];
}

function splitTsvRowsPreservingQuotes(raw: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        currentCell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === '\t' && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\n' && !inQuotes) {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function parseDmyDateTime(raw: string): {
  day: number;
  month: number;
  year: number;
  hh: string;
  mm: string;
} | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,\s*(\d{1,2}):(\d{2})(?::\d{2})?)?$/.exec(
    (raw || '').trim()
  );
  if (!match) return null;
  let year = Number(match[3]);
  // Convert Buddhist Era year if user accidentally entered BE (e.g. 2569 -> 2026)
  if (year >= 2400) {
    year -= 543;
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const hh = String(Number(match[4] ?? 9)).padStart(2, '0');
  const mm = String(Number(match[5] ?? 0)).padStart(2, '0');
  if (day < 1 || day > 31 || month < 1 || month > 12 || year < 2000 || year > 2100) {
    return null;
  }
  return { day, month, year, hh, mm };
}

function mapConditionCheck(raw: string | undefined): BinaryCondition {
  const v = (raw || '').trim();
  if (!v || v === 'ปกติ' || v.toLowerCase() === 'normal') return 'normal';
  return 'abnormal';
}

function mapTestRun(raw: string | undefined): TestRunStatus {
  const v = (raw || '').trim();
  if (!v || v.includes('ไม่ได้รัน')) return 'not_tested';
  if (v.includes('โหลดจริง') || v.toLowerCase().includes('with-load')) return 'with_load';
  return 'no_load';
}

function isEmptyRemark(raw: string | undefined): boolean {
  const v = (raw || '').trim();
  return !v || /^[-–—*.\s]+$/.test(v);
}

/**
 * Parses tab-separated Google Form / Google Sheets inspection rows into validated InspectionRecord items.
 */
export function parseGoogleSheetTsv(
  rawText: string,
  generators: Generator[] = INITIAL_SURIN_GENERATORS,
  settings?: Pick<HospitalSettings, 'sufficientThreshold' | 'watchThreshold' | 'refillThreshold'>,
  uid = 'historical-import'
): ParsedSheetResult {
  const rows = splitTsvRowsPreservingQuotes(rawText);
  if (rows.length === 0) {
    return { records: [], skippedRows: 0, warnings: ['ไม่พบข้อมูลในข้อความที่วาง'] };
  }

  const warnings: string[] = [];
  let skippedRows = 0;
  const records: InspectionRecord[] = [];
  const seenIds = new Set<string>();

  for (let idx = 0; idx < rows.length; idx += 1) {
    const cols = rows[idx];
    const firstCol = cols[0] || '';
    // Skip header row
    if (firstCol.includes('ประทับเวลา') || (cols[1] || '').includes('ชื่อ-นามสกุล')) {
      continue;
    }

    const unitText = cols[3] || '';
    const unitMatch = /เครื่องที่\s*(\d+)/.exec(unitText);
    if (!unitMatch) {
      skippedRows += 1;
      continue;
    }

    const unitNum = Number(unitMatch[1]);
    const targetGen =
      generators.find((g) => g.unitNumber === unitNum) ||
      INITIAL_SURIN_GENERATORS.find((g) => g.unitNumber === unitNum);
    if (!targetGen) {
      skippedRows += 1;
      warnings.push(`แถวที่ ${idx + 1}: ไม่พบเครื่องกำเนิดไฟฟ้าหมายเลข ${unitNum}`);
      continue;
    }

    const tsParsed = parseDmyDateTime(cols[0] || '');
    const inspParsed = parseDmyDateTime(cols[2] || '') || tsParsed;
    if (!inspParsed) {
      skippedRows += 1;
      warnings.push(`แถวที่ ${idx + 1}: รูปแบบวันที่ไม่ถูกต้อง (${cols[2] || cols[0]})`);
      continue;
    }

    let { day, month, year } = inspParsed;
    const { hh, mm } = inspParsed;
    let dateAdjustmentNote = '';

    // Known Google Form locale flip on 12/8/2026 morning submission of 11/8/2026 evening round
    if (tsParsed && tsParsed.day === 12 && tsParsed.month === 8 && tsParsed.year === year && month === 11) {
      dateAdjustmentNote = ` [ปรับวันที่จากแบบฟอร์มเดิม ${inspParsed.day}/${inspParsed.month}/${inspParsed.year} ให้ตรงกับรอบตรวจ 11/8/${year} ตามประทับเวลา ${cols[0]}]`;
      day = 11;
      month = 8;
    }

    const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const timeStr = `${hh}:${mm}`;

    const rawFuel = Number((cols[4] || '').replace(/,/g, ''));
    if (!Number.isFinite(rawFuel) || rawFuel < 0) {
      skippedRows += 1;
      warnings.push(`แถวที่ ${idx + 1}: ค่าปริมาณน้ำมันไม่ถูกต้อง (${cols[4]})`);
      continue;
    }
    const remainingFuelLiters = clampNumber(rawFuel, 0, 100000);

    const calc = calculateFuelMetrics(targetGen.tankCapacityLiters, remainingFuelLiters, {
      sufficient: targetGen.sufficientThreshold || settings?.sufficientThreshold || 75,
      watch: targetGen.watchThreshold || settings?.watchThreshold || 50,
      refill: targetGen.refillThreshold || settings?.refillThreshold || 25,
    });

    const rawBatt = Number((cols[6] || '').replace(/,/g, ''));
    const batteryVoltageV =
      cols[6] && Number.isFinite(rawBatt) && rawBatt >= 0 && rawBatt <= 60 ? rawBatt : null;

    const testRunStatus = mapTestRun(cols[7]);
    const engineOilLevel = mapConditionCheck(cols[5]);
    const coolantLevel = mapConditionCheck(cols[9]);
    const batteryCondition = mapConditionCheck(cols[10]);
    const batteryChargerCheck = mapConditionCheck(cols[11]);

    const rawRemark = isEmptyRemark(cols[8]) ? '' : (cols[8] || '').trim();
    const hasAlarmRemark = /alarm|ผิดปกติ|รั่ว|เสีย|แจ้งซ่อม|ซ่อม/i.test(rawRemark);
    const hasAbnormalComponent =
      engineOilLevel === 'abnormal' ||
      coolantLevel === 'abnormal' ||
      batteryCondition === 'abnormal' ||
      batteryChargerCheck === 'abnormal';

    const overallResult: BinaryCondition =
      calc.isInvalid || hasAlarmRemark || hasAbnormalComponent ? 'abnormal' : 'normal';

    const issueParts: string[] = [];
    if (calc.isInvalid && calc.reason) {
      issueParts.push(calc.reason);
    }
    if (rawRemark) {
      issueParts.push(rawRemark);
    }
    if (hasAbnormalComponent) {
      issueParts.push('พบรายการตรวจเช็กเครื่องยนต์/แบตเตอรี่ผิดปกติ');
    }

    const correctiveAction = calc.isInvalid
      ? 'ตรวจสอบความจุถังจริงหรือทบทวนตัวเลขน้ำมันคงเหลือในแบบฟอร์มย้อนหลัง'
      : hasAlarmRemark
      ? 'แจ้งทีมช่างตรวจสอบ Alarm และดำเนินการบำรุงรักษาตามรอบ'
      : '';

    let recordId = `hist-${isoDate.replace(/-/g, '')}-${hh}${mm}-${targetGen.id}`;
    if (seenIds.has(recordId)) {
      recordId = `${recordId}-${idx}`;
    }
    seenIds.add(recordId);

    records.push({
      id: recordId.slice(0, FIELD_LIMITS.recordId),
      hospitalId: HOSPITAL_ID,
      generatorId: targetGen.id,
      generatorName: sanitizeText(targetGen.name, FIELD_LIMITS.name),
      building: sanitizeText(targetGen.building, FIELD_LIMITS.building),
      powerRating: sanitizeText(targetGen.powerRating, FIELD_LIMITS.powerRating),
      brand: sanitizeText(targetGen.brand || 'ยังไม่ระบุยี่ห้อ', FIELD_LIMITS.brand),
      inspectorName: sanitizeText(cols[1] || 'เจ้าหน้าที่โรงพยาบาลสุรินทร์', FIELD_LIMITS.inspectorName),
      inspectorUid: uid,
      inspectionDate: isoDate,
      inspectionTime: timeStr,
      inspectionFrequency: testRunStatus === 'not_tested' ? 'daily' : 'weekly',
      machineStatus: targetGen.machineStatus || 'ready',
      tankCapacityLiters: targetGen.tankCapacityLiters,
      remainingFuelLiters,
      fuelPercent: calc.percent,
      tankCondition: 'normal',
      leakCheck: 'none',
      gaugeCheck: calc.isInvalid ? 'abnormal' : 'normal',
      pipeJointCheck: 'normal',
      waterContamination: 'not_checked',
      areaCleanliness: 'normal',
      voltageOutputV: null,
      frequencyHz: null,
      batteryVoltageV,
      runningHours: null,
      coolantTempC: null,
      oilPressureBar: null,
      voltageCheck: 'normal',
      batteryCondition,
      batteryChargerCheck,
      engineOilLevel,
      coolantLevel,
      beltHoseCheck: 'normal',
      atsModeCheck: 'normal',
      airExhaustCheck: 'normal',
      testRunStatus,
      fuelStatus: calc.status,
      overallResult,
      issueDetails: sanitizeText(issueParts.join(' · '), FIELD_LIMITS.issueDetails),
      correctiveAction: sanitizeText(correctiveAction, FIELD_LIMITS.correctiveAction),
      photoEvidenceNote: sanitizeText(
        `นำเข้าจากบันทึก Google Forms ย้อนหลัง (ประทับเวลา ${cols[0] || '-'})${dateAdjustmentNote}`,
        FIELD_LIMITS.photoEvidenceNote
      ),
      photoUrl: '',
      photoIds: [],
      acknowledgedBy: '',
      acknowledgedStatus: 'pending',
    });
  }

  return { records, skippedRows, warnings };
}
