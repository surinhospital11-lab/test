import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  CloudUpload,
  Download,
  Droplets,
  History,
  LayoutDashboard,
  Pencil,
  Phone,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  DUTY_SHIFT_META,
  ELECTRICAL_TECH_PRESETS,
  SHIFT_REPORT_STATUS_META,
  UTILITY_TECH_PRESETS,
} from '../data/electricalDuty';
import { RolePermissions } from '../data/roles';
import { formatThaiDateTimeNow } from '../data/surinGenerators';
import {
  NewElectricalShiftReportPayload,
  UpsertElectricalShiftPayload,
} from '../hooks/useElectricalDutySystem';
import {
  DutyShiftType,
  ElectricalCheckResult,
  ElectricalShiftEntry,
  ElectricalShiftReport,
  FIELD_LIMITS_ELECTRICAL,
  ShiftReportStatus,
} from '../types/electricalDuty';
import { escapeCsvCell } from '../types/generator';
import { maskPhone } from '../utils/displaySettings';

export type ElectricalDutySubTab = 'overview' | 'roster' | 'report' | 'history';

interface ElectricalDutyModuleViewProps {
  activeTab: ElectricalDutySubTab;
  onChangeTab: (tab: ElectricalDutySubTab) => void;
  shifts: ElectricalShiftEntry[];
  reports: ElectricalShiftReport[];
  permissions: RolePermissions;
  defaultStaffName: string;
  privacyMode?: boolean;
  needsCloudSeed: boolean;
  actionBusy: boolean;
  onSeedCloud: () => Promise<boolean>;
  onUpsertShift: (payload: UpsertElectricalShiftPayload) => Promise<boolean>;
  onDeleteShift: (shiftId: string) => Promise<boolean>;
  onSubmitReport: (payload: NewElectricalShiftReportPayload) => Promise<boolean>;
  onAcknowledgeReport: (
    reportId: string,
    supervisorName: string
  ) => Promise<boolean>;
  onDeleteReport: (reportId: string) => Promise<boolean>;
}

const SUB_TABS: {
  id: ElectricalDutySubTab;
  label: string;
  icon: typeof LayoutDashboard;
  requiresInspect?: boolean;
}[] = [
  { id: 'overview', label: 'ภาพรวมช่างเวร', icon: LayoutDashboard },
  { id: 'roster', label: 'ตารางเวรช่าง (ไฟฟ้า/สาธารณูปโภค)', icon: CalendarDays },
  {
    id: 'report',
    label: 'เขียนรายงานช่างเวร',
    icon: ClipboardCheck,
    requiresInspect: true,
  },
  { id: 'history', label: 'ประวัติรายงานเวร', icon: History },
];

const THAI_WEEKDAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

function formatThaiDayShort(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d);
  return THAI_WEEKDAYS[dt.getDay()] || '';
}

function getMonthDays(monthStr: string): string[] {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return [];
  const totalDays = new Date(y, m, 0).getDate();
  const list: string[] = [];
  for (let d = 1; d <= totalDays; d++) {
    list.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return list;
}

export const ElectricalDutyModuleView: React.FC<
  ElectricalDutyModuleViewProps
> = ({
  activeTab,
  onChangeTab,
  shifts,
  reports,
  permissions,
  defaultStaffName,
  privacyMode = false,
  needsCloudSeed,
  actionBusy,
  onSeedCloud,
  onUpsertShift,
  onDeleteShift,
  onSubmitReport,
  onAcknowledgeReport,
  onDeleteReport,
}) => {
  const nowDefaults = useMemo(() => formatThaiDateTimeNow(), []);
  const todayIso = nowDefaults.date;

  // Roster filters
  const [selectedMonth, setSelectedMonth] = useState(todayIso.slice(0, 7));
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterShowAssignedOnly, setRosterShowAssignedOnly] = useState(false);

  // Shift assignment modal (2 positions per shift: Electrical + Utility)
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [mShiftDate, setMShiftDate] = useState(todayIso);
  const [mShiftType, setMShiftType] = useState<DutyShiftType>('morning');
  const [mTechName, setMTechName] = useState('');
  const [mTechPhone, setMTechPhone] = useState('');
  const [mUtilityName, setMUtilityName] = useState('');
  const [mUtilityPhone, setMUtilityPhone] = useState('');
  const [mZone, setMZone] = useState(
    'ไฟฟ้าหลัก ตู้ MDB ไฟสำรอง และสาธารณูปโภค (ประปา/แอร์/ออกซิเจน)'
  );
  const [mNotes, setMNotes] = useState('');
  const [deletingShift, setDeletingShift] =
    useState<ElectricalShiftEntry | null>(null);

  // Shift report form state
  const [reportDate, setReportDate] = useState(todayIso);
  const [reportTime, setReportTime] = useState(nowDefaults.time);
  const [reportShift, setReportShift] = useState<DutyShiftType>('morning');
  const [technicianName, setTechnicianName] = useState(defaultStaffName);
  const [contactInfo, setContactInfo] = useState('');
  const [utilityTechName, setUtilityTechName] = useState('');
  const [utilityTechPhone, setUtilityTechPhone] = useState('');
  const [mainPowerCheck, setMainPowerCheck] =
    useState<ElectricalCheckResult>('normal');
  const [backupPowerCheck, setBackupPowerCheck] =
    useState<ElectricalCheckResult>('normal');
  const [lightingCheck, setLightingCheck] =
    useState<ElectricalCheckResult>('normal');
  const [utilitySystemCheck, setUtilitySystemCheck] =
    useState<ElectricalCheckResult>('normal');
  const [voltageReading, setVoltageReading] = useState('380 / 220 V');
  const [workSummary, setWorkSummary] = useState('');
  const [handoverNote, setHandoverNote] = useState('');
  const [nextShiftReceiver, setNextShiftReceiver] = useState('');
  const [shiftStatus, setShiftStatus] = useState<ShiftReportStatus>('normal');

  // Report history filters & delete modal
  const [filterShiftType, setFilterShiftType] = useState<'all' | DutyShiftType>(
    'all'
  );
  const [filterStatus, setFilterStatus] = useState<'all' | ShiftReportStatus>(
    'all'
  );
  const [deletingReportId, setDeletingReportId] = useState<string | null>(null);

  const visibleTabs = useMemo(
    () =>
      SUB_TABS.filter((tab) => !tab.requiresInspect || permissions.canInspect),
    [permissions.canInspect]
  );

  // Lookup map: `${shiftDate}|${shiftType}` -> ElectricalShiftEntry
  const shiftLookup = useMemo(() => {
    const map = new Map<string, ElectricalShiftEntry>();
    for (const s of shifts) {
      map.set(`${s.shiftDate}|${s.shiftType}`, s);
    }
    return map;
  }, [shifts]);

  const todayShifts = useMemo(
    () => ({
      morning: shiftLookup.get(`${todayIso}|morning`) || null,
      afternoon: shiftLookup.get(`${todayIso}|afternoon`) || null,
      night: shiftLookup.get(`${todayIso}|night`) || null,
    }),
    [shiftLookup, todayIso]
  );

  const summary = useMemo(() => {
    const monthShiftsCount = shifts.filter((s) =>
      s.shiftDate.startsWith(selectedMonth)
    ).length;
    const totalReports = reports.length;
    const attentionReports = reports.filter(
      (r) => r.shiftStatus === 'handover' || r.shiftStatus === 'urgent'
    ).length;
    const pendingAck = reports.filter(
      (r) => r.acknowledgedStatus === 'pending'
    ).length;
    return {
      monthShiftsCount,
      totalReports,
      attentionReports,
      pendingAck,
    };
  }, [shifts, selectedMonth, reports]);

  const monthRosterRows = useMemo(() => {
    const days = getMonthDays(selectedMonth);
    const q = rosterSearch.trim().toLowerCase();

    return days
      .map((dateStr) => {
        const morning = shiftLookup.get(`${dateStr}|morning`) || null;
        const afternoon = shiftLookup.get(`${dateStr}|afternoon`) || null;
        const night = shiftLookup.get(`${dateStr}|night`) || null;
        return { dateStr, morning, afternoon, night };
      })
      .filter((row) => {
        const hasAny = Boolean(row.morning || row.afternoon || row.night);
        if (rosterShowAssignedOnly && !hasAny) return false;
        if (!q) return true;
        return [row.morning, row.afternoon, row.night].some(
          (slot) =>
            slot &&
            (slot.technicianName.toLowerCase().includes(q) ||
              slot.technicianPhone.toLowerCase().includes(q) ||
              (slot.utilityTechName || '').toLowerCase().includes(q) ||
              (slot.utilityTechPhone || '').toLowerCase().includes(q) ||
              slot.zoneResponsibility.toLowerCase().includes(q))
        );
      });
  }, [selectedMonth, shiftLookup, rosterSearch, rosterShowAssignedOnly]);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (filterShiftType !== 'all' && r.shiftType !== filterShiftType) {
        return false;
      }
      if (filterStatus !== 'all' && r.shiftStatus !== filterStatus) {
        return false;
      }
      return true;
    });
  }, [reports, filterShiftType, filterStatus]);

  const openShiftModal = (
    dateStr: string,
    shiftType: DutyShiftType,
    existing?: ElectricalShiftEntry | null
  ) => {
    setMShiftDate(dateStr);
    setMShiftType(shiftType);
    if (existing) {
      setMTechName(existing.technicianName);
      setMTechPhone(existing.technicianPhone);
      setMUtilityName(existing.utilityTechName || '');
      setMUtilityPhone(existing.utilityTechPhone || '');
      setMZone(existing.zoneResponsibility);
      setMNotes(existing.notes);
    } else {
      setMTechName('');
      setMTechPhone('');
      setMUtilityName('');
      setMUtilityPhone('');
      setMZone('ไฟฟ้าหลัก ตู้ MDB ไฟสำรอง และสาธารณูปโภค (ประปา/แอร์/ออกซิเจน)');
      setMNotes('');
    }
    setShiftModalOpen(true);
  };

  const handleSaveShiftModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onUpsertShift({
      shiftDate: mShiftDate,
      shiftType: mShiftType,
      technicianName: mTechName.trim(),
      technicianPhone: mTechPhone.trim(),
      utilityTechName: mUtilityName.trim(),
      utilityTechPhone: mUtilityPhone.trim(),
      zoneResponsibility: mZone.trim(),
      notes: mNotes.trim(),
    });
    if (ok) {
      setShiftModalOpen(false);
    }
  };

  const handlePrefillFromRoster = (dateStr: string, shiftType: DutyShiftType) => {
    const slot = shiftLookup.get(`${dateStr}|${shiftType}`);
    if (slot) {
      setTechnicianName(slot.technicianName);
      setContactInfo(slot.technicianPhone);
      setUtilityTechName(slot.utilityTechName || '');
      setUtilityTechPhone(slot.utilityTechPhone || '');
    }
  };

  const handleSubmitReportForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onSubmitReport({
      reportDate,
      reportTime,
      shiftType: reportShift,
      technicianName: technicianName.trim() || defaultStaffName,
      contactInfo: contactInfo.trim(),
      utilityTechName: utilityTechName.trim(),
      utilityTechPhone: utilityTechPhone.trim(),
      mainPowerCheck,
      backupPowerCheck,
      lightingCheck,
      utilitySystemCheck,
      voltageReading: voltageReading.trim(),
      workSummary: workSummary.trim(),
      handoverNote: handoverNote.trim(),
      nextShiftReceiver: nextShiftReceiver.trim(),
      shiftStatus,
    });
    if (ok) {
      setWorkSummary('');
      setHandoverNote('');
      setNextShiftReceiver('');
      onChangeTab('history');
    }
  };

  const handleExportRosterCsv = () => {
    const headers = [
      'วันที่',
      'วัน',
      'เวรเช้า - ช่างไฟฟ้า',
      'เวรเช้า - ช่างสาธารณูปโภค',
      'ติดต่อเวรเช้า',
      'เวรบ่าย - ช่างไฟฟ้า',
      'เวรบ่าย - ช่างสาธารณูปโภค',
      'ติดต่อเวรบ่าย',
      'เวรดึก - ช่างไฟฟ้า',
      'เวรดึก - ช่างสาธารณูปโภค',
      'ติดต่อเวรดึก',
    ];
    const rows = monthRosterRows.map((r) => [
      r.dateStr,
      formatThaiDayShort(r.dateStr),
      r.morning?.technicianName || '-',
      r.morning?.utilityTechName || '-',
      [r.morning?.technicianPhone, r.morning?.utilityTechPhone].filter(Boolean).join(' / '),
      r.afternoon?.technicianName || '-',
      r.afternoon?.utilityTechName || '-',
      [r.afternoon?.technicianPhone, r.afternoon?.utilityTechPhone].filter(Boolean).join(' / '),
      r.night?.technicianName || '-',
      r.night?.utilityTechName || '-',
      [r.night?.technicianPhone, r.night?.utilityTechPhone].filter(Boolean).join(' / '),
    ]);
    const csv =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
        .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `surin-duty-roster-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportReportsCsv = () => {
    const headers = [
      'วันที่',
      'เวลาส่งเวร',
      'กะเวร',
      'ช่างเวรไฟฟ้า',
      'เบอร์/ว. ไฟฟ้า',
      'ช่างเวรสาธารณูปโภค',
      'เบอร์/ว. สาธารณูปโภค',
      'ไฟฟ้าหลัก/MDB',
      'ไฟสำรอง/UPS',
      'ไฟส่องสว่าง/ฉุกเฉิน',
      'ระบบสาธารณูปโภค',
      'แรงดันไฟฟ้า',
      'สรุปงานในเวร',
      'งานส่งต่อเวรถัดไป',
      'ผู้รับเวรถัดไป',
      'สถานะเวร',
      'การรับทราบ',
      'ผู้รับทราบ',
    ];
    const rows = filteredReports.map((r) => [
      r.reportDate,
      r.reportTime,
      DUTY_SHIFT_META[r.shiftType].label,
      r.technicianName,
      r.contactInfo,
      r.utilityTechName || '',
      r.utilityTechPhone || '',
      r.mainPowerCheck === 'normal' ? 'ปกติ' : 'พบปัญหา',
      r.backupPowerCheck === 'normal' ? 'ปกติ' : 'พบปัญหา',
      r.lightingCheck === 'normal' ? 'ปกติ' : 'พบปัญหา',
      r.utilitySystemCheck === 'abnormal' ? 'พบปัญหา' : 'ปกติ',
      r.voltageReading,
      r.workSummary,
      r.handoverNote,
      r.nextShiftReceiver,
      SHIFT_REPORT_STATUS_META[r.shiftStatus].label,
      r.acknowledgedStatus === 'acknowledged' ? 'รับทราบแล้ว' : 'รอรับทราบ',
      r.acknowledgedBy,
    ]);
    const csv =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
        .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `surin-duty-shift-reports-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderCheckToggle = (
    label: string,
    hint: string,
    value: ElectricalCheckResult,
    onChange: (next: ElectricalCheckResult) => void
  ) => (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
      <div>
        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
          {label}
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">{hint}</div>
      </div>
      <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 shrink-0 self-start sm:self-center">
        <button
          type="button"
          onClick={() => onChange('normal')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            value === 'normal'
              ? 'bg-emerald-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          ปกติ
        </button>
        <button
          type="button"
          onClick={() => onChange('abnormal')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            value === 'abnormal'
              ? 'bg-rose-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          พบปัญหา
        </button>
      </div>
    </div>
  );

  const renderRosterCell = (
    dateStr: string,
    shiftType: DutyShiftType,
    slot: ElectricalShiftEntry | null
  ) => {
    if (!slot) {
      return permissions.canEditSettings ? (
        <button
          type="button"
          onClick={() => openShiftModal(dateStr, shiftType, null)}
          className="text-xs text-slate-400 dark:text-slate-500 hover:text-accent hover:underline no-print"
        >
          + จัดเวร (2 คน)
        </button>
      ) : (
        <span className="text-xs text-slate-300 dark:text-slate-600">—</span>
      );
    }

    return (
      <div className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <div className="text-xs">
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                ไฟฟ้า:
              </span>{' '}
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {slot.technicianName}
              </span>
              {slot.technicianPhone && (
                <span className="ml-1 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                  ({maskPhone(slot.technicianPhone, privacyMode)})
                </span>
              )}
            </div>
            <div className="text-xs">
              <span className="font-semibold text-sky-700 dark:text-sky-400">
                สาธารณูปโภค:
              </span>{' '}
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {slot.utilityTechName || 'ยังไม่ระบุ'}
              </span>
              {slot.utilityTechPhone && (
                <span className="ml-1 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                  ({maskPhone(slot.utilityTechPhone, privacyMode)})
                </span>
              )}
            </div>
          </div>

          {permissions.canEditSettings && (
            <span className="inline-flex items-center gap-1.5 shrink-0 no-print">
              <button
                type="button"
                onClick={() => openShiftModal(dateStr, shiftType, slot)}
                className="text-slate-400 hover:text-accent"
                title="แก้ไขเวร"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setDeletingShift(slot)}
                className="text-slate-400 hover:text-rose-600"
                title="ลบเวร"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation Bar inside Module 3 */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 flex items-center gap-1 overflow-x-auto no-print">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'btn-accent'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
              {tab.id === 'roster' && (
                <span className="font-mono-num opacity-80">
                  ({shifts.length})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Cloud Seed Prompt */}
      {needsCloudSeed && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <CloudUpload className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                ยังไม่มีตารางเวรและรายงานช่างเวรไฟฟ้าในฐานข้อมูล Cloud Firestore
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                กำลังแสดงตารางเวรตัวอย่าง — หัวหน้างานหรือผู้ดูแลระบบสามารถนำเข้าตารางเวรตั้งต้นหรือเริ่มจัดเวรใหม่ได้ทันที
              </p>
            </div>
          </div>
          {permissions.canEditSettings && (
            <button
              type="button"
              onClick={onSeedCloud}
              disabled={actionBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg btn-accent whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              {actionBusy ? 'กำลังสร้าง...' : 'สร้างตารางเวรตั้งต้นลงระบบ'}
            </button>
          )}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                โมดูล 3 · งานช่างเวรไฟฟ้าและสาธารณูปโภค (เวรละ 2 คน) โรงพยาบาลสุรินทร์
              </p>
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
                รายงานช่างเวร (ไฟฟ้า & สาธารณูปโภค) & ตารางเวร
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeTab('roster')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                เปิดตารางเวรช่าง
              </button>
              {permissions.canInspect && (
                <button
                  type="button"
                  onClick={() => onChangeTab('report')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent whitespace-nowrap shrink-0"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  เขียนรายงานช่างเวร
                </button>
              )}
            </div>
          </div>

          {/* Today's Duty Technicians Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-accent" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  ผู้ปฏิบัติหน้าที่ช่างเวรประจำวันนี้ ({todayIso}) — กะละ 2 ตำแหน่ง
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onChangeTab('roster')}
                className="text-xs font-medium text-accent hover:underline self-start sm:self-center"
              >
                เปิดตารางเวรทั้งเดือน →
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(['morning', 'afternoon', 'night'] as DutyShiftType[]).map(
                (shiftKey) => {
                  const meta = DUTY_SHIFT_META[shiftKey];
                  const slot = todayShifts[shiftKey];
                  return (
                    <div
                      key={shiftKey}
                      className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2.5"
                    >
                      <div className={`text-xs font-semibold ${meta.textColor}`}>
                        {meta.label}
                      </div>
                      {slot ? (
                        <div className="space-y-2">
                          <div>
                            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                              <Zap className="w-3 h-3" />
                              ช่างเวรไฟฟ้า
                            </div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {slot.technicianName}
                            </div>
                            {slot.technicianPhone && (
                              <div className="flex items-center gap-1 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                                <Phone className="w-2.5 h-2.5" />
                                <span>{maskPhone(slot.technicianPhone, privacyMode)}</span>
                              </div>
                            )}
                          </div>

                          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80">
                            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                              <Droplets className="w-3 h-3" />
                              ช่างเวรสาธารณูปโภค
                            </div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {slot.utilityTechName || 'ยังไม่ได้ระบุชื่อ'}
                            </div>
                            {slot.utilityTechPhone && (
                              <div className="flex items-center gap-1 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                                <Phone className="w-2.5 h-2.5" />
                                <span>{maskPhone(slot.utilityTechPhone, privacyMode)}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
                            ยังไม่ได้ลงตารางเวร
                          </div>
                          {permissions.canEditSettings && (
                            <button
                              type="button"
                              onClick={() => openShiftModal(todayIso, shiftKey, null)}
                              className="text-xs font-medium text-accent hover:underline"
                            >
                              + เพิ่มช่างเวรวันนี้ (2 คน)
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }
              )}
            </div>
          </section>

          {/* 4-Col KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                กะเวรเดือนนี้ ({selectedMonth})
              </div>
              <div className="text-2xl font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
                {summary.monthShiftsCount}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                กะที่ลงตารางแล้ว
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                รายงานส่งเวรทั้งหมด
              </div>
              <div className="text-2xl font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
                {summary.totalReports}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                บันทึกปฏิบัติงานในเวร
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                มีงานส่งต่อ / เหตุฉุกเฉิน
              </div>
              <div
                className={`text-2xl font-semibold font-mono-num mt-1 ${
                  summary.attentionReports > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {summary.attentionReports}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                ต้องติดตามต่อเนื่อง
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                รอหัวหน้ารับทราบรายงาน
              </div>
              <div className="text-2xl font-semibold font-mono-num text-amber-700 dark:text-amber-400 mt-1">
                {summary.pendingAck}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                รอลงชื่อตรวจรับเวร
              </div>
            </div>
          </div>

          {/* Recent Shift Reports */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                รายงานช่างเวรไฟฟ้าล่าสุด
              </h2>
              <button
                type="button"
                onClick={() => onChangeTab('history')}
                className="text-xs font-medium text-accent hover:underline"
              >
                ดูทั้งหมด →
              </button>
            </div>
            {reports.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                ยังไม่มีรายงานช่างเวรไฟฟ้า
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {reports.slice(0, 5).map((r) => {
                  const shiftMeta = DUTY_SHIFT_META[r.shiftType];
                  const statusMeta = SHIFT_REPORT_STATUS_META[r.shiftStatus];
                  return (
                    <div
                      key={r.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                            {r.reportDate} {r.reportTime}
                          </span>
                          <span className={`text-xs font-semibold ${shiftMeta.textColor}`}>
                            · {shiftMeta.shortLabel}
                          </span>
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            (ไฟฟ้า: {r.technicianName}
                            {r.utilityTechName ? ` · สาธารณูปโภค: ${r.utilityTechName}` : ''})
                          </span>
                          <span className={`text-xs font-semibold ${statusMeta.textColor}`}>
                            · {statusMeta.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                          {r.workSummary}
                        </p>
                      </div>
                      <span className="text-xs shrink-0 text-slate-500 dark:text-slate-400">
                        {r.acknowledgedStatus === 'acknowledged'
                          ? `รับทราบ: ${r.acknowledgedBy}`
                          : 'รอหัวหน้ารับทราบ'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: DUTY SCHEDULE / ROSTER */}
      {activeTab === 'roster' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                ตารางปฏิบัติงานช่างเวรไฟฟ้าและสาธารณูปโภค 24 ชั่วโมง (เวรละ 2 คน · เช้า / บ่าย / ดึก)
              </p>
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
                ตารางเวรช่าง (ไฟฟ้า & สาธารณูปโภค) — เดือน {selectedMonth}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                พิมพ์ตารางเวร
              </button>
              <button
                type="button"
                onClick={handleExportRosterCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                ส่งออก CSV
              </button>
              {permissions.canEditSettings && (
                <button
                  type="button"
                  onClick={() => openShiftModal(todayIso, 'morning', null)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  จัดเวรช่าง (2 คน)
                </button>
              )}
            </div>
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-3 py-1.5 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={rosterSearch}
                    onChange={(e) => setRosterSearch(e.target.value)}
                    placeholder="ค้นหาชื่อช่างเวร..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rosterShowAssignedOnly}
                  onChange={(e) => setRosterShowAssignedOnly(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>แสดงเฉพาะวันที่มีตารางเวร</span>
              </label>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4 whitespace-nowrap">วันที่</th>
                    <th className="py-3 px-4 whitespace-nowrap">
                      เวรเช้า (08:30–16:30)
                    </th>
                    <th className="py-3 px-4 whitespace-nowrap">
                      เวรบ่าย (16:30–00:30)
                    </th>
                    <th className="py-3 px-4 whitespace-nowrap">
                      เวรดึก (00:30–08:30)
                    </th>
                    <th className="py-3 px-4 whitespace-nowrap">
                      ขอบเขตงาน / หมายเหตุ
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                  {monthRosterRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                      >
                        ไม่พบข้อมูลตารางเวรในเดือนที่เลือก
                      </td>
                    </tr>
                  ) : (
                    monthRosterRows.map((row) => {
                      const isToday = row.dateStr === todayIso;
                      const firstNote =
                        row.morning?.notes ||
                        row.afternoon?.notes ||
                        row.night?.notes ||
                        row.morning?.zoneResponsibility ||
                        row.afternoon?.zoneResponsibility ||
                        row.night?.zoneResponsibility ||
                        '';
                      return (
                        <tr
                          key={row.dateStr}
                          className={`transition-colors ${
                            isToday
                              ? 'bg-sky-50/70 dark:bg-sky-950/30'
                              : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 text-xs sm:text-sm">
                              {row.dateStr}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              วัน{formatThaiDayShort(row.dateStr)}
                              {isToday && ' · วันนี้'}
                            </div>
                          </td>
                          <td className="py-3 px-4 min-w-[165px]">
                            {renderRosterCell(row.dateStr, 'morning', row.morning)}
                          </td>
                          <td className="py-3 px-4 min-w-[165px]">
                            {renderRosterCell(
                              row.dateStr,
                              'afternoon',
                              row.afternoon
                            )}
                          </td>
                          <td className="py-3 px-4 min-w-[165px]">
                            {renderRosterCell(row.dateStr, 'night', row.night)}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-xs">
                            {firstNote || '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: WRITE SHIFT REPORT */}
      {activeTab === 'report' && permissions.canInspect && (
        <div className="max-w-3xl space-y-6">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              บันทึกผลการปฏิบัติงานประจำกะ (ช่างเวรไฟฟ้า + ช่างเวรสาธารณูปโภค) และส่งต่อเวรถัดไป
            </p>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
              เขียนรายงานช่างเวรไฟฟ้าและสาธารณูปโภค
            </h1>
          </div>

          <form
            onSubmit={handleSubmitReportForm}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  วันที่ปฏิบัติเวร *
                </label>
                <input
                  type="date"
                  required
                  value={reportDate}
                  onChange={(e) => {
                    setReportDate(e.target.value);
                    handlePrefillFromRoster(e.target.value, reportShift);
                  }}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  เวลาส่งรายงาน *
                </label>
                <input
                  type="time"
                  required
                  value={reportTime}
                  onChange={(e) => setReportTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  กะเวร *
                </label>
                <select
                  value={reportShift}
                  onChange={(e) => {
                    const nextShift = e.target.value as DutyShiftType;
                    setReportShift(nextShift);
                    handlePrefillFromRoster(reportDate, nextShift);
                  }}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  {(Object.keys(DUTY_SHIFT_META) as DutyShiftType[]).map((k) => (
                    <option key={k} value={k}>
                      {DUTY_SHIFT_META[k].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-amber-700 dark:text-amber-400 mb-1">
                  1. ช่างเวรไฟฟ้า *
                </label>
                <input
                  type="text"
                  required
                  list="electrical-tech-presets"
                  maxLength={FIELD_LIMITS_ELECTRICAL.technicianName}
                  value={technicianName}
                  onChange={(e) => setTechnicianName(e.target.value)}
                  placeholder="ชื่อช่างเวรไฟฟ้า"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
                <datalist id="electrical-tech-presets">
                  {ELECTRICAL_TECH_PRESETS.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  เบอร์โทร / ว. ช่างไฟฟ้า
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS_ELECTRICAL.contactInfo}
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  placeholder="เช่น ว.101 / 081-xxx"
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-sky-700 dark:text-sky-400 mb-1">
                  2. ช่างเวรสาธารณูปโภค
                </label>
                <input
                  type="text"
                  list="utility-tech-presets"
                  maxLength={FIELD_LIMITS_ELECTRICAL.technicianName}
                  value={utilityTechName}
                  onChange={(e) => setUtilityTechName(e.target.value)}
                  placeholder="ชื่อช่างเวรสาธารณูปโภค (ประปา/แอร์/ออกซิเจน)"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
                <datalist id="utility-tech-presets">
                  {UTILITY_TECH_PRESETS.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  เบอร์โทร / ว. ช่างสาธารณูปโภค
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS_ELECTRICAL.contactInfo}
                  value={utilityTechPhone}
                  onChange={(e) => setUtilityTechPhone(e.target.value)}
                  placeholder="เช่น ว.201 / 081-xxx"
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  แรงดันไฟฟ้าหลักที่วัดได้
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS_ELECTRICAL.voltageReading}
                  value={voltageReading}
                  onChange={(e) => setVoltageReading(e.target.value)}
                  placeholder="เช่น 380 / 220 V"
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                ตรวจเช็กความพร้อมระบบไฟฟ้าและสาธารณูปโภคประจำเวร
              </h2>
              {renderCheckToggle(
                '1. ระบบไฟฟ้าหลัก / หม้อแปลง / ตู้ MDB',
                'แรงดันปกติ ไม่มีความร้อนผิดปกติ ไม่มีกลิ่นไหม้หรือเบรกเกอร์ทริป',
                mainPowerCheck,
                setMainPowerCheck
              )}
              {renderCheckToggle(
                '2. ระบบไฟสำรอง / ATS / UPS ห้องสำคัญ',
                'ตู้ ATS โหมด Auto และ UPS ห้องผ่าตัด / ICU / ER พร้อมจ่ายไฟ',
                backupPowerCheck,
                setBackupPowerCheck
              )}
              {renderCheckToggle(
                '3. ระบบไฟส่องสว่างอาคารและไฟฉุกเฉิน',
                'โคมไฟทางเดิน ป้ายทางออกฉุกเฉิน และปลั๊กจุดบริการปกติ',
                lightingCheck,
                setLightingCheck
              )}
              {renderCheckToggle(
                '4. ระบบสาธารณูปโภค (ประปา / ปั๊มน้ำ / ก๊าซทางการแพทย์ / แอร์)',
                'ปั๊มน้ำประปา แรงดันน้ำ หอพักน้ำ ออกซิเจนทางการแพทย์ และระบบปรับอากาศปกติ',
                utilitySystemCheck,
                setUtilitySystemCheck
              )}
            </div>

            <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  สรุปการปฏิบัติงาน / งานซ่อมแก้ไข / เหตุการณ์ไฟฟ้าในเวร *
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={FIELD_LIMITS_ELECTRICAL.workSummary}
                  value={workSummary}
                  onChange={(e) => setWorkSummary(e.target.value)}
                  placeholder="ระบุงานที่ได้รับแจ้ง เหตุขัดข้องที่แก้ไขแล้ว หรือการตรวจตราความเรียบร้อยประจำกะ..."
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  งานค้างดำเนินการ / เรื่องส่งต่อเวรถัดไป
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS_ELECTRICAL.handoverNote}
                  value={handoverNote}
                  onChange={(e) => setHandoverNote(e.target.value)}
                  placeholder="ระบุงานที่ต้องติดตามต่อในกะถัดไป หรือจุดเฝ้าระวังพิเศษ..."
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ชื่อผู้รับเวรถัดไป
                  </label>
                  <input
                    type="text"
                    list="electrical-tech-presets"
                    maxLength={FIELD_LIMITS_ELECTRICAL.technicianName}
                    value={nextShiftReceiver}
                    onChange={(e) => setNextShiftReceiver(e.target.value)}
                    placeholder="ระบุชื่อช่างผู้รับมอบเวร"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    สถานะภาพรวมของเวร
                  </label>
                  <select
                    value={shiftStatus}
                    onChange={(e) =>
                      setShiftStatus(e.target.value as ShiftReportStatus)
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="normal">เรียบร้อยปกติ</option>
                    <option value="handover">มีงานส่งต่อเวรถัดไป</option>
                    <option value="urgent">พบเหตุฉุกเฉิน / เร่งด่วน</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => onChangeTab('overview')}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="px-5 py-2 text-sm font-medium rounded-lg btn-accent disabled:opacity-50"
              >
                {actionBusy ? 'กำลังบันทึก...' : 'บันทึกรายงานช่างเวร'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 4: REPORT HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                บันทึกการปฏิบัติงานรับ-ส่งเวรช่างไฟฟ้าย้อนหลังและลงชื่อรับทราบ
              </p>
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
                ประวัติรายงานช่างเวรไฟฟ้า ({filteredReports.length} รายการ)
              </h1>
            </div>
            <button
              type="button"
              onClick={handleExportReportsCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              ส่งออก CSV
            </button>
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
              <select
                value={filterShiftType}
                onChange={(e) =>
                  setFilterShiftType(e.target.value as 'all' | DutyShiftType)
                }
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">ทุกกะเวร</option>
                <option value="morning">เวรเช้า</option>
                <option value="afternoon">เวรบ่าย</option>
                <option value="night">เวรดึก</option>
              </select>

              <select
                value={filterStatus}
                onChange={(e) =>
                  setFilterStatus(e.target.value as 'all' | ShiftReportStatus)
                }
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">ทุกสถานะเวร</option>
                <option value="normal">เรียบร้อยปกติ</option>
                <option value="handover">มีงานส่งต่อเวร</option>
                <option value="urgent">ฉุกเฉิน/เร่งด่วน</option>
              </select>
            </div>

            {filteredReports.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                ยังไม่มีรายงานช่างเวรไฟฟ้าตามเงื่อนไขที่เลือก
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredReports.map((rec) => {
                  const shiftMeta = DUTY_SHIFT_META[rec.shiftType];
                  const statusMeta = SHIFT_REPORT_STATUS_META[rec.shiftStatus];
                  const issues = [
                    rec.mainPowerCheck === 'abnormal' && 'ไฟฟ้าหลัก/MDB',
                    rec.backupPowerCheck === 'abnormal' && 'ไฟสำรอง/UPS',
                    rec.lightingCheck === 'abnormal' && 'ไฟส่องสว่าง/ฉุกเฉิน',
                    rec.utilitySystemCheck === 'abnormal' && 'ระบบสาธารณูปโภค',
                  ].filter(Boolean) as string[];

                  return (
                    <div
                      key={rec.id}
                      className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                        statusMeta.rowHighlight ||
                        'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                            {rec.reportDate} {rec.reportTime}
                          </span>
                          <span className={`text-xs font-semibold ${shiftMeta.textColor}`}>
                            · {shiftMeta.label}
                          </span>
                          <span className={`text-xs font-semibold ${statusMeta.textColor}`}>
                            · {statusMeta.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            ช่างไฟฟ้า: <strong className="font-medium text-slate-700 dark:text-slate-300">{rec.technicianName}</strong>
                            {rec.contactInfo ? ` (${maskPhone(rec.contactInfo, privacyMode)})` : ''}
                          </span>
                          {rec.utilityTechName && (
                            <span>
                              ช่างสาธารณูปโภค: <strong className="font-medium text-slate-700 dark:text-slate-300">{rec.utilityTechName}</strong>
                              {rec.utilityTechPhone ? ` (${maskPhone(rec.utilityTechPhone, privacyMode)})` : ''}
                            </span>
                          )}
                          {rec.voltageReading && (
                            <span className="font-mono-num">
                              แรงดัน: {rec.voltageReading}
                            </span>
                          )}
                          {rec.nextShiftReceiver && (
                            <span>ส่งเวรให้: {rec.nextShiftReceiver}</span>
                          )}
                          {issues.length > 0 && (
                            <span className="text-rose-700 dark:text-rose-400 font-medium">
                              จุดที่พบปัญหา: {issues.join(', ')}
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-slate-700 dark:text-slate-200">
                          <span className="font-semibold">สรุปงานในเวร:</span>{' '}
                          {rec.workSummary}
                        </div>

                        {rec.handoverNote && (
                          <div className="text-xs text-amber-800 dark:text-amber-300">
                            <span className="font-semibold">ส่งต่อเวรถัดไป:</span>{' '}
                            {rec.handoverNote}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        {rec.acknowledgedStatus === 'acknowledged' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            รับทราบแล้ว ({rec.acknowledgedBy})
                          </span>
                        ) : permissions.canAcknowledge ? (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              onAcknowledgeReport(rec.id, defaultStaffName)
                            }
                            className="px-3 py-1.5 text-xs font-medium rounded-lg btn-accent whitespace-nowrap disabled:opacity-50"
                          >
                            ลงชื่อรับทราบผล
                          </button>
                        ) : (
                          <span className="text-xs text-amber-700 dark:text-amber-400">
                            รอหัวหน้ารับทราบ
                          </span>
                        )}

                        {permissions.canDeleteInspections && (
                          <button
                            type="button"
                            onClick={() => setDeletingReportId(rec.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 dark:text-rose-400 hover:underline"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            ลบ
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Assign / Edit Shift Modal */}
      {shiftModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  จัดตารางเวร (ไฟฟ้า & สาธารณูปโภค)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ระบุวันที่ กะเวลา และชื่อช่างเวรทั้ง 2 ตำแหน่งต่อกะ
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShiftModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveShiftModal} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    วันที่ *
                  </label>
                  <input
                    type="date"
                    required
                    value={mShiftDate}
                    onChange={(e) => setMShiftDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    กะเวร *
                  </label>
                  <select
                    value={mShiftType}
                    onChange={(e) =>
                      setMShiftType(e.target.value as DutyShiftType)
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    {(Object.keys(DUTY_SHIFT_META) as DutyShiftType[]).map(
                      (k) => (
                        <option key={k} value={k}>
                          {DUTY_SHIFT_META[k].label}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-amber-700 dark:text-amber-400 mb-1">
                    1. ชื่อช่างเวรไฟฟ้า *
                  </label>
                  <input
                    type="text"
                    required
                    list="electrical-tech-presets"
                    maxLength={FIELD_LIMITS_ELECTRICAL.technicianName}
                    value={mTechName}
                    onChange={(e) => setMTechName(e.target.value)}
                    placeholder="เช่น วิชัย ไฟฟ้า"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    เบอร์โทร / ว. ช่างไฟฟ้า
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS_ELECTRICAL.phone}
                    value={mTechPhone}
                    onChange={(e) => setMTechPhone(e.target.value)}
                    placeholder="เช่น ว.101 / 081-xxx-xxxx"
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-sky-700 dark:text-sky-400 mb-1">
                    2. ชื่อช่างเวรสาธารณูปโภค
                  </label>
                  <input
                    type="text"
                    list="utility-tech-presets"
                    maxLength={FIELD_LIMITS_ELECTRICAL.technicianName}
                    value={mUtilityName}
                    onChange={(e) => setMUtilityName(e.target.value)}
                    placeholder="เช่น ประเสริฐ ประปา"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    เบอร์โทร / ว. ช่างสาธารณูปโภค
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS_ELECTRICAL.phone}
                    value={mUtilityPhone}
                    onChange={(e) => setMUtilityPhone(e.target.value)}
                    placeholder="เช่น ว.201 / 081-xxx-xxxx"
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  พื้นที่รับผิดชอบ
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS_ELECTRICAL.zoneResponsibility}
                  value={mZone}
                  onChange={(e) => setMZone(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  หมายเหตุ
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS_ELECTRICAL.notes}
                  value={mNotes}
                  onChange={(e) => setMNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShiftModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="px-4 py-2 text-sm font-medium rounded-lg btn-accent disabled:opacity-50"
                >
                  {actionBusy ? 'กำลังบันทึก...' : 'บันทึกตารางเวร'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Shift Confirmation */}
      {deletingShift && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-sm w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  ลบเวรจากตาราง?
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  ต้องการลบเวร {DUTY_SHIFT_META[deletingShift.shiftType].shortLabel} วันที่{' '}
                  {deletingShift.shiftDate} ({deletingShift.technicianName}) ใช่หรือไม่?
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingShift(null)}
                disabled={actionBusy}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await onDeleteShift(deletingShift.id);
                  if (ok) setDeletingShift(null);
                }}
                disabled={actionBusy}
                className="px-4 py-2 text-sm font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50"
              >
                {actionBusy ? 'กำลังลบ...' : 'ยืนยันลบ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Shift Report Confirmation */}
      {deletingReportId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-sm w-full p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              ลบรายงานช่างเวรไฟฟ้านี้?
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              รายการรายงานเวรที่เลือกจะถูกลบออกจากระบบอย่างถาวร
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingReportId(null)}
                disabled={actionBusy}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await onDeleteReport(deletingReportId);
                  if (ok) setDeletingReportId(null);
                }}
                disabled={actionBusy}
                className="px-4 py-2 text-sm font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50"
              >
                {actionBusy ? 'กำลังลบ...' : 'ยืนยันลบ'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
