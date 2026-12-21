import { StaffRole } from '../types/generator';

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
    description: 'จัดการสิทธิ์ผู้ใช้ แก้ไขทะเบียน/ความจุถัง/ยี่ห้อ รับทราบผล ตั้งค่าระบบ และบันทึกตรวจเช็กได้ทุกส่วน',
    textColor: 'text-sky-700 dark:text-sky-400',
  },
  supervisor: {
    label: 'หัวหน้างาน / วิศวกรควบคุม (Supervisor)',
    shortLabel: 'หัวหน้างาน',
    description: 'บันทึกตรวจเช็ก เติมน้ำมัน ลงชื่อรับทราบผลการตรวจสอบ และตั้งค่ารอบตรวจ/เกณฑ์แจ้งเตือนได้',
    textColor: 'text-emerald-700 dark:text-emerald-400',
  },
  inspector: {
    label: 'เจ้าหน้าที่ตรวจเช็ก (Inspector)',
    shortLabel: 'เจ้าหน้าที่ตรวจเช็ก',
    description: 'ดู Dashboard บันทึกการตรวจเช็ก 3 ส่วน และบันทึกการเติมน้ำมันได้',
    textColor: 'text-amber-700 dark:text-amber-400',
  },
  viewer: {
    label: 'ผู้บริหาร / ผู้ดูรายงาน (Viewer)',
    shortLabel: 'ผู้ดูรายงาน',
    description: 'ดูภาพรวม Dashboard ทะเบียนเครื่อง ประวัติการตรวจ พิมพ์รายงานผู้บริหาร และส่งออก CSV อย่างเดียว',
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
      };
  }
}

export const PERMISSION_MATRIX_ROWS: {
  capability: string;
  key: keyof RolePermissions;
}[] = [
  { capability: 'ดู Dashboard ทะเบียนเครื่อง และส่งออกรายงาน CSV', key: 'canViewDashboard' },
  { capability: 'บันทึกแบบฟอร์มตรวจเช็กน้ำมัน 3 ส่วน', key: 'canInspect' },
  { capability: 'บันทึกการเติมน้ำมันเชื้อเพลิง', key: 'canRefill' },
  { capability: 'ลงชื่อรับทราบผลการตรวจสอบ (หัวหน้างาน)', key: 'canAcknowledge' },
  { capability: 'ตั้งค่ารอบการตรวจเช็กและเกณฑ์แจ้งเตือน', key: 'canEditSettings' },
  { capability: 'แก้ไขทะเบียนเครื่อง (ยี่ห้อ / อาคาร / ความจุถัง)', key: 'canEditSpecs' },
  { capability: 'ลบประวัติการตรวจเช็กเครื่องกำเนิดไฟฟ้า', key: 'canDeleteInspections' },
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
