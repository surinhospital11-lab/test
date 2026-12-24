import { AppModuleId, StaffRole } from '../types/generator';

export const ALL_MODULES: AppModuleId[] = [
  'generators',
  'extinguishers',
  'electrical',
  'firepumps',
];

export const MODULE_META: Record<
  AppModuleId,
  {
    id: AppModuleId;
    label: string;
    shortLabel: string;
    description: string;
  }
> = {
  generators: {
    id: 'generators',
    label: '1. เครื่องกำเนิดไฟฟ้า',
    shortLabel: 'เครื่องปั่นไฟ',
    description: 'ตรวจเช็กน้ำมันและสภาพเครื่องกำเนิดไฟฟ้าสำรอง',
  },
  extinguishers: {
    id: 'extinguishers',
    label: '2. เครื่องดับเพลิง',
    shortLabel: 'ถังดับเพลิง',
    description: 'ตรวจเช็กถังดับเพลิงรายอาคาร/ชั้น และทะเบียนถัง',
  },
  electrical: {
    id: 'electrical',
    label: '3. ช่างเวรไฟฟ้าและสาธารณูปโภค',
    shortLabel: 'ช่างเวร',
    description: 'ตารางเวรช่าง 2 ตำแหน่ง และรายงานการปฏิบัติงานเวร',
  },
  firepumps: {
    id: 'firepumps',
    label: '4. ตรวจเช็ค Fire Pump',
    shortLabel: 'Fire Pump',
    description: 'ตรวจเช็กระบบปั๊มดับเพลิงและบันทึกผลการทดสอบ',
  },
};

export function normalizeAllowedModules(
  modules?: AppModuleId[] | string[] | null
): AppModuleId[] {
  if (!Array.isArray(modules)) return [];
  const validSet = new Set<AppModuleId>();
  for (const m of modules) {
    if (
      m === 'generators' ||
      m === 'extinguishers' ||
      m === 'electrical' ||
      m === 'firepumps'
    ) {
      validSet.add(m);
    }
  }
  return ALL_MODULES.filter((id) => validSet.has(id));
}

/**
 * Returns the effective list of modules a user can access.
 * - Admins always have access to all modules.
 * - Legacy accounts where `allowedModules` is undefined/null default to all modules.
 * - Accounts with an explicit `allowedModules` array (including []) are strictly restricted to that list.
 */
export function getEffectiveAllowedModules(
  role: StaffRole,
  allowedModules?: AppModuleId[] | null
): AppModuleId[] {
  if (role === 'admin') {
    return [...ALL_MODULES];
  }
  if (allowedModules === undefined || allowedModules === null) {
    return [...ALL_MODULES];
  }
  return normalizeAllowedModules(allowedModules);
}

export function canUserAccessModule(
  moduleId: AppModuleId,
  role: StaffRole,
  allowedModules?: AppModuleId[] | null
): boolean {
  if (role === 'admin') return true;
  if (allowedModules === undefined || allowedModules === null) return true;
  return normalizeAllowedModules(allowedModules).includes(moduleId);
}

export interface RolePermissions {
  canViewDashboard: boolean;
  canInspect: boolean;
  canRefill: boolean;
  canAcknowledge: boolean;
  canEditSettings: boolean;
  canEditSpecs: boolean;
  canManageUsers: boolean;
  canSeedDatabase: boolean;
  canDeleteInspections: boolean;
  canManageEquipment: boolean;
}

export const ROLE_META: Record<
  StaffRole,
  {
    label: string;
    shortLabel: string;
    description: string;
    textColor: string;
  }
> = {
  admin: {
    label: 'ผู้ดูแลระบบ (Admin)',
    shortLabel: 'ผู้ดูแลระบบ',
    description: 'จัดการสิทธิ์ผู้ใช้ เพิ่ม/ลบ/แก้ไขเครื่องกำเนิดไฟฟ้า ถังดับเพลิง และ Fire Pump รับทราบผล ตั้งค่าระบบ และบันทึกตรวจเช็กได้ทุกส่วน',
    textColor: 'text-sky-700 dark:text-sky-400',
  },
  supervisor: {
    label: 'หัวหน้างาน / วิศวกรควบคุม (Supervisor)',
    shortLabel: 'หัวหน้างาน',
    description: 'บันทึกตรวจเช็ก เติมน้ำมัน จัดตารางเวรช่างไฟฟ้าและสาธารณูปโภค ลงชื่อรับทราบผลการตรวจสอบ และตั้งค่ารอบตรวจได้',
    textColor: 'text-emerald-700 dark:text-emerald-400',
  },
  inspector: {
    label: 'เจ้าหน้าที่ตรวจเช็ก (Inspector)',
    shortLabel: 'เจ้าหน้าที่ตรวจเช็ก',
    description: 'ดู Dashboard และตารางเวร บันทึกตรวจเช็กเครื่องปั่นไฟ ถังดับเพลิง Fire Pump รายงานช่างเวร และเติมน้ำมันได้',
    textColor: 'text-amber-700 dark:text-amber-400',
  },
  viewer: {
    label: 'ผู้บริหาร / ผู้ดูรายงาน (Viewer)',
    shortLabel: 'ผู้ดูรายงาน',
    description: 'ดูภาพรวม Dashboard ทะเบียนเครื่อง ตารางเวร ประวัติการตรวจ พิมพ์รายงาน และส่งออก CSV อย่างเดียว',
    textColor: 'text-slate-600 dark:text-slate-400',
  },
};

export const ALL_ROLES: StaffRole[] = ['admin', 'supervisor', 'inspector', 'viewer'];

export function getRolePermissions(role: StaffRole): RolePermissions {
  switch (role) {
    case 'admin':
      return {
        canViewDashboard: true,
        canInspect: true,
        canRefill: true,
        canAcknowledge: true,
        canEditSettings: true,
        canEditSpecs: true,
        canManageUsers: true,
        canSeedDatabase: true,
        canDeleteInspections: true,
        canManageEquipment: true,
      };
    case 'supervisor':
      return {
        canViewDashboard: true,
        canInspect: true,
        canRefill: true,
        canAcknowledge: true,
        canEditSettings: true,
        canEditSpecs: false,
        canManageUsers: false,
        canSeedDatabase: false,
        canDeleteInspections: false,
        canManageEquipment: false,
      };
    case 'inspector':
      return {
        canViewDashboard: true,
        canInspect: true,
        canRefill: true,
        canAcknowledge: false,
        canEditSettings: false,
        canEditSpecs: false,
        canManageUsers: false,
        canSeedDatabase: false,
        canDeleteInspections: false,
        canManageEquipment: false,
      };
    case 'viewer':
    default:
      return {
        canViewDashboard: true,
        canInspect: false,
        canRefill: false,
        canAcknowledge: false,
        canEditSettings: false,
        canEditSpecs: false,
        canManageUsers: false,
        canSeedDatabase: false,
        canDeleteInspections: false,
        canManageEquipment: false,
      };
  }
}

export const PERMISSION_MATRIX_ROWS: {
  capability: string;
  key: keyof RolePermissions;
}[] = [
  { capability: 'ดู Dashboard ตารางเวร ทะเบียนเครื่อง และส่งออกรายงาน CSV', key: 'canViewDashboard' },
  { capability: 'บันทึกตรวจเช็กเครื่องปั่นไฟ ถังดับเพลิง Fire Pump และรายงานช่างเวร', key: 'canInspect' },
  { capability: 'บันทึกการเติมน้ำมันเชื้อเพลิง', key: 'canRefill' },
  { capability: 'ลงชื่อรับทราบผลการตรวจสอบ (หัวหน้างาน)', key: 'canAcknowledge' },
  { capability: 'จัดตารางเวรช่าง (ไฟฟ้า/สาธารณูปโภค) และตั้งค่าเกณฑ์แจ้งเตือน', key: 'canEditSettings' },
  { capability: 'แก้ไขทะเบียนเครื่อง (ยี่ห้อ / อาคาร / ความจุถัง)', key: 'canEditSpecs' },
  { capability: 'เพิ่มและลบเครื่องกำเนิดไฟฟ้า / ถังดับเพลิง / Fire Pump', key: 'canManageEquipment' },
  { capability: 'ลบประวัติการตรวจเช็ก / รายงานเวร', key: 'canDeleteInspections' },
  { capability: 'จัดการผู้ใช้งาน กำหนดสิทธิ์ และระงับบัญชี', key: 'canManageUsers' },
];

/**
 * Matches firestore.rules: request.auth.token.email.lower().replace('[^a-z0-9]', '_')
 */
export function emailToInviteId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .slice(0, 128);
}

export const INTERNAL_STAFF_DOMAIN = 'surin-staff.app';

export function normalizeAuthIdentifier(raw: string): {
  email?: string;
  isUsername?: boolean;
  error?: string;
} {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) {
    return { error: 'กรุณากรอกชื่อผู้ใช้หรืออีเมล' };
  }
  if (cleaned.includes('@')) {
    if (cleaned.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      return { error: 'รูปแบบอีเมลไม่ถูกต้อง' };
    }
    return { email: cleaned, isUsername: false };
  }
  if (!/^[a-z0-9._-]{3,32}$/.test(cleaned)) {
    return {
      error: 'ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษ ตัวเลข หรือ . _ - ความยาว 3–32 ตัวอักษร (ไม่มีเว้นวรรค)',
    };
  }
  return {
    email: `${cleaned}@${INTERNAL_STAFF_DOMAIN}`,
    isUsername: true,
  };
}

export function formatAccountIdentifier(email: string): string {
  const lower = (email || '').trim().toLowerCase();
  const suffix = `@${INTERNAL_STAFF_DOMAIN}`;
  if (lower.endsWith(suffix)) {
    return `@${lower.slice(0, -suffix.length)}`;
  }
  return email;
}
