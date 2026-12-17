import { InspectionRecord } from '../types/generator';

export interface WeekBucket {
  /** ISO date string of Monday, e.g. '2026-12-14' */
  weekKey: string;
  /** ISO week number (1-53) */
  isoWeek: number;
  /** Buddhist Era year of the Monday */
  beYear: number;
  /** Short Thai label e.g. '14–20 ธ.ค. 69' */
  shortLabel: string;
  /** Full Thai label e.g. '14 – 20 ธ.ค. 2569' */
  fullLabel: string;
  /** True if this week contains today */
  isCurrentWeek: boolean;
  startDateIso: string;
  endDateIso: string;
}

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

export function parseIsoDateLocal(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

export function formatIsoDateLocal(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getMondayOfWeek(date: Date): Date {
  const day = date.getDay(); // 0=Sun, 1=Mon ... 6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + diffToMonday);
}

export function getIsoWeekNumber(date: Date): number {
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayNum = target.getDay() || 7;
  target.setDate(target.getDate() + 4 - dayNum);
  const yearStart = new Date(target.getFullYear(), 0, 1);
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function buildWeekBucketFromMonday(monday: Date, currentWeekKey: string): WeekBucket {
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const startDateIso = formatIsoDateLocal(monday);
  const endDateIso = formatIsoDateLocal(sunday);
  const isoWeek = getIsoWeekNumber(monday);

  const startDay = monday.getDate();
  const startMonth = THAI_MONTHS_SHORT[monday.getMonth()];
  const startBeYear = monday.getFullYear() + 543;
  const startBeShort = String(startBeYear).slice(-2);

  const endDay = sunday.getDate();
  const endMonth = THAI_MONTHS_SHORT[sunday.getMonth()];
  const endBeYear = sunday.getFullYear() + 543;
  const endBeShort = String(endBeYear).slice(-2);

  let shortLabel: string;
  let fullLabel: string;

  if (monday.getMonth() === sunday.getMonth() && monday.getFullYear() === sunday.getFullYear()) {
    shortLabel = `${startDay}–${endDay} ${startMonth} ${startBeShort}`;
    fullLabel = `${startDay} – ${endDay} ${startMonth} ${startBeYear}`;
  } else if (monday.getFullYear() === sunday.getFullYear()) {
    shortLabel = `${startDay} ${startMonth}–${endDay} ${endMonth} ${endBeShort}`;
    fullLabel = `${startDay} ${startMonth} – ${endDay} ${endMonth} ${endBeYear}`;
  } else {
    shortLabel = `${startDay} ${startMonth} ${startBeShort}–${endDay} ${endMonth} ${endBeShort}`;
    fullLabel = `${startDay} ${startMonth} ${startBeYear} – ${endDay} ${endMonth} ${endBeYear}`;
  }

  return {
    weekKey: startDateIso,
    isoWeek,
    beYear: endBeYear,
    shortLabel,
    fullLabel,
    isCurrentWeek: startDateIso === currentWeekKey,
    startDateIso,
    endDateIso,
  };
}

export function getCurrentWeekKey(): string {
  return formatIsoDateLocal(getMondayOfWeek(new Date()));
}

export function getWeekKeyForIsoDate(isoDate: string): string | null {
  const parsed = parseIsoDateLocal(isoDate);
  if (!parsed) return null;
  return formatIsoDateLocal(getMondayOfWeek(parsed));
}

/**
 * Generates an ordered array of weeks (newest week first) ending at `weekOffset` weeks
 * before the current week. weekOffset = 0 means starting from the current week.
 */
export function buildRecentWeeks(weekCount: number, weekOffset = 0): WeekBucket[] {
  const todayMonday = getMondayOfWeek(new Date());
  const currentWeekKey = formatIsoDateLocal(todayMonday);
  const weeks: WeekBucket[] = [];

  for (let i = 0; i < weekCount; i++) {
    const monday = new Date(
      todayMonday.getFullYear(),
      todayMonday.getMonth(),
      todayMonday.getDate() - (weekOffset + i) * 7
    );
    weeks.push(buildWeekBucketFromMonday(monday, currentWeekKey));
  }
  return weeks;
}

/**
 * Extracts all unique weeks present across the inspections array, newest first.
 */
export function extractAvailableWeeks(inspections: InspectionRecord[]): WeekBucket[] {
  const currentWeekKey = getCurrentWeekKey();
  const seen = new Map<string, WeekBucket>();

  // Always include current week
  const todayMonday = getMondayOfWeek(new Date());
  seen.set(currentWeekKey, buildWeekBucketFromMonday(todayMonday, currentWeekKey));

  for (const rec of inspections) {
    const parsed = parseIsoDateLocal(rec.inspectionDate);
    if (!parsed) continue;
    const monday = getMondayOfWeek(parsed);
    const key = formatIsoDateLocal(monday);
    if (!seen.has(key)) {
      seen.set(key, buildWeekBucketFromMonday(monday, currentWeekKey));
    }
  }

  return Array.from(seen.values()).sort((a, b) => b.weekKey.localeCompare(a.weekKey));
}

export function formatThaiShortDate(isoDate: string): string {
  const d = parseIsoDateLocal(isoDate);
  if (!d) return isoDate;
  const beShort = String(d.getFullYear() + 543).slice(-2);
  return `${d.getDate()} ${THAI_MONTHS_SHORT[d.getMonth()]} ${beShort}`;
}

export function sortInspectionsNewestFirst(records: InspectionRecord[]): InspectionRecord[] {
  return [...records].sort((a, b) =>
    `${b.inspectionDate} ${b.inspectionTime}`.localeCompare(`${a.inspectionDate} ${a.inspectionTime}`)
  );
}
