import React, { useState } from 'react';
import {
  Check,
  Minus,
  Save,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ALL_ROLES,
  formatAccountIdentifier,
  getRolePermissions,
  PERMISSION_MATRIX_ROWS,
  ROLE_META,
} from '../data/roles';
import {
  AccountStatus,
  FIELD_LIMITS,
  RoleInvite,
  StaffProfile,
  StaffRole,
} from '../types/generator';

interface UsersPermissionsViewProps {
  currentUid: string;
  currentProfile: StaffProfile;
  currentRole: StaffRole;
  isAdmin: boolean;
  staffList: StaffProfile[];
  roleInvites: RoleInvite[];
  actionBusy: boolean;
  onUpdateOwnProfile: (displayName: string, department: string) => Promise<boolean>;
  onUpdateStaffRoleAndStatus: (
    targetUid: string,
    role: StaffRole,
    status: AccountStatus,
    displayName: string,
    department: string
  ) => Promise<boolean>;
  onUpsertRoleInvite: (
    email: string,
    displayName: string,
    role: StaffRole,
    department: string
  ) => Promise<boolean>;
  onDeleteRoleInvite: (inviteId: string) => Promise<boolean>;
}

export const UsersPermissionsView: React.FC<UsersPermissionsViewProps> = ({
  currentUid,
  currentProfile,
  currentRole,
  isAdmin,
  staffList,
  roleInvites,
  actionBusy,
  onUpdateOwnProfile,
  onUpdateStaffRoleAndStatus,
  onUpsertRoleInvite,
  onDeleteRoleInvite,
}) => {
  const [myName, setMyName] = useState(currentProfile.displayName);
  const [myDept, setMyDept] = useState(currentProfile.department);

  // Pre-assign invite form state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteDept, setInviteDept] = useState('กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์');
  const [inviteRole, setInviteRole] = useState<StaffRole>('inspector');

  const handleSaveMyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myName.trim() || !myDept.trim()) return;
    await onUpdateOwnProfile(myName, myDept);
  };

  const handleAddInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteName.trim()) return;
    const ok = await onUpsertRoleInvite(inviteEmail, inviteName, inviteRole, inviteDept);
    if (ok) {
      setInviteEmail('');
      setInviteName('');
      setInviteRole('inspector');
    }
  };

  const myRoleMeta = ROLE_META[currentRole];
  const inputClass =
    'w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent';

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
                {formatAccountIdentifier(currentProfile.email)}
              </span>{' '}
              · สิทธิ์ปัจจุบัน:{' '}
              <span className={`font-semibold ${myRoleMeta.textColor}`}>{myRoleMeta.label}</span>
            </p>
          </div>
          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            สถานะบัญชี: ใช้งานปกติ
          </span>
        </div>

        <form onSubmit={handleSaveMyProfile} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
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
                  บัญชีที่สมัครใหม่เองโดยยังไม่มีคำเชิญจะรอการอนุมัติก่อนเข้าดูหรือบันทึกข้อมูล — เลือกระดับสิทธิ์แล้วกดอนุมัติได้ทันที
                </p>
              </div>
            </div>
            {staffList.some((m) => (m.status || 'active') === 'suspended') && (
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-1 rounded-lg whitespace-nowrap">
                รออนุมัติ / ระงับสิทธิ์{' '}
                {staffList.filter((m) => (m.status || 'active') === 'suspended').length} บัญชี
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">ชื่อผู้ใช้งาน / อีเมล</th>
                  <th className="py-3 px-4">กลุ่มงาน / แผนก</th>
                  <th className="py-3 px-4">ระดับสิทธิ์</th>
                  <th className="py-3 px-4">สถานะบัญชี</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {staffList.map((member) => {
                  const isSelf = member.uid === currentUid;
                  const memberStatus: AccountStatus = member.status || 'active';
                  return (
                    <tr key={member.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {member.displayName} {isSelf && <span className="text-xs text-accent">(คุณ)</span>}
                        </div>
                        <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                          {formatAccountIdentifier(member.email)}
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
                        <div className="flex items-center gap-3">
                          <span
                            className={`text-xs font-semibold ${
                              memberStatus === 'active'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {memberStatus === 'active' ? 'ใช้งานปกติ' : 'รออนุมัติ / ระงับ'}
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
                              {memberStatus === 'active' ? 'ระงับบัญชี' : 'อนุมัติ / เปิดใช้งาน'}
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

      {/* Admin Only: Pre-Assign Roles by Email */}
      {isAdmin && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-accent shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                กำหนดสิทธิ์ล่วงหน้าตามชื่อผู้ใช้หรืออีเมล (ก่อนเข้าสู่ระบบครั้งแรก)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                เพิ่มอีเมล Google หรือชื่อผู้ใช้ของเจ้าหน้าที่ เพื่อให้ได้รับสิทธิ์ที่กำหนดไว้ทันที (สิทธิ์หัวหน้างาน/ผู้ดูแลระบบสำหรับบัญชีรหัสผ่าน สามารถปรับเพิ่มในตารางด้านบนได้หลังสมัคร)
              </p>
            </div>
          </div>

          <form onSubmit={handleAddInvite} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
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
          </form>

          {roleInvites.length > 0 && (
            <div className="pt-2 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-4">อีเมลที่กำหนดสิทธิ์ล่วงหน้า</th>
                    <th className="py-2 px-4">ชื่อ-นามสกุล</th>
                    <th className="py-2 px-4">สิทธิ์ที่จะได้รับ</th>
                    <th className="py-2 pl-4 text-right">ลบ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {roleInvites.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2.5 pr-4 font-mono-num text-slate-900 dark:text-slate-100">
                        {formatAccountIdentifier(inv.email)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                        {inv.displayName}
                      </td>
                      <td className="py-2.5 px-4 font-semibold">
                        <span className={ROLE_META[inv.role].textColor}>
                          {ROLE_META[inv.role].shortLabel}
                        </span>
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
              สิทธิ์ทุกข้อถูกบังคับใช้ทั้งบนหน้าจอและในกฎความปลอดภัยฐานข้อมูล Firebase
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
                  <td className="py-3 px-4 text-slate-800 dark:text-slate-200">{row.capability}</td>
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
    </div>
  );
};
