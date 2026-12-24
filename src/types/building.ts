import { compareNaturalText } from '../utils/naturalSort';

export const FLOOR_DEPT_SEPARATOR = ':::';

export const FIELD_LIMITS_BUILDING = {
  id: 64,
  code: 32,
  name: 160,
  shortName: 60,
  floorName: 60,
  departmentName: 120,
  maxFloors: 40,
  maxFloorDepartments: 150,
  notes: 500,
} as const;

export interface BuildingRecord {
  id: string;
  hospitalId: string;
  unitNumber: number;
  code: string;
  name: string;
  shortName: string;
  floors: string[];
  floorDepartments: string[]; // Encoded entries: "ชั้น 1:::ห้องฉุกเฉิน (ER)"
  notes: string;
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function makeFloorDepartmentKey(floor: string, department: string): string {
  const cleanFloor = floor.trim().replace(/:::/g, '-').slice(0, FIELD_LIMITS_BUILDING.floorName);
  const cleanDept = department.trim().replace(/:::/g, '-').slice(0, FIELD_LIMITS_BUILDING.departmentName);
  if (!cleanFloor || !cleanDept) return '';
  return `${cleanFloor}${FLOOR_DEPT_SEPARATOR}${cleanDept}`;
}

export function parseFloorDepartmentKey(key: string): { floor: string; department: string } | null {
  if (typeof key !== 'string') return null;
  const idx = key.indexOf(FLOOR_DEPT_SEPARATOR);
  if (idx <= 0) return null;
  const floor = key.slice(0, idx).trim();
  const department = key.slice(idx + FLOOR_DEPT_SEPARATOR.length).trim();
  if (!floor || !department) return null;
  return { floor, department };
}

export function normalizeBuildingFloors(floors?: string[] | null): string[] {
  if (!Array.isArray(floors)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of floors) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().replace(/:::/g, '-').slice(0, FIELD_LIMITS_BUILDING.floorName);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
  }
  return result.sort(compareNaturalText).slice(0, FIELD_LIMITS_BUILDING.maxFloors);
}

export function normalizeFloorDepartments(
  entries?: string[] | null,
  allowedFloors?: string[]
): string[] {
  if (!Array.isArray(entries)) return [];
  const floorSet = allowedFloors ? new Set(allowedFloors) : null;
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of entries) {
    const parsed = parseFloorDepartmentKey(raw);
    if (!parsed) continue;
    if (floorSet && !floorSet.has(parsed.floor)) continue;
    const key = makeFloorDepartmentKey(parsed.floor, parsed.department);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(key);
  }
  return result.sort(compareNaturalText).slice(0, FIELD_LIMITS_BUILDING.maxFloorDepartments);
}

export function getDepartmentsForFloor(
  building: Pick<BuildingRecord, 'floorDepartments'>,
  floor: string
): string[] {
  const target = floor.trim();
  const list: string[] = [];
  for (const entry of building.floorDepartments || []) {
    const parsed = parseFloorDepartmentKey(entry);
    if (parsed && parsed.floor === target) {
      list.push(parsed.department);
    }
  }
  return list.sort(compareNaturalText);
}

export function countUniqueDepartments(
  building: Pick<BuildingRecord, 'floorDepartments'>
): number {
  const set = new Set<string>();
  for (const entry of building.floorDepartments || []) {
    const parsed = parseFloorDepartmentKey(entry);
    if (parsed) set.add(parsed.department);
  }
  return set.size;
}
