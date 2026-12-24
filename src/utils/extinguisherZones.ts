import { BuildingRecord } from '../types/building';
import { Extinguisher } from '../types/extinguisher';
import { StaffRole } from '../types/generator';
import { compareNaturalText, extractFloorLabel } from './naturalSort';

export const ZONE_SEPARATOR = ':::';
export const ALL_EXTINGUISHER_ZONES_KEY = '*:::*';
export const MAX_ASSIGNED_EXTINGUISHER_ZONES = 50;
export const MAX_ZONE_KEY_LENGTH = 200;

export function makeExtinguisherZoneKey(building: string, floor: string): string {
  const b = (building || '').trim().replace(/:::/g, '-').slice(0, 140);
  const f = (floor || '*').trim().replace(/:::/g, '-').slice(0, 50) || '*';
  if (!b || b === '*') {
    return ALL_EXTINGUISHER_ZONES_KEY;
  }
  return `${b}${ZONE_SEPARATOR}${f}`;
}

export function parseExtinguisherZoneKey(key: string): {
  building: string;
  floor: string;
  isAllBuildings: boolean;
  isAllFloors: boolean;
} {
  const raw = (key || '').trim();
  if (!raw || raw === ALL_EXTINGUISHER_ZONES_KEY) {
    return {
      building: '*',
      floor: '*',
      isAllBuildings: true,
      isAllFloors: true,
    };
  }
  const idx = raw.indexOf(ZONE_SEPARATOR);
  if (idx === -1) {
    return {
      building: raw,
      floor: '*',
      isAllBuildings: false,
      isAllFloors: true,
    };
  }
  const building = raw.slice(0, idx).trim() || '*';
  const floor = raw.slice(idx + ZONE_SEPARATOR.length).trim() || '*';
  return {
    building,
    floor,
    isAllBuildings: building === '*',
    isAllFloors: floor === '*',
  };
}

export function formatExtinguisherZoneLabel(key: string): string {
  const parsed = parseExtinguisherZoneKey(key);
  if (parsed.isAllBuildings) {
    return 'ทุกอาคาร · ทุกชั้น';
  }
  if (parsed.isAllFloors) {
    return `${parsed.building} · ทุกชั้น`;
  }
  return `${parsed.building} · ${parsed.floor}`;
}

export function normalizeExtinguisherZones(zones?: string[] | null): string[] {
  if (!Array.isArray(zones)) return [];
  const cleanedSet = new Set<string>();
  for (const item of zones) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, MAX_ZONE_KEY_LENGTH);
    if (!trimmed) continue;
    const parsed = parseExtinguisherZoneKey(trimmed);
    const canonical = makeExtinguisherZoneKey(parsed.building, parsed.floor);
    if (canonical === ALL_EXTINGUISHER_ZONES_KEY) {
      return [ALL_EXTINGUISHER_ZONES_KEY];
    }
    cleanedSet.add(canonical);
  }

  // Collapse redundant floor keys when building:::* is already present
  const allBuildingSet = new Set<string>();
  for (const key of cleanedSet) {
    const parsed = parseExtinguisherZoneKey(key);
    if (parsed.isAllFloors && !parsed.isAllBuildings) {
      allBuildingSet.add(parsed.building);
    }
  }

  const finalList: string[] = [];
  for (const key of cleanedSet) {
    const parsed = parseExtinguisherZoneKey(key);
    if (!parsed.isAllFloors && allBuildingSet.has(parsed.building)) {
      continue;
    }
    finalList.push(key);
  }

  return finalList
    .sort(compareNaturalText)
    .slice(0, MAX_ASSIGNED_EXTINGUISHER_ZONES);
}

export function canUserInspectExtinguisher(
  ext: Pick<Extinguisher, 'building' | 'floor' | 'floorZone'>,
  role: StaffRole,
  assignedZones?: string[] | null
): boolean {
  if (role === 'admin' || role === 'supervisor') {
    return true;
  }
  if (role !== 'inspector') {
    return false;
  }
  const zones = normalizeExtinguisherZones(assignedZones);
  if (zones.length === 0) {
    return false;
  }
  if (zones.includes(ALL_EXTINGUISHER_ZONES_KEY)) {
    return true;
  }
  const extBuilding = (ext.building || '').trim();
  const extFloor = extractFloorLabel(ext.floor, ext.floorZone);
  if (zones.includes(makeExtinguisherZoneKey(extBuilding, '*'))) {
    return true;
  }
  return zones.includes(makeExtinguisherZoneKey(extBuilding, extFloor));
}

export interface BuildingFloorGroup {
  building: string;
  floors: string[];
}

export function getAvailableBuildingFloors(
  extinguishers: Extinguisher[],
  buildings?: Pick<BuildingRecord, 'name' | 'floors'>[]
): BuildingFloorGroup[] {
  const map = new Map<string, Set<string>>();

  if (Array.isArray(buildings)) {
    for (const b of buildings) {
      const name = (b.name || '').trim();
      if (!name) continue;
      let set = map.get(name);
      if (!set) {
        set = new Set<string>();
        map.set(name, set);
      }
      for (const fl of b.floors || []) {
        const cleanFloor = (fl || '').trim();
        if (cleanFloor) set.add(cleanFloor);
      }
    }
  }

  for (const ext of extinguishers) {
    const building = (ext.building || '').trim();
    if (!building) continue;
    const floor = extractFloorLabel(ext.floor, ext.floorZone);
    let set = map.get(building);
    if (!set) {
      set = new Set<string>();
      map.set(building, set);
    }
    set.add(floor);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => compareNaturalText(a, b))
    .map(([building, floors]) => ({
      building,
      floors: Array.from(floors).sort(compareNaturalText),
    }));
}
