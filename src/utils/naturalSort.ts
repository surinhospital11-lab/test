const THAI_NUMERIC_COLLATOR = new Intl.Collator('th', {
  numeric: true,
  sensitivity: 'base',
});

export function compareNaturalText(a: string, b: string): number {
  return THAI_NUMERIC_COLLATOR.compare((a || '').trim(), (b || '').trim());
}

export function extractFirstNumber(value: string): number | null {
  const match = /(\d+(?:\.\d+)?)/.exec((value || '').trim());
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

export function compareByUnitAndCode(
  a: { unitNumber?: unknown; code?: string; name?: string; id?: string },
  b: { unitNumber?: unknown; code?: string; name?: string; id?: string }
): number {
  const rawNumA = Number(a.unitNumber);
  const rawNumB = Number(b.unitNumber);
  const hasNumA = Number.isFinite(rawNumA) && rawNumA > 0;
  const hasNumB = Number.isFinite(rawNumB) && rawNumB > 0;

  if (hasNumA && hasNumB && rawNumA !== rawNumB) {
    return rawNumA - rawNumB;
  }
  if (hasNumA !== hasNumB) {
    return hasNumA ? -1 : 1;
  }

  const labelA = a.code || a.name || a.id || '';
  const labelB = b.code || b.name || b.id || '';

  const extNumA = extractFirstNumber(labelA);
  const extNumB = extractFirstNumber(labelB);
  if (extNumA !== null && extNumB !== null && extNumA !== extNumB) {
    return extNumA - extNumB;
  }

  return compareNaturalText(labelA, labelB);
}

export function extractFloorLabel(floor: string | undefined, floorZone: string | undefined): string {
  const explicit = (floor || '').trim();
  if (explicit) return explicit;

  const zone = (floorZone || '').trim();
  if (!zone) return 'ไม่ระบุชั้น';

  const floorMatch = /^(ชั้น\s*[0-9ก-ฮA-Za-z.-]+)/.exec(zone);
  if (floorMatch) {
    return floorMatch[1].replace(/\s+/g, ' ').trim();
  }
  return 'ไม่ระบุชั้น';
}

export function extractDepartmentLabel(
  department: string | undefined,
  floorZone: string | undefined,
  building?: string
): string {
  const explicit = (department || '').trim();
  if (explicit) return explicit;

  const zone = (floorZone || '').trim();
  if (zone) {
    const stripped = zone.replace(/^ชั้น\s*[0-9ก-ฮA-Za-z.-]+\s*/, '').trim();
    if (stripped) return stripped;
  }

  const bldg = (building || '').trim();
  return bldg || 'ไม่ระบุแผนก';
}
