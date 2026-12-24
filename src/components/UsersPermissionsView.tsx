import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { EXTINGUISHER_FLOOR_PRESETS } from '../data/extinguishers';
import {
  ALL_MODULES,
  ALL_ROLES,
  formatAccountIdentifier,
  getEffectiveAllowedModules,
  getRolePermissions,
  MODULE_META,
  normalizeAllowedModules,
  PERMISSION_MATRIX_ROWS,
  ROLE_META,
} from '../data/roles';
import { BuildingRecord } from '../types/building';
import { Extinguisher } from '../types/extinguisher';
import {
  AccountStatus,
  AppModuleId,
  FIELD_LIMITS,
  RoleInvite,
  StaffProfile,
  StaffRole,
} from '../types/generator';
import {
  ALL_EXTINGUISHER_ZONES_KEY,
  formatExtinguisherZoneLabel,
  getAvailableBuildingFloors,
  makeExtinguisherZoneKey,
  normalizeExtinguisherZones,
  parseExtinguisherZoneKey,
} from '../utils/extinguisherZones';
import { maskEmail } from '../utils/displaySettings';
import { extractFloorLabel } from '../utils/naturalSort';

interface UsersPermissionsViewProps {
  currentUid: string;
  currentProfile: StaffProfile;
  currentRole: StaffRole;
  allowedModules: AppModuleId[];
  isAdmin: boolean;
  privacyMode?: boolean;
  staffList: StaffProfile[];
  roleInvites: RoleInvite[];
  staffDirectoryError?: string | null;
  refreshingStaff?: boolean;
  extinguishers: Extinguisher[];
  buildings?: BuildingRecord[];
  actionBusy: boolean;
  onRefreshStaffDirectory?: () => Promise<boolean>;
  onUpdateOwnProfile: (displayName: string, department: string) => Promise<boolean>;
  onUpdateStaffRoleAndStatus: (
    targetUid: string,
    role: StaffRole,
    status: AccountStatus,
    displayName: string,
    department: string
  ) => Promise<boolean>;
  onUpdateStaffExtinguisherZones: (
    targetUid: string,
    zones: string[]
  ) => Promise<boolean>;
  onUpdateStaffAllowedModules: (
    targetUid: string,
    modules: AppModuleId[]
  ) => Promise<boolean>;
  onUpsertRoleInvite: (
    email: string,
    displayName: string,
    role: StaffRole,
    department: string,
    assignedExtinguisherZones?: string[],
    allowedModules?: AppModuleId[]
  ) => Promise<boolean>;
  onDeleteRoleInvite: (inviteId: string) => Promise<boolean>;
}

export const UsersPermissionsView: React.FC<UsersPermissionsViewProps> = ({
  currentUid,
  currentProfile,
  currentRole,
  allowedModules,
  isAdmin,
  privacyMode = false,
  staffList,
  roleInvites,
  staffDirectoryError = null,
  refreshingStaff = false,
  extinguishers,
  buildings,
  actionBusy,
  onRefreshStaffDirectory,
  onUpdateOwnProfile,
  onUpdateStaffRoleAndStatus,
  onUpdateStaffExtinguisherZones,
  onUpdateStaffAllowedModules,
  onUpsertRoleInvite,
  onDeleteRoleInvite,
}) => {
  const [myName, setMyName] = useState(currentProfile.displayName);
  const [myDept, setMyDept] = useState(currentProfile.department);

  // Pre-assign invite form state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteDept, setInviteDept] = useState(
    'กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์'
  );
  const [inviteRole, setInviteRole] = useState<StaffRole>('inspector');
  const [inviteZones, setInviteZones] = useState<string[]>([]);
  const [inviteModules, setInviteModules] = useState<AppModuleId[]>([...ALL_MODULES]);

  // Zone Picker Modal state (shared between Registered Staff member editing & Pre-assign Invite editing)
  const [zoneModalTarget, setZoneModalTarget] = useState<
    | { mode: 'staff'; member: StaffProfile }
    | { mode: 'invite' }
    | null
  >(null);
  const [draftZones, setDraftZones] = useState<string[]>([]);
  const [customBuilding, setCustomBuilding] = useState('');
  const [customFloor, setCustomFloor] = useState('ชั้น 1');

  const buildingFloorGroups = useMemo(
    () => getAvailableBuildingFloors(extinguishers, buildings),
    [extinguishers, buildings]
  );

  // Count how many extinguishers exist per building or building+floor for admin reference
  const zoneCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ext of extinguishers) {
      const b = (ext.building || '').trim();
      if (!b) continue;
      const fl = extractFloorLabel(ext.floor, ext.floorZone);
      const bKey = makeExtinguisherZoneKey(b, '*');
      const fKey = makeExtinguisherZoneKey(b, fl);
      map.set(bKey, (map.get(bKey) || 0) + 1);
      map.set(fKey, (map.get(fKey) || 0) + 1);
    }
    return map;
  }, [extinguishers]);

  const handleSaveMyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myName.trim() || !myDept.trim()) return;
    await onUpdateOwnProfile(myName, myDept);
  };

  const handleAddInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteName.trim()) return;
    const effectiveInviteModules =
      inviteRole === 'admin' ? [...ALL_MODULES] : normalizeAllowedModules(inviteModules);
    const zonesToSave =
      inviteRole === 'inspector' && effectiveInviteModules.includes('extinguishers')
        ? inviteZones
        : [];
    const ok = await onUpsertRoleInvite(
      inviteEmail,
      inviteName,
      inviteRole,
      inviteDept,
      zonesToSave,
      effectiveInviteModules
    );
    if (ok) {
      setInviteEmail('');
      setInviteName('');
      setInviteRole('inspector');
      setInviteZones([]);
      setInviteModules([...ALL_MODULES]);
    }
  };

  const handleToggleInviteModule = (moduleId: AppModuleId) => {
    setInviteModules((prev) =>
      prev.includes(moduleId)
        ? prev.filter((m) => m !== moduleId)
        : normalizeAllowedModules([...prev, moduleId])
    );
  };

  const handleToggleMemberModule = (member: StaffProfile, moduleId: AppModuleId) => {
    const current = getEffectiveAllowedModules(member.role, member.allowedModules);
    const next = current.includes(moduleId)
      ? current.filter((m) => m !== moduleId)
      : normalizeAllowedModules([...current, moduleId]);
    void onUpdateStaffAllowedModules(member.uid, next);
  };

  const openStaffZonesModal = (member: StaffProfile) => {
    setDraftZones(normalizeExtinguisherZones(member.assignedExtinguisherZones));
    setCustomBuilding('');
    setCustomFloor('ชั้น 1');
    setZoneModalTarget({ mode: 'staff', member });
  };

  const openInviteZonesModal = () => {
    setDraftZones(normalizeExtinguisherZones(inviteZones));
    setCustomBuilding('');
    setCustomFloor('ชั้น 1');
    setZoneModalTarget({ mode: 'invite' });
  };

  const toggleAllZones = () => {
    setDraftZones((prev) =>
      prev.includes(ALL_EXTINGUISHER_ZONES_KEY) ? [] : [ALL_EXTINGUISHER_ZONES_KEY]
    );
  };

  const toggleBuildingAllFloors = (building: string, floors: string[]) => {
    const allFloorKey = makeExtinguisherZoneKey(building, '*');
    setDraftZones((prev) => {
      const withoutGlobal = prev.filter((k) => k !== ALL_EXTINGUISHER_ZONES_KEY);
      if (withoutGlobal.includes(allFloorKey)) {
        return withoutGlobal.filter((k) => k !== allFloorKey);
      }
      const floorKeys = new Set(floors.map((f) => makeExtinguisherZoneKey(building, f)));
      return normalizeExtinguisherZones([
        ...withoutGlobal.filter((k) => !floorKeys.has(k)),
        allFloorKey,
      ]);
    });
  };

  const toggleSpecificFloor = (building: string, floor: string, allFloorsInBuilding: string[]) => {
    const floorKey = makeExtinguisherZoneKey(building, floor);
    const allFloorKey = makeExtinguisherZoneKey(building, '*');
    setDraftZones((prev) => {
      const withoutGlobal = prev.filter((k) => k !== ALL_EXTINGUISHER_ZONES_KEY);
      if (withoutGlobal.includes(allFloorKey)) {
        // Expand building:::* into all other floors except the toggled one
        const others = allFloorsInBuilding
          .filter((f) => f !== floor)
          .map((f) => makeExtinguisherZoneKey(building, f));
        return normalizeExtinguisherZones([
          ...withoutGlobal.filter((k) => k !== allFloorKey),
          ...others,
        ]);
      }
      if (withoutGlobal.includes(floorKey)) {
        return withoutGlobal.filter((k) => k !== floorKey);
      }
      return normalizeExtinguisherZones([...withoutGlobal, floorKey]);
    });
  };

  const handleAddCustomZone = () => {
    const b = customBuilding.trim();
    const fl = customFloor.trim() || '*';
    if (!b) return;
    const key = makeExtinguisherZoneKey(b, fl);
    setDraftZones((prev) =>
      normalizeExtinguisherZones([
        ...prev.filter((k) => k !== ALL_EXTINGUISHER_ZONES_KEY),
        key,
      ])
    );
    setCustomBuilding('');
  };

  const handleSaveZonesModal = async () => {
    if (!zoneModalTarget) return;
    const clean = normalizeExtinguisherZones(draftZones);
    if (zoneModalTarget.mode === 'staff') {
      const ok = await onUpdateStaffExtinguisherZones(zoneModalTarget.member.uid, clean);
      if (ok) {
        setZoneModalTarget(null);
      }
    } else {
      setInviteZones(clean);
      setZoneModalTarget(null);
    }
  };

  // Extra custom zones in draftZones that aren't in current extinguishers list
  const extraCustomZones = useMemo(() => {
    const knownKeys = new Set<string>([ALL_EXTINGUISHER_ZONES_KEY]);
    for (const grp of buildingFloorGroups) {
      knownKeys.add(makeExtinguisherZoneKey(grp.building, '*'));
      for (const fl of grp.floors) {
        knownKeys.add(makeExtinguisherZoneKey(grp.building, fl));
      }
    }
    return draftZones.filter((z) => !knownKeys.has(z));
  }, [draftZones, buildingFloorGroups]);

  const myRoleMeta = ROLE_META[currentRole];
  const myZones = normalizeExtinguisherZones(currentProfile.assignedExtinguisherZones);
  const inputClass =
    'w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent';

  const renderModuleBadges = (modules: AppModuleId[], emptyLabel: string) => {
    if (modules.length === 0) {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
          {emptyLabel}
        </span>
      );
    }
    return (
      <div className="flex flex-wrap gap-1.5">
        {modules.map((m) => (
          <span
            key={m}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md bg-accent-soft text-accent border border-slate-200 dark:border-slate-700"
          >
            <Check className="w-3 h-3 shrink-0" />
            {MODULE_META[m].shortLabel}
          </span>
        ))}
      </div>
    );
  };

  const renderZoneBadges = (zones: string[], emptyLabel: string) => {
    if (zones.length === 0) {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
          {emptyLabel}
        </span>
      );
    }
    return (
      <div className="flex flex-wrap gap-1.5">
        {zones.map((z) => (
          <span
            key={z}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
          >
            <MapPin className="w-3 h-3 text-accent shrink-0" />
            {formatExtinguisherZoneLabel(z)}
          </span>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          การควบคุมสิทธิ์ตามบทบาทหน้าที่ (RBAC) · โรงพยาบาลสุรินทร์
        </p>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
          {isAdmin ? 'จัดการผู้ใช้งานและกำหนดสิทธิ์' : 'บัญชีและสิทธิ์การใช้งานของฉัน'}
        </h1>
      </div>

      {/* My Account & Profile Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              ข้อมูลบัญชีผู้ใช้งานปัจจุบัน
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              บัญชีเข้าสู่ระบบ:{' '}
              <span className="font-mono-num">
                {maskEmail(formatAccountIdentifier(currentProfile.email), privacyMode)}
              </span>{' '}
              · สิทธิ์ปัจจุบัน:{' '}
              <span className={`font-semibold ${myRoleMeta.textColor}`}>
                {myRoleMeta.label}
              </span>
            </p>
          </div>
          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            สถานะบัญชี: ใช้งานปกติ
          </span>
        </div>

        <form
          onSubmit={handleSaveMyProfile}
          className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              ชื่อ-นามสกุลที่แสดงในแบบฟอร์ม *
            </label>
            <input
              type="text"
              required
              maxLength={FIELD_LIMITS.inspectorName}
              value={myName}
              onChange={(e) => setMyName(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              กลุ่มงาน / หน่วยงาน *
            </label>
            <input
              type="text"
              required
              maxLength={FIELD_LIMITS.department}
              value={myDept}
              onChange={(e) => setMyDept(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={actionBusy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg btn-accent disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              บันทึกข้อมูลส่วนตัว
            </button>
          </div>
        </form>

        {/* My Allowed Modules & Extinguisher Responsibility Scope */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              โมดูลที่บัญชีนี้ได้รับอนุญาตให้เข้าถึง
            </div>
            {currentRole === 'admin' ? (
              <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                เข้าถึงได้ครบทั้ง 4 โมดูล (ผู้ดูแลระบบ)
              </div>
            ) : (
              renderModuleBadges(
                allowedModules,
                'ยังไม่ได้รับสิทธิ์เข้าถึงโมดูลใด — กรุณาติดต่อ Admin เพื่อเปิดใช้งานโมดูล'
              )
            )}
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              ขอบเขตพื้นที่ตรวจเช็กถังดับเพลิง (อาคาร / ชั้น)
            </div>
            {!allowedModules.includes('extinguishers') ? (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                ไม่ได้เปิดสิทธิ์เข้าถึงโมดูล 2 (เครื่องดับเพลิง)
              </div>
            ) : currentRole === 'admin' || currentRole === 'supervisor' ? (
              <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                ตรวจเช็กและกำกับดูแลได้ทุกอาคาร · ทุกชั้น
              </div>
            ) : currentRole === 'viewer' ? (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                สิทธิ์ผู้ดูรายงานอย่างเดียว (ไม่สามารถบันทึกผลตรวจ)
              </div>
            ) : (
              renderZoneBadges(
                myZones,
                'ยังไม่ได้รับมอบหมายอาคารและชั้น — กรุณาติดต่อ Admin เพื่อกำหนดพื้นที่รับผิดชอบ'
              )
            )}
          </div>
        </div>
      </section>

      {/* Admin Only: Registered Users Management */}
      {isAdmin && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-accent shrink-0" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  รายชื่อผู้ใช้งานที่ลงทะเบียนในระบบ ({staffList.length} บัญชี)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  กำหนดระดับสิทธิ์ โมดูลที่เข้าถึงได้ สถานะบัญชี และพื้นที่อาคาร/ชั้นที่เจ้าหน้าที่แต่ละคนรับผิดชอบตรวจถังดับเพลิง
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {staffList.some((m) => (m.status || 'active') === 'suspended') && (
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-1 rounded-lg whitespace-nowrap">
                  รออนุมัติ / ระงับสิทธิ์{' '}
                  {staffList.filter((m) => (m.status || 'active') === 'suspended').length}{' '}
                  บัญชี
                </span>
              )}
              {onRefreshStaffDirectory && (
                <button
                  type="button"
                  disabled={refreshingStaff}
                  onClick={() => void onRefreshStaffDirectory()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingStaff ? 'animate-spin' : ''}`} />
                  {refreshingStaff ? 'กำลังโหลด...' : 'รีเฟรชรายชื่อ'}
                </button>
              )}
            </div>
          </div>

          {staffDirectoryError && (
            <div
              role="alert"
              className="mx-6 mt-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{staffDirectoryError}</span>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">ชื่อผู้ใช้งาน / อีเมล</th>
                  <th className="py-3 px-4">กลุ่มงาน / แผนก</th>
                  <th className="py-3 px-4">ระดับสิทธิ์</th>
                  <th className="py-3 px-4">โมดูลที่เข้าถึงได้</th>
                  <th className="py-3 px-4">พื้นที่ตรวจถังดับเพลิง (อาคาร / ชั้น)</th>
                  <th className="py-3 px-4">สถานะบัญชี</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {staffList.map((member) => {
                  const isSelf = member.uid === currentUid;
                  const memberStatus: AccountStatus = member.status || 'active';
                  const memberZones = normalizeExtinguisherZones(
                    member.assignedExtinguisherZones
                  );
                  const memberModules = getEffectiveAllowedModules(
                    member.role,
                    member.allowedModules
                  );
                  const canEditMemberModules = !isSelf && member.role !== 'admin';
                  const hasExtAccess = memberModules.includes('extinguishers');
                  return (
                    <tr
                      key={member.uid}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {member.displayName}{' '}
                          {isSelf && <span className="text-xs text-accent">(คุณ)</span>}
                        </div>
                        <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                          {maskEmail(formatAccountIdentifier(member.email), privacyMode)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {member.department}
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          disabled={actionBusy || isSelf}
                          value={member.role}
                          onChange={(e) =>
                            void onUpdateStaffRoleAndStatus(
                              member.uid,
                              e.target.value as StaffRole,
                              memberStatus,
                              member.displayName,
                              member.department
                            )
                          }
                          className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg disabled:opacity-60"
                        >
                          {ALL_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_META[r].label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4">
                        {!canEditMemberModules ? (
                          <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap">
                            ทุกโมดูล (ผู้ดูแลระบบ)
                          </span>
                        ) : (
                          <div className="space-y-1.5 min-w-[210px]">
                            <div className="flex flex-wrap gap-1.5">
                              {ALL_MODULES.map((mId) => {
                                const enabled = memberModules.includes(mId);
                                return (
                                  <button
                                    key={mId}
                                    type="button"
                                    disabled={actionBusy}
                                    onClick={() => handleToggleMemberModule(member, mId)}
                                    title={
                                      enabled
                                        ? `คลิกเพื่อปิดสิทธิ์ ${MODULE_META[mId].label}`
                                        : `คลิกเพื่อเปิดสิทธิ์ ${MODULE_META[mId].label}`
                                    }
                                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap disabled:opacity-50 ${
                                      enabled
                                        ? 'bg-accent-soft border-accent text-accent'
                                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:border-slate-400'
                                    }`}
                                  >
                                    {enabled ? (
                                      <Check className="w-3 h-3 shrink-0" />
                                    ) : (
                                      <Minus className="w-3 h-3 shrink-0" />
                                    )}
                                    {MODULE_META[mId].shortLabel}
                                  </button>
                                );
                              })}
                            </div>
                            {memberModules.length === 0 && (
                              <div className="text-[11px] text-amber-700 dark:text-amber-400">
                                ยังไม่ได้เปิดโมดูลใดให้ผู้ใช้นี้
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {member.role === 'admin' || member.role === 'supervisor' ? (
                          <span
                            className={`text-xs font-medium ${
                              hasExtAccess
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {hasExtAccess ? 'ทุกอาคาร · ทุกชั้น' : 'ปิดโมดูลถังดับเพลิง'}
                          </span>
                        ) : member.role === 'viewer' ? (
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            {hasExtAccess ? 'ดูรายงานอย่างเดียว' : 'ปิดโมดูลถังดับเพลิง'}
                          </span>
                        ) : (
                          <div className={`space-y-1.5 ${hasExtAccess ? '' : 'opacity-60'}`}>
                            {!hasExtAccess && (
                              <div className="text-[11px] text-amber-700 dark:text-amber-400">
                                ปิดสิทธิ์โมดูลถังดับเพลิงอยู่
                              </div>
                            )}
                            {renderZoneBadges(memberZones, 'ยังไม่กำหนดอาคาร/ชั้น')}
                            <div>
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => openStaffZonesModal(member)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline disabled:opacity-50"
                              >
                                <Building2 className="w-3.5 h-3.5" />
                                กำหนดอาคาร/ชั้น ({memberZones.length})
                              </button>
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <span
                            className={`text-xs font-semibold ${
                              memberStatus === 'active'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {memberStatus === 'active'
                              ? 'ใช้งานปกติ'
                              : 'รออนุมัติ / ระงับ'}
                          </span>
                          {!isSelf && (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() =>
                                void onUpdateStaffRoleAndStatus(
                                  member.uid,
                                  member.role,
                                  memberStatus === 'active' ? 'suspended' : 'active',
                                  member.displayName,
                                  member.department
                                )
                              }
                              className="text-xs font-medium text-accent hover:underline disabled:opacity-50"
                            >
                              {memberStatus === 'active'
                                ? 'ระงับบัญชี'
                                : 'อนุมัติ / เปิดใช้งาน'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Admin Only: Pre-Assign Roles & Zones by Email */}
      {isAdmin && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-accent shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                กำหนดสิทธิ์ล่วงหน้าตามชื่อผู้ใช้หรืออีเมล (ก่อนเข้าสู่ระบบครั้งแรก)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                เพิ่มอีเมลหรือชื่อผู้ใช้ของเจ้าหน้าที่ตรวจถังดับเพลิง พร้อมเลือกอาคารและชั้นที่รับผิดชอบได้ล่วงหน้าทันที
              </p>
            </div>
          </div>

          <form onSubmit={handleAddInvite} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ชื่อผู้ใช้ หรือ อีเมล *
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="somchai01 หรือ name@gmail.com"
                  className={inputClass}
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ชื่อ-นามสกุล *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.inspectorName}
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="เช่น นายสมชาย วิศวกรรม"
                  className={inputClass}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ตำแหน่ง / แผนก
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.department}
                  value={inviteDept}
                  onChange={(e) => setInviteDept(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  กำหนดสิทธิ์ *
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as StaffRole)}
                  className={inputClass}
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].shortLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="w-full px-4 py-2 text-sm font-medium rounded-lg btn-accent disabled:opacity-50 whitespace-nowrap"
                >
                  บันทึกสิทธิ์
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  เลือกโมดูลที่อนุญาตให้เข้าถึง:
                </span>
                {inviteRole !== 'admin' && (
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setInviteModules([...ALL_MODULES])}
                      className="text-accent hover:underline"
                    >
                      เลือกทั้งหมด
                    </button>
                    <span className="text-slate-300 dark:text-slate-600">|</span>
                    <button
                      type="button"
                      onClick={() => setInviteModules([])}
                      className="text-slate-500 dark:text-slate-400 hover:underline"
                    >
                      ล้างทั้งหมด
                    </button>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {ALL_MODULES.map((mId) => {
                  const checked = inviteRole === 'admin' || inviteModules.includes(mId);
                  return (
                    <label
                      key={mId}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-accent-soft border-accent text-accent font-medium'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      } ${inviteRole === 'admin' ? 'opacity-80 cursor-not-allowed' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={inviteRole === 'admin'}
                        onChange={() => handleToggleInviteModule(mId)}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-accent"
                      />
                      <span>{MODULE_META[mId].label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {inviteRole === 'inspector' && inviteModules.includes('extinguishers') && (
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    พื้นที่ตรวจถังดับเพลิงที่จะมอบหมายล่วงหน้า:
                  </div>
                  {renderZoneBadges(
                    inviteZones,
                    'ยังไม่ได้เลือกอาคาร/ชั้น (กำหนดภายหลังได้หลังเจ้าหน้าที่ล็อกอิน)'
                  )}
                </div>
                <button
                  type="button"
                  onClick={openInviteZonesModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Building2 className="w-3.5 h-3.5 text-accent" />
                  เลือกอาคาร / ชั้น ({inviteZones.length})
                </button>
              </div>
            )}
          </form>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                รายการกำหนดสิทธิ์ล่วงหน้า ({roleInvites.length} รายการ)
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                หากบัญชีที่ระบุเคยลงทะเบียนไว้แล้ว ระบบจะอนุมัติและอัปเดตสิทธิ์ในตารางด้านบนให้ทันที
              </span>
            </div>

            {roleInvites.length === 0 ? (
              <div className="py-4 px-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
                ยังไม่มีรายการกำหนดสิทธิ์ล่วงหน้า
              </div>
            ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-4">อีเมลที่กำหนดสิทธิ์ล่วงหน้า</th>
                    <th className="py-2 px-4">ชื่อ-นามสกุล</th>
                    <th className="py-2 px-4">สิทธิ์ที่จะได้รับ</th>
                    <th className="py-2 px-4">โมดูลที่เข้าถึงได้</th>
                    <th className="py-2 px-4">พื้นที่ตรวจถังดับเพลิง</th>
                    <th className="py-2 pl-4 text-right">ลบ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {roleInvites.map((inv) => {
                    const invZones = normalizeExtinguisherZones(inv.assignedExtinguisherZones);
                    const invModules = getEffectiveAllowedModules(inv.role, inv.allowedModules);
                    return (
                      <tr key={inv.id}>
                        <td className="py-2.5 pr-4 font-mono-num text-slate-900 dark:text-slate-100">
                          {maskEmail(formatAccountIdentifier(inv.email), privacyMode)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                          {inv.displayName}
                        </td>
                        <td className="py-2.5 px-4 font-semibold">
                          <span className={ROLE_META[inv.role].textColor}>
                            {ROLE_META[inv.role].shortLabel}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          {inv.role === 'admin' ? (
                            <span className="text-emerald-700 dark:text-emerald-400">
                              ทุกโมดูล
                            </span>
                          ) : (
                            renderModuleBadges(invModules, 'ยังไม่เปิดโมดูลใด')
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          {!invModules.includes('extinguishers') ? (
                            <span className="text-slate-400">-</span>
                          ) : inv.role === 'admin' || inv.role === 'supervisor' ? (
                            <span className="text-emerald-700 dark:text-emerald-400">
                              ทุกอาคาร · ทุกชั้น
                            </span>
                          ) : inv.role === 'viewer' ? (
                            <span className="text-slate-400">-</span>
                          ) : (
                            renderZoneBadges(invZones, 'ยังไม่กำหนด')
                          )}
                        </td>
                        <td className="py-2.5 pl-4 text-right">
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void onDeleteRoleInvite(inv.id)}
                            className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            ลบ
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </div>
        </section>
      )}

      {/* Role Permission Matrix Table (Visible to all roles for transparency) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-accent shrink-0" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              ตารางเปรียบเทียบสิทธิ์การใช้งานแต่ละระดับ (Permission Matrix)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              สิทธิ์ทุกข้อและขอบเขตอาคาร/ชั้นตรวจถังดับเพลิง ถูกบังคับใช้ทั้งบนหน้าจอและในกฎความปลอดภัยฐานข้อมูล Firebase
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4">ขอบเขตการใช้งาน</th>
                {ALL_ROLES.map((r) => (
                  <th key={r} className="py-3 px-4 text-center whitespace-nowrap">
                    {ROLE_META[r].shortLabel}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {PERMISSION_MATRIX_ROWS.map((row) => (
                <tr key={row.key}>
                  <td className="py-3 px-4 text-slate-800 dark:text-slate-200">
                    {row.capability}
                  </td>
                  {ALL_ROLES.map((r) => {
                    const allowed = getRolePermissions(r)[row.key];
                    return (
                      <td key={r} className="py-3 px-4 text-center">
                        {allowed ? (
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mx-auto" />
                        ) : (
                          <Minus className="w-4 h-4 text-slate-300 dark:text-slate-600 mx-auto" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Extinguisher Building & Floor Zone Picker Modal */}
      {zoneModalTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  กำหนดอาคารและชั้นตรวจถังดับเพลิง
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {zoneModalTarget.mode === 'staff'
                    ? `เจ้าหน้าที่: ${zoneModalTarget.member.displayName} (${maskEmail(
                        formatAccountIdentifier(zoneModalTarget.member.email),
                        privacyMode
                      )})`
                    : `สำหรับคำเชิญล่วงหน้า: ${
                        inviteName || inviteEmail || 'เจ้าหน้าที่ตรวจเช็ก'
                      }`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoneModalTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Global All-Buildings Toggle */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    อนุญาตตรวจเช็กทุกอาคาร / ทุกชั้น
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    เลือกตัวเลือกนี้หากต้องการให้เจ้าหน้าที่คนนี้ตรวจถังดับเพลิงได้ทั้งโรงพยาบาล
                  </div>
                </div>
                <button
                  type="button"
                  onClick={toggleAllZones}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    draftZones.includes(ALL_EXTINGUISHER_ZONES_KEY)
                      ? 'btn-accent'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {draftZones.includes(ALL_EXTINGUISHER_ZONES_KEY)
                    ? 'เลือกแล้ว (ทุกอาคาร)'
                    : 'เลือกทุกอาคาร'}
                </button>
              </div>

              {/* Building + Floor Checklists */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    เลือกตามอาคารและชั้นที่มีถังดับเพลิงติดตั้งอยู่ ({buildingFloorGroups.length} อาคาร)
                  </span>
                  {draftZones.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDraftZones([])}
                      className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                    >
                      ล้างที่เลือกทั้งหมด
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {buildingFloorGroups.map((grp) => {
                    const isGlobal = draftZones.includes(ALL_EXTINGUISHER_ZONES_KEY);
                    const allFloorsKey = makeExtinguisherZoneKey(grp.building, '*');
                    const isBuildingAll = isGlobal || draftZones.includes(allFloorsKey);
                    const bCount = zoneCounts.get(allFloorsKey) || 0;

                    return (
                      <div
                        key={grp.building}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isBuildingAll}
                              disabled={isGlobal}
                              onChange={() =>
                                toggleBuildingAllFloors(grp.building, grp.floors)
                              }
                              className="w-4 h-4 rounded border-slate-300 text-accent"
                            />
                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {grp.building}
                            </span>
                            <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                              ({bCount} ถัง)
                            </span>
                          </label>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {isBuildingAll ? 'รับผิดชอบทุกชั้นในอาคารนี้' : 'เลือกเฉพาะชั้นด้านล่าง'}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2 pl-6">
                          {grp.floors.map((fl) => {
                            const floorKey = makeExtinguisherZoneKey(grp.building, fl);
                            const checked =
                              isBuildingAll || draftZones.includes(floorKey);
                            const fCount = zoneCounts.get(floorKey) || 0;
                            return (
                              <label
                                key={floorKey}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-accent-soft border-accent text-accent font-medium'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={isGlobal}
                                  onChange={() =>
                                    toggleSpecificFloor(grp.building, fl, grp.floors)
                                  }
                                  className="w-3.5 h-3.5 rounded border-slate-300 text-accent"
                                />
                                <span>{fl}</span>
                                <span className="font-mono-num opacity-70">({fCount})</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Custom Building/Floor Manual Entry */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  เพิ่มอาคาร / ชั้นเพิ่มเติม (กรณีเตรียมพื้นที่ล่วงหน้า)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-6">
                    <input
                      type="text"
                      list="zone-building-presets"
                      value={customBuilding}
                      onChange={(e) => setCustomBuilding(e.target.value)}
                      placeholder="ชื่ออาคาร เช่น อาคาร 9"
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                    <datalist id="zone-building-presets">
                      {buildingFloorGroups.map((g) => (
                        <option key={g.building} value={g.building} />
                      ))}
                    </datalist>
                  </div>
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      list="zone-floor-presets"
                      value={customFloor}
                      onChange={(e) => setCustomFloor(e.target.value)}
                      placeholder="ชั้น 1 หรือ * (ทุกชั้น)"
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                    <datalist id="zone-floor-presets">
                      <option value="*">ทุกชั้นในอาคาร</option>
                      {EXTINGUISHER_FLOOR_PRESETS.map((fl) => (
                        <option key={fl} value={fl} />
                      ))}
                    </datalist>
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddCustomZone}
                      className="w-full inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      เพิ่ม
                    </button>
                  </div>
                </div>

                {extraCustomZones.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {extraCustomZones.map((key) => {
                      const parsed = parseExtinguisherZoneKey(key);
                      return (
                        <span
                          key={key}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md bg-accent-soft text-accent"
                        >
                          <span>
                            {parsed.building} · {parsed.isAllFloors ? 'ทุกชั้น' : parsed.floor}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftZones((prev) => prev.filter((k) => k !== key))
                            }
                            aria-label="ลบพื้นที่นี้"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/40">
              <div className="text-xs text-slate-600 dark:text-slate-400">
                เลือกไว้ <span className="font-mono-num font-semibold">{draftZones.length}</span> รายการ
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setZoneModalTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleSaveZonesModal}
                  className="px-4 py-2 text-xs font-medium rounded-lg btn-accent disabled:opacity-50"
                >
                  {actionBusy ? 'กำลังบันทึก...' : 'บันทึกพื้นที่รับผิดชอบ'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
