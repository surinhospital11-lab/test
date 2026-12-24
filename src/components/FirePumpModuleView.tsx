import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  CloudUpload,
  Download,
  Gauge,
  History,
  LayoutDashboard,
  Pencil,
  Plus,
  Search,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import {
  FIRE_PUMP_BRAND_PRESETS,
  FIRE_PUMP_FREQ_META,
  FIRE_PUMP_STATUS_META,
  FIRE_PUMP_TEST_RUN_META,
  FIRE_PUMP_TYPE_META,
} from '../data/firePumps';
import { RolePermissions } from '../data/roles';
import { formatThaiDateTimeNow } from '../data/surinGenerators';
import {
  NewFirePumpInspectionPayload,
  NewFirePumpPayload,
} from '../hooks/useFirePumpSystem';
import {
  FIELD_LIMITS_FIRE_PUMP,
  FirePump,
  FirePumpCheckResult,
  FirePumpInspectionFrequency,
  FirePumpInspectionRecord,
  FirePumpStatus,
  FirePumpTestRunType,
  FirePumpType,
} from '../types/firePump';
import { escapeCsvCell } from '../types/generator';

export type FirePumpSubTab = 'overview' | 'inspect' | 'registry' | 'history';

interface FirePumpModuleViewProps {
  activeTab: FirePumpSubTab;
  onChangeTab: (tab: FirePumpSubTab) => void;
  firePumps: FirePump[];
  inspections: FirePumpInspectionRecord[];
  permissions: RolePermissions;
  defaultStaffName: string;
  needsCloudSeed: boolean;
  actionBusy: boolean;
  onSeedCloud: () => Promise<boolean>;
  onAddFirePump: (payload: NewFirePumpPayload) => Promise<boolean>;
  onUpdateFirePump: (
    pumpId: string,
    payload: NewFirePumpPayload
  ) => Promise<boolean>;
  onDeleteFirePump: (
    pumpId: string,
    deleteRelatedHistory: boolean
  ) => Promise<boolean>;
  onSubmitInspection: (
    payload: NewFirePumpInspectionPayload
  ) => Promise<boolean>;
  onAcknowledgeInspection: (
    inspectionId: string,
    supervisorName: string
  ) => Promise<boolean>;
  onDeleteInspection: (inspectionId: string) => Promise<boolean>;
}

const SUB_TABS: {
  id: FirePumpSubTab;
  label: string;
  icon: typeof LayoutDashboard;
  requiresInspect?: boolean;
}[] = [
  { id: 'overview', label: 'ภาพรวม Fire Pump', icon: LayoutDashboard },
  {
    id: 'inspect',
    label: 'บันทึกตรวจเช็ก',
    icon: ClipboardCheck,
    requiresInspect: true,
  },
  { id: 'registry', label: 'ทะเบียน Fire Pump', icon: Server },
  { id: 'history', label: 'ประวัติและรับทราบผล', icon: History },
];

export const FirePumpModuleView: React.FC<FirePumpModuleViewProps> = ({
  activeTab,
  onChangeTab,
  firePumps,
  inspections,
  permissions,
  defaultStaffName,
  needsCloudSeed,
  actionBusy,
  onSeedCloud,
  onAddFirePump,
  onUpdateFirePump,
  onDeleteFirePump,
  onSubmitInspection,
  onAcknowledgeInspection,
  onDeleteInspection,
}) => {
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FirePumpStatus>('all');

  // Inspection form state
  const [selectedPumpId, setSelectedPumpId] = useState<string>(
    firePumps[0]?.id || ''
  );
  const [inspectorName, setInspectorName] = useState(defaultStaffName);
  const [inspectionDate, setInspectionDate] = useState(
    formatThaiDateTimeNow().date
  );
  const [inspectionTime, setInspectionTime] = useState(
    formatThaiDateTimeNow().time
  );
  const [frequency, setFrequency] =
    useState<FirePumpInspectionFrequency>('weekly');
  const [testRunType, setTestRunType] =
    useState<FirePumpTestRunType>('no_flow_test');

  const [systemPressurePsi, setSystemPressurePsi] = useState('115');
  const [dieselFuelPercent, setDieselFuelPercent] = useState('90');
  const [batteryVoltageV, setBatteryVoltageV] = useState('26.5');
  const [runningHours, setRunningHours] = useState('');

  const [controllerAutoCheck, setControllerAutoCheck] =
    useState<FirePumpCheckResult>('normal');
  const [suctionDischargeValvesCheck, setSuctionDischargeValvesCheck] =
    useState<FirePumpCheckResult>('normal');
  const [pressureGaugeReliefCheck, setPressureGaugeReliefCheck] =
    useState<FirePumpCheckResult>('normal');
  const [packingLeakSealCheck, setPackingLeakSealCheck] =
    useState<FirePumpCheckResult>('normal');
  const [dieselFuelBatteryCheck, setDieselFuelBatteryCheck] =
    useState<FirePumpCheckResult>('normal');
  const [pumpHouseVentilationCheck, setPumpHouseVentilationCheck] =
    useState<FirePumpCheckResult>('normal');
  const [testRunResultCheck, setTestRunResultCheck] =
    useState<FirePumpCheckResult>('normal');

  const [pumpStatus, setPumpStatus] = useState<FirePumpStatus>('ready');
  const [overallResult, setOverallResult] =
    useState<FirePumpCheckResult>('normal');
  const [issueDetails, setIssueDetails] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');

  // Add / Edit modal state
  const [formModalMode, setFormModalMode] = useState<'add' | 'edit' | null>(
    null
  );
  const [editingPump, setEditingPump] = useState<FirePump | null>(null);
  const [fUnitNumber, setFUnitNumber] = useState('1');
  const [fCode, setFCode] = useState('FP-05');
  const [fName, setFName] = useState('');
  const [fType, setFType] = useState<FirePumpType>('electric');
  const [fBuilding, setFBuilding] = useState('');
  const [fCapacity, setFCapacity] = useState('750 GPM @ 115 PSI');
  const [fBrand, setFBrand] = useState('Peerless');
  const [fSerial, setFSerial] = useState('');
  const [fStatus, setFStatus] = useState<FirePumpStatus>('ready');
  const [fNotes, setFNotes] = useState('');

  // Delete pump confirmation
  const [deletingPump, setDeletingPump] = useState<FirePump | null>(null);
  const [deleteHistoryToo, setDeleteHistoryToo] = useState(false);

  // History filters & delete confirmation
  const [histFilterPumpId, setHistFilterPumpId] = useState<string>('all');
  const [histFilterResult, setHistFilterResult] = useState<
    'all' | 'normal' | 'abnormal'
  >('all');
  const [deletingInspId, setDeletingInspId] = useState<string | null>(null);

  const visibleTabs = useMemo(
    () =>
      SUB_TABS.filter((tab) => !tab.requiresInspect || permissions.canInspect),
    [permissions.canInspect]
  );

  const summary = useMemo(() => {
    const total = firePumps.length;
    const readyCount = firePumps.filter((p) => p.status === 'ready').length;
    const attentionCount = firePumps.filter(
      (p) => p.status === 'needs_attention' || p.status === 'offline'
    ).length;
    const pendingAckCount = inspections.filter(
      (r) => r.acknowledgedStatus === 'pending'
    ).length;
    return { total, readyCount, attentionCount, pendingAckCount };
  }, [firePumps, inspections]);

  const filteredPumps = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return firePumps.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.building.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        FIRE_PUMP_TYPE_META[p.pumpType].label.toLowerCase().includes(q)
      );
    });
  }, [firePumps, searchText, statusFilter]);

  const filteredInspections = useMemo(() => {
    return inspections.filter((rec) => {
      if (histFilterPumpId !== 'all' && rec.pumpId !== histFilterPumpId) {
        return false;
      }
      if (histFilterResult !== 'all' && rec.overallResult !== histFilterResult) {
        return false;
      }
      return true;
    });
  }, [inspections, histFilterPumpId, histFilterResult]);

  const effectiveSelectedPumpId = firePumps.some(
    (p) => p.id === selectedPumpId
  )
    ? selectedPumpId
    : firePumps[0]?.id || '';

  const selectedPumpForInspect = firePumps.find(
    (p) => p.id === effectiveSelectedPumpId
  );

  const startInspectForUnit = (pumpId: string) => {
    if (!permissions.canInspect) return;
    setSelectedPumpId(pumpId);
    const now = formatThaiDateTimeNow();
    setInspectionDate(now.date);
    setInspectionTime(now.time);
    setInspectorName(defaultStaffName);
    setControllerAutoCheck('normal');
    setSuctionDischargeValvesCheck('normal');
    setPressureGaugeReliefCheck('normal');
    setPackingLeakSealCheck('normal');
    setDieselFuelBatteryCheck('normal');
    setPumpHouseVentilationCheck('normal');
    setTestRunResultCheck('normal');
    setPumpStatus('ready');
    setOverallResult('normal');
    setIssueDetails('');
    setCorrectiveAction('');
    onChangeTab('inspect');
  };

  const openAddModal = () => {
    const nextUnit =
      firePumps.reduce((max, p) => Math.max(max, p.unitNumber), 0) + 1;
    setEditingPump(null);
    setFUnitNumber(String(nextUnit));
    setFCode(`FP-${String(nextUnit).padStart(2, '0')}`);
    setFName('');
    setFType('electric');
    setFBuilding('');
    setFCapacity('750 GPM @ 115 PSI');
    setFBrand('Peerless');
    setFSerial('');
    setFStatus('ready');
    setFNotes('');
    setFormModalMode('add');
  };

  const openEditModal = (pump: FirePump) => {
    setEditingPump(pump);
    setFUnitNumber(String(pump.unitNumber));
    setFCode(pump.code);
    setFName(pump.name);
    setFType(pump.pumpType);
    setFBuilding(pump.building);
    setFCapacity(pump.flowCapacity);
    setFBrand(pump.brand);
    setFSerial(pump.serialNumber);
    setFStatus(pump.status);
    setFNotes(pump.notes);
    setFormModalMode('edit');
  };

  const handleSavePumpModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: NewFirePumpPayload = {
      unitNumber: Number(fUnitNumber) || 1,
      code: fCode.trim(),
      name: fName.trim(),
      pumpType: fType,
      building: fBuilding.trim(),
      flowCapacity: fCapacity.trim() || '750 GPM @ 115 PSI',
      brand: fBrand.trim(),
      serialNumber: fSerial.trim(),
      status: fStatus,
      notes: fNotes.trim(),
    };
    const ok =
      formModalMode === 'edit' && editingPump
        ? await onUpdateFirePump(editingPump.id, payload)
        : await onAddFirePump(payload);
    if (ok) {
      setFormModalMode(null);
      setEditingPump(null);
    }
  };

  const handleConfirmDeletePump = async () => {
    if (!deletingPump) return;
    const ok = await onDeleteFirePump(deletingPump.id, deleteHistoryToo);
    if (ok) {
      setDeletingPump(null);
      setDeleteHistoryToo(false);
    }
  };

  const parseOptionalNum = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  };

  const handleInspectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSelectedPumpId) return;
    const hasDefect =
      controllerAutoCheck === 'abnormal' ||
      suctionDischargeValvesCheck === 'abnormal' ||
      pressureGaugeReliefCheck === 'abnormal' ||
      packingLeakSealCheck === 'abnormal' ||
      dieselFuelBatteryCheck === 'abnormal' ||
      pumpHouseVentilationCheck === 'abnormal' ||
      testRunResultCheck === 'abnormal';
    const computedOverall: FirePumpCheckResult =
      overallResult === 'abnormal' || hasDefect ? 'abnormal' : 'normal';

    const isDiesel = selectedPumpForInspect?.pumpType === 'diesel';
    const ok = await onSubmitInspection({
      pumpId: effectiveSelectedPumpId,
      inspectorName: inspectorName.trim() || defaultStaffName,
      inspectionDate,
      inspectionTime,
      inspectionFrequency: frequency,
      testRunType,
      systemPressurePsi: parseOptionalNum(systemPressurePsi),
      dieselFuelPercent: isDiesel ? parseOptionalNum(dieselFuelPercent) : null,
      batteryVoltageV: isDiesel ? parseOptionalNum(batteryVoltageV) : null,
      runningHours: parseOptionalNum(runningHours),
      controllerAutoCheck,
      suctionDischargeValvesCheck,
      pressureGaugeReliefCheck,
      packingLeakSealCheck,
      dieselFuelBatteryCheck,
      pumpHouseVentilationCheck,
      testRunResultCheck,
      pumpStatus,
      overallResult: computedOverall,
      issueDetails: issueDetails.trim(),
      correctiveAction: correctiveAction.trim(),
    });
    if (ok) {
      onChangeTab('history');
    }
  };

  const handleExportHistoryCsv = () => {
    const headers = [
      'วันที่ตรวจ',
      'เวลา',
      'รหัสเครื่อง',
      'ชื่อเครื่องสูบน้ำดับเพลิง',
      'ประเภท',
      'อาคาร/ห้องเครื่อง',
      'รอบตรวจ',
      'การเดินเครื่อง',
      'แรงดันเมน (PSI)',
      'น้ำมันดีเซล (%)',
      'แบตเตอรี่ (V)',
      'ชั่วโมงสะสม',
      'ตู้ควบคุม AUTO',
      'วาล์วดูด-ส่ง',
      'เกจ/วาล์วระบาย',
      'ซีล/รั่วซึม',
      'ดีเซล/แบตเตอรี่',
      'ห้องเครื่อง/บ่อน้ำ',
      'ผลทดสอบเดินเครื่อง',
      'สถานะเครื่อง',
      'ผลตรวจรวม',
      'รายละเอียดปัญหา',
      'การแก้ไข',
      'ผู้ตรวจ',
      'สถานะรับทราบ',
      'ผู้รับทราบ',
    ];
    const rows = filteredInspections.map((r) => [
      r.inspectionDate,
      r.inspectionTime,
      r.pumpCode,
      r.pumpName,
      FIRE_PUMP_TYPE_META[r.pumpType].shortLabel,
      r.building,
      FIRE_PUMP_FREQ_META[r.inspectionFrequency],
      FIRE_PUMP_TEST_RUN_META[r.testRunType],
      r.systemPressurePsi ?? '',
      r.dieselFuelPercent ?? '',
      r.batteryVoltageV ?? '',
      r.runningHours ?? '',
      r.controllerAutoCheck === 'normal' ? 'ปกติ' : 'พบปัญหา',
      r.suctionDischargeValvesCheck === 'normal' ? 'ปกติ' : 'พบปัญหา',
      r.pressureGaugeReliefCheck === 'normal' ? 'ปกติ' : 'พบปัญหา',
      r.packingLeakSealCheck === 'normal' ? 'ปกติ' : 'พบปัญหา',
      r.dieselFuelBatteryCheck === 'normal' ? 'ปกติ' : 'พบปัญหา',
      r.pumpHouseVentilationCheck === 'normal' ? 'ปกติ' : 'พบปัญหา',
      r.testRunResultCheck === 'normal' ? 'ปกติ' : 'พบปัญหา',
      FIRE_PUMP_STATUS_META[r.pumpStatus].label,
      r.overallResult === 'normal' ? 'ผ่านเกณฑ์' : 'พบปัญหา',
      r.issueDetails,
      r.correctiveAction,
      r.inspectorName,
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
    a.download = `surin-fire-pump-inspections-${formatThaiDateTimeNow().date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderCheckToggle = (
    label: string,
    hint: string,
    value: FirePumpCheckResult,
    onChange: (next: FirePumpCheckResult) => void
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

  return (
    <div className="space-y-6">
      {/* Sub-navigation Bar inside Module 4 */}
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
              {tab.id === 'registry' && (
                <span className="font-mono-num opacity-80">
                  ({firePumps.length})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Cloud Seed Prompt */}
      {needsCloudSeed && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <CloudUpload className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                ยังไม่มีข้อมูลระบบ Fire Pump ในฐานข้อมูล Cloud Firestore
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                กำลังแสดงชุดตัวอย่าง 4 เครื่อง — ผู้ดูแลระบบสามารถกดนำเข้าชุดตั้งต้นหรือเพิ่มเครื่องใหม่ได้ทันที
              </p>
            </div>
          </div>
          {permissions.canSeedDatabase && (
            <button
              type="button"
              onClick={onSeedCloud}
              disabled={actionBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg btn-accent whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              {actionBusy ? 'กำลังนำเข้า...' : 'นำเข้าทะเบียน Fire Pump ตั้งต้น (4 เครื่อง)'}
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
                โมดูล 4 · ระบบเครื่องสูบน้ำดับเพลิง (NFPA-25) โรงพยาบาลสุรินทร์
              </p>
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
                ภาพรวมเครื่องสูบน้ำดับเพลิง ({summary.total} เครื่อง)
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {permissions.canManageEquipment && (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มเครื่อง Fire Pump
                </button>
              )}
              {permissions.canInspect && (
                <button
                  type="button"
                  onClick={() => startInspectForUnit(effectiveSelectedPumpId)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent whitespace-nowrap shrink-0"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  บันทึกตรวจเช็ก Fire Pump
                </button>
              )}
            </div>
          </div>

          {/* 4-Col KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Fire Pump ทั้งหมด
              </div>
              <div className="text-2xl font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
                {summary.total}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Electric / Diesel / Jockey
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                พร้อมใช้งาน (AUTO)
              </div>
              <div className="text-2xl font-semibold font-mono-num text-emerald-700 dark:text-emerald-400 mt-1">
                {summary.readyCount}
              </div>
              <div className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                แรงดันและวาล์วปกติ
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                ต้องแก้ไข / ไม่พร้อมใช้
              </div>
              <div
                className={`text-2xl font-semibold font-mono-num mt-1 ${
                  summary.attentionCount > 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {summary.attentionCount}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                ต้องติดตามและซ่อมบำรุง
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                รอหัวหน้ารับทราบผล
              </div>
              <div className="text-2xl font-semibold font-mono-num text-amber-700 dark:text-amber-400 mt-1">
                {summary.pendingAckCount}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                จากประวัติทั้งหมด {inspections.length} ครั้ง
              </div>
            </div>
          </div>

          {/* Search & Quick Table */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="ค้นหารหัส ชื่อปั๊ม อาคาร หรือประเภท..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                />
              </div>
              <div className="flex items-center gap-2 overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'ทั้งหมด' },
                    { id: 'ready', label: 'พร้อมใช้' },
                    { id: 'needs_attention', label: 'ต้องแก้ไข' },
                    { id: 'maintenance', label: 'ซ่อมบำรุง' },
                    { id: 'offline', label: 'ไม่พร้อมใช้' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                      statusFilter === opt.id
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredPumps.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Gauge className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  ไม่พบเครื่องสูบน้ำดับเพลิงที่ตรงกับเงื่อนไข
                </div>
                {permissions.canManageEquipment && (
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    เพิ่มเครื่อง Fire Pump ใหม่
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-4 whitespace-nowrap">รหัส / ชื่อเครื่อง</th>
                      <th className="py-3 px-4 whitespace-nowrap">ประเภท / พิกัด</th>
                      <th className="py-3 px-4 whitespace-nowrap">อาคาร / ห้องเครื่อง</th>
                      <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                      <th className="py-3 px-4 whitespace-nowrap">ตรวจล่าสุด</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">ดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {filteredPumps.map((pump) => {
                      const statusMeta = FIRE_PUMP_STATUS_META[pump.status];
                      const typeMeta = FIRE_PUMP_TYPE_META[pump.pumpType];
                      return (
                        <tr
                          key={pump.id}
                          className={`transition-colors ${
                            statusMeta.rowHighlight ||
                            'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                              {pump.code} · {pump.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              #{String(pump.unitNumber).padStart(2, '0')} · {pump.brand || '-'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className={`text-xs font-semibold ${typeMeta.colorClass}`}>
                              {typeMeta.shortLabel}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num">
                              {pump.flowCapacity || '-'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                            {pump.building}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className={`text-xs font-semibold ${statusMeta.textColor}`}>
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-mono-num text-xs text-slate-700 dark:text-slate-300">
                              {pump.lastCheckedAt || '-'}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {pump.lastInspectorName || '-'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              {permissions.canInspect && (
                                <button
                                  type="button"
                                  onClick={() => startInspectForUnit(pump.id)}
                                  className="text-xs font-medium text-accent hover:underline"
                                >
                                  ตรวจเช็ก
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setHistFilterPumpId(pump.id);
                                  onChangeTab('history');
                                }}
                                className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:underline"
                              >
                                ประวัติ
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: INSPECTION FORM */}
      {activeTab === 'inspect' && permissions.canInspect && (
        <div className="max-w-3xl space-y-6">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              แบบฟอร์มตรวจเช็กมาตรฐานเครื่องสูบน้ำดับเพลิง NFPA-25 (7 รายการหลัก + ค่าแรงดัน)
            </p>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
              บันทึกตรวจเช็ก Fire Pump
            </h1>
          </div>

          {firePumps.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                ยังไม่มี Fire Pump ในทะเบียน กรุณาเพิ่มเครื่องก่อนบันทึกการตรวจเช็ก
              </p>
              {permissions.canManageEquipment && (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg btn-accent"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มเครื่อง Fire Pump
                </button>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleInspectSubmit}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6"
            >
              {/* Unit & Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    เลือกเครื่อง Fire Pump ที่ต้องการตรวจเช็ก *
                  </label>
                  <select
                    value={effectiveSelectedPumpId}
                    onChange={(e) => setSelectedPumpId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  >
                    {firePumps.map((pump) => (
                      <option key={pump.id} value={pump.id}>
                        {pump.code} — {pump.name} ({pump.building})
                      </option>
                    ))}
                  </select>
                  {selectedPumpForInspect && (
                    <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
                      <span>
                        ประเภท: {FIRE_PUMP_TYPE_META[selectedPumpForInspect.pumpType].label}
                      </span>
                      <span className="font-mono-num">
                        พิกัด: {selectedPumpForInspect.flowCapacity}
                      </span>
                      <span>ยี่ห้อ: {selectedPumpForInspect.brand || '-'}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ชื่อเจ้าหน้าที่ผู้ตรวจ *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS_FIRE_PUMP.inspectorName}
                    value={inspectorName}
                    onChange={(e) => setInspectorName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      วันที่ตรวจ *
                    </label>
                    <input
                      type="date"
                      required
                      value={inspectionDate}
                      onChange={(e) => setInspectionDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      เวลา *
                    </label>
                    <input
                      type="time"
                      required
                      value={inspectionTime}
                      onChange={(e) => setInspectionTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    รอบการตรวจเช็ก
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) =>
                      setFrequency(e.target.value as FirePumpInspectionFrequency)
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="daily">ตรวจประจำวัน</option>
                    <option value="weekly">ตรวจเช็กและเดินเครื่องรายสัปดาห์</option>
                    <option value="monthly">ตรวจประจำเดือน</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ลักษณะการทดสอบเดินเครื่อง
                  </label>
                  <select
                    value={testRunType}
                    onChange={(e) =>
                      setTestRunType(e.target.value as FirePumpTestRunType)
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="visual_only">ตรวจสภาพภายนอก (ไม่เดินเครื่อง)</option>
                    <option value="no_flow_test">ทดสอบเดินเครื่อง (No-Flow Test)</option>
                    <option value="flow_test">ทดสอบปล่อยน้ำ (Flow Test)</option>
                  </select>
                </div>
              </div>

              {/* Numeric Telemetry */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    แรงดันท่อเมน (PSI)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step="any"
                    value={systemPressurePsi}
                    onChange={(e) => setSystemPressurePsi(e.target.value)}
                    placeholder="เช่น 115"
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ชั่วโมงสะสม (ชม.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500000}
                    step="any"
                    value={runningHours}
                    onChange={(e) => setRunningHours(e.target.value)}
                    placeholder="เช่น 48.5"
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                {selectedPumpForInspect?.pumpType === 'diesel' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        น้ำมันดีเซล (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        value={dieselFuelPercent}
                        onChange={(e) => setDieselFuelPercent(e.target.value)}
                        placeholder="0–100"
                        className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        แบตเตอรี่ (V)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        step="any"
                        value={batteryVoltageV}
                        onChange={(e) => setBatteryVoltageV(e.target.value)}
                        placeholder="เช่น 26.5"
                        className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* 7 Engineering Checks */}
              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  รายการตรวจสอบ Fire Pump 7 จุด
                </h2>
                {renderCheckToggle(
                  '1. ตู้ควบคุมอัตโนมัติ (Controller Selector AUTO & Alarm)',
                  'สวิตช์เลือกโหมดอยู่ที่ตำแหน่ง AUTO ไฟ Power Normal ติด ไม่มี Alarm ค้าง',
                  controllerAutoCheck,
                  setControllerAutoCheck
                )}
                {renderCheckToggle(
                  '2. วาล์วทางดูด-ทางส่ง (Suction & Discharge Valves)',
                  'ประตูน้ำด้านดูดและด้านส่งเปิดสุด (Full Open) พร้อมล็อกโซ่/สวิตช์สัญญาณเรียบร้อย',
                  suctionDischargeValvesCheck,
                  setSuctionDischargeValvesCheck
                )}
                {renderCheckToggle(
                  '3. เกจวัดแรงดันและวาล์วระบาย (Pressure Gauge & Relief Valve)',
                  'เกจแรงดันท่อเมนและ Pressure Switch อ่านค่าปกติ วาล์วระบายไม่ค้าง',
                  pressureGaugeReliefCheck,
                  setPressureGaugeReliefCheck
                )}
                {renderCheckToggle(
                  '4. ซีลเพลาและรอยรั่วซึม (Packing Gland & Leak Check)',
                  'ไม่มีน้ำรั่วพุ่งหรือน้ำมันหล่อลื่นรั่วซึมบริเวณตัวปั๊มและข้อต่อท่อ',
                  packingLeakSealCheck,
                  setPackingLeakSealCheck
                )}
                {renderCheckToggle(
                  '5. น้ำมันดีเซล แบตเตอรี่ และเครื่องชาร์จ (Fuel / Battery / Charger)',
                  'สำหรับปั๊มดีเซล: น้ำมัน > 75% น้ำกลั่น/ขั้วแบตแน่น เครื่องชาร์จทำงานปกติ (หรือผ่านกรณีปั๊มไฟฟ้า)',
                  dieselFuelBatteryCheck,
                  setDieselFuelBatteryCheck
                )}
                {renderCheckToggle(
                  '6. สภาพห้องเครื่องสูบน้ำ แสงสว่าง และบ่อน้ำสำรอง',
                  'ห้องสะอาดไม่มีสิ่งกีดขวาง พัดลมระบายอากาศและระดับน้ำในบ่อสำรองเพียงพอ',
                  pumpHouseVentilationCheck,
                  setPumpHouseVentilationCheck
                )}
                {renderCheckToggle(
                  '7. ผลการทดสอบเดินเครื่อง (Test Run / Cut-in Cut-out)',
                  'มอเตอร์หรือเครื่องยนต์เดินเรียบ เสียงและการสั่นสะเทือนปกติ แรงดันขึ้นตามเกณฑ์',
                  testRunResultCheck,
                  setTestRunResultCheck
                )}
              </div>

              {/* Status & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    สถานะ Fire Pump หลังการตรวจ
                  </label>
                  <select
                    value={pumpStatus}
                    onChange={(e) =>
                      setPumpStatus(e.target.value as FirePumpStatus)
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="ready">พร้อมใช้งาน (AUTO)</option>
                    <option value="needs_attention">ต้องเฝ้าระวัง / แก้ไข</option>
                    <option value="maintenance">ซ่อมบำรุง</option>
                    <option value="offline">ไม่พร้อมใช้งาน / ปิดระบบ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    สรุปผลตรวจรวม
                  </label>
                  <select
                    value={overallResult}
                    onChange={(e) =>
                      setOverallResult(e.target.value as FirePumpCheckResult)
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="normal">ผ่านเกณฑ์ปกติ</option>
                    <option value="abnormal">พบข้อบกพร่อง / ต้องแก้ไข</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    รายละเอียดปัญหาที่พบ (ถ้ามี)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={FIELD_LIMITS_FIRE_PUMP.issueDetails}
                    value={issueDetails}
                    onChange={(e) => setIssueDetails(e.target.value)}
                    placeholder="เช่น ซีลเพลาซึม, แรงดันแบตต่ำ, หรือ Jockey ตัดต่อถี่ผิดปกติ"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    การแก้ไขเบื้องต้น / แผนดำเนินการ
                  </label>
                  <textarea
                    rows={2}
                    maxLength={FIELD_LIMITS_FIRE_PUMP.correctiveAction}
                    value={correctiveAction}
                    onChange={(e) => setCorrectiveAction(e.target.value)}
                    placeholder="เช่น ขันปะเก็นเพลา, ตรวจเช็ก Pressure Tank หรือแจ้งผู้รับเหมาบำรุงรักษา"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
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
                  {actionBusy ? 'กำลังบันทึก...' : 'บันทึกผลการตรวจ Fire Pump'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB 3: REGISTRY (ADD / EDIT / DELETE) */}
      {activeTab === 'registry' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                จัดการทะเบียนเครื่องสูบน้ำดับเพลิงทุกอาคาร (เพิ่ม แก้ไข และลบรายการ)
              </p>
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
                ทะเบียน Fire Pump ({firePumps.length} เครื่อง)
              </h1>
            </div>
            {permissions.canManageEquipment && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มเครื่อง Fire Pump
              </button>
            )}
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4 whitespace-nowrap">รหัส / ชื่อเครื่อง</th>
                    <th className="py-3 px-4 whitespace-nowrap">ประเภท</th>
                    <th className="py-3 px-4 whitespace-nowrap">พิกัดการจ่ายน้ำ</th>
                    <th className="py-3 px-4 whitespace-nowrap">อาคาร / ห้องเครื่อง</th>
                    <th className="py-3 px-4 whitespace-nowrap">ยี่ห้อ / Serial</th>
                    <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                  {firePumps.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                      >
                        ยังไม่มีเครื่องสูบน้ำดับเพลิงในทะเบียน
                      </td>
                    </tr>
                  ) : (
                    firePumps.map((pump) => {
                      const statusMeta = FIRE_PUMP_STATUS_META[pump.status];
                      const typeMeta = FIRE_PUMP_TYPE_META[pump.pumpType];
                      return (
                        <tr
                          key={pump.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                              {pump.code}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-300">
                              {pump.name}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className={`text-xs font-semibold ${typeMeta.colorClass}`}>
                              {typeMeta.shortLabel}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono-num text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {pump.flowCapacity || '-'}
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                            {pump.building}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="text-xs text-slate-700 dark:text-slate-300">
                              {pump.brand || '-'}
                            </div>
                            <div className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                              {pump.serialNumber || '-'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className={`text-xs font-semibold ${statusMeta.textColor}`}>
                              {statusMeta.shortLabel}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              {permissions.canInspect && (
                                <button
                                  type="button"
                                  onClick={() => startInspectForUnit(pump.id)}
                                  className="text-xs font-medium text-accent hover:underline"
                                >
                                  ตรวจเช็ก
                                </button>
                              )}
                              {permissions.canManageEquipment && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(pump)}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    แก้ไข
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeletingPump(pump);
                                      setDeleteHistoryToo(false);
                                    }}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 dark:text-rose-400 hover:underline"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    ลบ
                                  </button>
                                </>
                              )}
                            </div>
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

      {/* TAB 4: HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                บันทึกการตรวจเช็ก Fire Pump ย้อนหลังและลงชื่อรับทราบผล
              </p>
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
                ประวัติการตรวจ Fire Pump ({filteredInspections.length} รายการ)
              </h1>
            </div>
            <button
              type="button"
              onClick={handleExportHistoryCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              ส่งออก CSV
            </button>
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
              <select
                value={histFilterPumpId}
                onChange={(e) => setHistFilterPumpId(e.target.value)}
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">ทุกเครื่อง ({firePumps.length})</option>
                {firePumps.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>

              <select
                value={histFilterResult}
                onChange={(e) =>
                  setHistFilterResult(
                    e.target.value as 'all' | 'normal' | 'abnormal'
                  )
                }
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">ทุกผลการตรวจ</option>
                <option value="normal">ผ่านเกณฑ์ปกติ</option>
                <option value="abnormal">พบข้อบกพร่อง</option>
              </select>
            </div>

            {filteredInspections.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                ยังไม่มีประวัติการตรวจ Fire Pump ตามเงื่อนไขที่เลือก
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredInspections.map((rec) => {
                  const statusMeta = FIRE_PUMP_STATUS_META[rec.pumpStatus];
                  const defectList = [
                    rec.controllerAutoCheck === 'abnormal' && 'ตู้ Controller AUTO',
                    rec.suctionDischargeValvesCheck === 'abnormal' && 'วาล์วดูด-ส่ง',
                    rec.pressureGaugeReliefCheck === 'abnormal' && 'เกจ/วาล์วระบาย',
                    rec.packingLeakSealCheck === 'abnormal' && 'ซีล/รอยรั่วซึม',
                    rec.dieselFuelBatteryCheck === 'abnormal' && 'ดีเซล/แบตเตอรี่',
                    rec.pumpHouseVentilationCheck === 'abnormal' && 'ห้องเครื่อง/บ่อน้ำ',
                    rec.testRunResultCheck === 'abnormal' && 'ผลทดสอบเดินเครื่อง',
                  ].filter(Boolean) as string[];

                  return (
                    <div
                      key={rec.id}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                            {rec.inspectionDate} {rec.inspectionTime}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                            {rec.pumpCode}
                          </span>
                          <span className="text-slate-700 dark:text-slate-300">
                            {rec.pumpName}
                          </span>
                          <span className={`text-xs font-semibold ${statusMeta.textColor}`}>
                            · {statusMeta.shortLabel}
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              rec.overallResult === 'normal'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            · {rec.overallResult === 'normal' ? 'ปกติ' : 'พบปัญหา'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>ผู้ตรวจ: {rec.inspectorName}</span>
                          <span>{FIRE_PUMP_TEST_RUN_META[rec.testRunType]}</span>
                          {rec.systemPressurePsi !== null && (
                            <span className="font-mono-num">
                              แรงดัน: {rec.systemPressurePsi} PSI
                            </span>
                          )}
                          {rec.dieselFuelPercent !== null && (
                            <span className="font-mono-num">
                              ดีเซล: {rec.dieselFuelPercent}%
                            </span>
                          )}
                          {rec.batteryVoltageV !== null && (
                            <span className="font-mono-num">
                              แบต: {rec.batteryVoltageV} V
                            </span>
                          )}
                          {defectList.length > 0 && (
                            <span className="text-rose-700 dark:text-rose-400 font-medium">
                              จุดที่พบปัญหา: {defectList.join(', ')}
                            </span>
                          )}
                        </div>

                        {rec.issueDetails && (
                          <div className="text-xs text-rose-700 dark:text-rose-300">
                            ปัญหา: {rec.issueDetails}
                            {rec.correctiveAction
                              ? ` · แก้ไข: ${rec.correctiveAction}`
                              : ''}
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
                              onAcknowledgeInspection(rec.id, defaultStaffName)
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
                            onClick={() => setDeletingInspId(rec.id)}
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

      {/* Add / Edit Fire Pump Modal */}
      {formModalMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {formModalMode === 'edit'
                    ? `แก้ไขข้อมูล ${editingPump?.code}`
                    : 'เพิ่มเครื่องสูบน้ำดับเพลิง (Fire Pump)'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ระบุรหัสเครื่อง ประเภท พิกัดการจ่ายน้ำ และตำแหน่งห้องเครื่อง
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormModalMode(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePumpModal} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ลำดับเครื่อง *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={1000}
                    value={fUnitNumber}
                    onChange={(e) => setFUnitNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    รหัสเครื่อง *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS_FIRE_PUMP.code}
                    value={fCode}
                    onChange={(e) => setFCode(e.target.value)}
                    placeholder="เช่น FP-E03"
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ชื่อเครื่องสูบน้ำดับเพลิง *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS_FIRE_PUMP.name}
                    value={fName}
                    onChange={(e) => setFName(e.target.value)}
                    placeholder="เช่น Electric Fire Pump #3 (75 HP)"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ประเภทปั๊ม *
                  </label>
                  <select
                    value={fType}
                    onChange={(e) => setFType(e.target.value as FirePumpType)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="electric">ปั๊มดับเพลิงไฟฟ้า (Electric)</option>
                    <option value="diesel">ปั๊มดับเพลิงดีเซล (Diesel)</option>
                    <option value="jockey">ปั๊มรักษาแรงดัน (Jockey)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    พิกัดการจ่ายน้ำ / แรงดัน
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS_FIRE_PUMP.flowCapacity}
                    value={fCapacity}
                    onChange={(e) => setFCapacity(e.target.value)}
                    placeholder="เช่น 750 GPM @ 115 PSI"
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    อาคาร / ห้องเครื่องสูบน้ำ *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS_FIRE_PUMP.building}
                    value={fBuilding}
                    onChange={(e) => setFBuilding(e.target.value)}
                    placeholder="เช่น ห้องเครื่องสูบน้ำดับเพลิง อาคาร 100 ปี สธ."
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ยี่ห้อ
                  </label>
                  <input
                    type="text"
                    list="fire-pump-brands"
                    maxLength={FIELD_LIMITS_FIRE_PUMP.brand}
                    value={fBrand}
                    onChange={(e) => setFBrand(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                  <datalist id="fire-pump-brands">
                    {FIRE_PUMP_BRAND_PRESETS.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Serial Number
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS_FIRE_PUMP.serialNumber}
                    value={fSerial}
                    onChange={(e) => setFSerial(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    สถานะปัจจุบัน
                  </label>
                  <select
                    value={fStatus}
                    onChange={(e) => setFStatus(e.target.value as FirePumpStatus)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="ready">พร้อมใช้งาน (AUTO)</option>
                    <option value="needs_attention">ต้องเฝ้าระวัง / แก้ไข</option>
                    <option value="maintenance">ซ่อมบำรุง</option>
                    <option value="offline">ไม่พร้อมใช้งาน / ปิดระบบ</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  หมายเหตุ
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS_FIRE_PUMP.notes}
                  value={fNotes}
                  onChange={(e) => setFNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setFormModalMode(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="px-4 py-2 text-sm font-medium rounded-lg btn-accent disabled:opacity-50"
                >
                  {actionBusy
                    ? 'กำลังบันทึก...'
                    : formModalMode === 'edit'
                    ? 'บันทึกการแก้ไข'
                    : 'เพิ่ม Fire Pump'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Fire Pump Confirmation */}
      {deletingPump && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  ยืนยันลบ Fire Pump {deletingPump.code}?
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {deletingPump.name} · {deletingPump.building}
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteHistoryToo}
                onChange={(e) => setDeleteHistoryToo(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                ลบประวัติการตรวจเช็กย้อนหลังของเครื่อง {deletingPump.code} ทั้งหมดด้วย
              </span>
            </label>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingPump(null)}
                disabled={actionBusy}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmDeletePump}
                disabled={actionBusy}
                className="px-4 py-2 text-sm font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50"
              >
                {actionBusy ? 'กำลังลบ...' : 'ยืนยันลบ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Inspection Confirmation */}
      {deletingInspId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-sm w-full p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              ลบประวัติการตรวจ Fire Pump นี้?
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              รายการตรวจเช็กที่เลือกจะถูกลบออกจากระบบอย่างถาวร
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingInspId(null)}
                disabled={actionBusy}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await onDeleteInspection(deletingInspId);
                  if (ok) setDeletingInspId(null);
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
