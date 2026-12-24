import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  CloudUpload,
  Download,
  Eye,
  Flame,
  History,
  LayoutDashboard,
  MapPin,
  Pencil,
  Plus,
  Search,
  Server,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  EXTINGUISHER_BRAND_PRESETS,
  EXTINGUISHER_CAPACITY_PRESETS,
  EXTINGUISHER_FLOOR_PRESETS,
  EXTINGUISHER_STATUS_META,
  EXTINGUISHER_TYPE_META,
} from '../data/extinguishers';
import { RolePermissions } from '../data/roles';
import { formatThaiDateTimeNow } from '../data/surinGenerators';
import {
  NewExtinguisherInspectionPayload,
  NewExtinguisherPayload,
} from '../hooks/useExtinguisherSystem';
import {
  Extinguisher,
  ExtinguisherCheckResult,
  ExtinguisherInspectionRecord,
  ExtinguisherStatus,
  ExtinguisherType,
  FIELD_LIMITS_EXTINGUISHER,
} from '../types/extinguisher';
import { escapeCsvCell, StaffRole } from '../types/generator';
import {
  ALL_EXTINGUISHER_ZONES_KEY,
  canUserInspectExtinguisher,
  formatExtinguisherZoneLabel,
  normalizeExtinguisherZones,
} from '../utils/extinguisherZones';
import {
  compareByUnitAndCode,
  compareNaturalText,
  extractDepartmentLabel,
  extractFirstNumber,
  extractFloorLabel,
} from '../utils/naturalSort';

export type ExtinguisherSubTab = 'overview' | 'inspect' | 'registry' | 'history';
type ExtinguisherSortBy =
  | 'unit_asc'
  | 'unit_desc'
  | 'code_asc'
  | 'building_asc'
  | 'expiry_asc';

interface ExtinguisherModuleViewProps {
  activeTab: ExtinguisherSubTab;
  onChangeTab: (tab: ExtinguisherSubTab) => void;
  extinguishers: Extinguisher[];
  inspections: ExtinguisherInspectionRecord[];
  permissions: RolePermissions;
  currentRole: StaffRole;
  assignedExtinguisherZones?: string[];
  defaultStaffName: string;
  needsCloudSeed: boolean;
  actionBusy: boolean;
  onOpenPermissions?: () => void;
  onSeedCloud: () => Promise<boolean>;
  onAddExtinguisher: (payload: NewExtinguisherPayload) => Promise<boolean>;
  onUpdateExtinguisher: (
    extinguisherId: string,
    payload: NewExtinguisherPayload
  ) => Promise<boolean>;
  onDeleteExtinguisher: (
    extinguisherId: string,
    deleteRelatedHistory: boolean
  ) => Promise<boolean>;
  onSubmitInspection: (
    payload: NewExtinguisherInspectionPayload
  ) => Promise<boolean>;
  onAcknowledgeInspection: (
    inspectionId: string,
    supervisorName: string
  ) => Promise<boolean>;
  onDeleteInspection: (inspectionId: string) => Promise<boolean>;
}

const SUB_TABS: {
  id: ExtinguisherSubTab;
  label: string;
  icon: typeof LayoutDashboard;
  requiresInspect?: boolean;
}[] = [
  { id: 'overview', label: 'ภาพรวมถังดับเพลิง', icon: LayoutDashboard },
  {
    id: 'inspect',
    label: 'บันทึกตรวจเช็ก',
    icon: ClipboardCheck,
    requiresInspect: true,
  },
  { id: 'registry', label: 'ทะเบียนถังดับเพลิง', icon: Server },
  { id: 'history', label: 'ประวัติและรับทราบผล', icon: History },
];

export const ExtinguisherModuleView: React.FC<ExtinguisherModuleViewProps> = ({
  activeTab,
  onChangeTab,
  extinguishers,
  inspections,
  permissions,
  currentRole,
  assignedExtinguisherZones,
  defaultStaffName,
  needsCloudSeed,
  actionBusy,
  onOpenPermissions,
  onSeedCloud,
  onAddExtinguisher,
  onUpdateExtinguisher,
  onDeleteExtinguisher,
  onSubmitInspection,
  onAcknowledgeInspection,
  onDeleteInspection,
}) => {
  // Overview & Registry filters
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ExtinguisherStatus>('all');
  const [buildingFilter, setBuildingFilter] = useState<string>('all');
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<ExtinguisherSortBy>('unit_asc');
  const [onlyMyZones, setOnlyMyZones] = useState<boolean>(currentRole === 'inspector');

  // Inspect form state
  const [selectedExtId, setSelectedExtId] = useState<string>(
    extinguishers[0]?.id || ''
  );
  const [inspectorName, setInspectorName] = useState(defaultStaffName);
  const [inspectionDate, setInspectionDate] = useState(formatThaiDateTimeNow().date);
  const [inspectionTime, setInspectionTime] = useState(formatThaiDateTimeNow().time);
  const [pressureGaugeCheck, setPressureGaugeCheck] =
    useState<ExtinguisherCheckResult>('normal');
  const [safetyPinSealCheck, setSafetyPinSealCheck] =
    useState<ExtinguisherCheckResult>('normal');
  const [hoseNozzleCheck, setHoseNozzleCheck] =
    useState<ExtinguisherCheckResult>('normal');
  const [cylinderBodyCheck, setCylinderBodyCheck] =
    useState<ExtinguisherCheckResult>('normal');
  const [mountAndSignCheck, setMountAndSignCheck] =
    useState<ExtinguisherCheckResult>('normal');
  const [accessibilityCheck, setAccessibilityCheck] =
    useState<ExtinguisherCheckResult>('normal');
  const [extinguisherStatus, setExtinguisherStatus] =
    useState<ExtinguisherStatus>('ready');
  const [overallResult, setOverallResult] =
    useState<ExtinguisherCheckResult>('normal');
  const [issueDetails, setIssueDetails] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');

  // Add / Edit extinguisher modal state
  const [formModalMode, setFormModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingExt, setEditingExt] = useState<Extinguisher | null>(null);
  const [fUnitNumber, setFUnitNumber] = useState('1');
  const [fCode, setFCode] = useState('FE-109');
  const [fBuilding, setFBuilding] = useState('');
  const [fFloor, setFFloor] = useState('ชั้น 1');
  const [fDepartment, setFDepartment] = useState('');
  const [fFloorZone, setFFloorZone] = useState('');
  const [fType, setFType] = useState<ExtinguisherType>('dry_chemical');
  const [fCapacity, setFCapacity] = useState('15 ปอนด์');
  const [fBrand, setFBrand] = useState('Imperial');
  const [fSerial, setFSerial] = useState('');
  const [fExpiry, setFExpiry] = useState('');
  const [fStatus, setFStatus] = useState<ExtinguisherStatus>('ready');
  const [fNotes, setFNotes] = useState('');

  // Delete extinguisher confirmation
  const [deletingExt, setDeletingExt] = useState<Extinguisher | null>(null);
  const [deleteHistoryToo, setDeleteHistoryToo] = useState(false);

  // History filters & delete/detail modal state
  const [histFilterExtId, setHistFilterExtId] = useState<string>('all');
  const [histFilterResult, setHistFilterResult] = useState<'all' | 'normal' | 'abnormal'>('all');
  const [histFilterInspector, setHistFilterInspector] = useState<string>('all');
  const [deletingInspId, setDeletingInspId] = useState<string | null>(null);
  const [viewingInspRecord, setViewingInspRecord] =
    useState<ExtinguisherInspectionRecord | null>(null);

  const visibleTabs = useMemo(
    () =>
      SUB_TABS.filter(
        (tab) => !tab.requiresInspect || permissions.canInspect
      ),
    [permissions.canInspect]
  );

  const sortedExtinguishers = useMemo(
    () => [...extinguishers].sort(compareByUnitAndCode),
    [extinguishers]
  );

  const normalizedZones = useMemo(
    () => normalizeExtinguisherZones(assignedExtinguisherZones),
    [assignedExtinguisherZones]
  );
  const isZoneRestrictedInspector = currentRole === 'inspector';
  const hasGlobalZoneAccess =
    currentRole === 'admin' ||
    currentRole === 'supervisor' ||
    normalizedZones.includes(ALL_EXTINGUISHER_ZONES_KEY);

  const inspectableExtinguishers = useMemo(
    () =>
      sortedExtinguishers.filter((ext) =>
        canUserInspectExtinguisher(ext, currentRole, normalizedZones)
      ),
    [sortedExtinguishers, currentRole, normalizedZones]
  );

  const summary = useMemo(() => {
    const total = sortedExtinguishers.length;
    const readyCount = sortedExtinguishers.filter((e) => e.status === 'ready').length;
    const attentionCount = sortedExtinguishers.filter(
      (e) => e.status === 'needs_attention' || e.status === 'expired'
    ).length;
    const pendingAckCount = inspections.filter(
      (r) => r.acknowledgedStatus === 'pending'
    ).length;
    return { total, readyCount, attentionCount, pendingAckCount };
  }, [sortedExtinguishers, inspections]);

  const buildingOptions = useMemo(() => {
    const set = new Set<string>();
    for (const ext of sortedExtinguishers) {
      const b = (ext.building || '').trim();
      if (b) set.add(b);
    }
    return Array.from(set).sort(compareNaturalText);
  }, [sortedExtinguishers]);

  const floorOptions = useMemo(() => {
    const set = new Set<string>();
    for (const ext of sortedExtinguishers) {
      if (buildingFilter !== 'all' && (ext.building || '').trim() !== buildingFilter) {
        continue;
      }
      set.add(extractFloorLabel(ext.floor, ext.floorZone));
    }
    return Array.from(set).sort(compareNaturalText);
  }, [sortedExtinguishers, buildingFilter]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    for (const ext of sortedExtinguishers) {
      if (buildingFilter !== 'all' && (ext.building || '').trim() !== buildingFilter) {
        continue;
      }
      const fl = extractFloorLabel(ext.floor, ext.floorZone);
      if (floorFilter !== 'all' && fl !== floorFilter) {
        continue;
      }
      set.add(extractDepartmentLabel(ext.department, ext.floorZone, ext.building));
    }
    return Array.from(set).sort(compareNaturalText);
  }, [sortedExtinguishers, buildingFilter, floorFilter]);

  const hasActiveFilters =
    searchText.trim() !== '' ||
    statusFilter !== 'all' ||
    buildingFilter !== 'all' ||
    floorFilter !== 'all' ||
    departmentFilter !== 'all' ||
    (isZoneRestrictedInspector && !hasGlobalZoneAccess && onlyMyZones);

  const resetOverviewFilters = () => {
    setSearchText('');
    setStatusFilter('all');
    setBuildingFilter('all');
    setFloorFilter('all');
    setDepartmentFilter('all');
    if (isZoneRestrictedInspector) {
      setOnlyMyZones(false);
    }
  };

  const filteredExtinguishers = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const list = sortedExtinguishers.filter((e) => {
      if (
        isZoneRestrictedInspector &&
        !hasGlobalZoneAccess &&
        onlyMyZones &&
        !canUserInspectExtinguisher(e, currentRole, normalizedZones)
      ) {
        return false;
      }
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (buildingFilter !== 'all' && (e.building || '').trim() !== buildingFilter) {
        return false;
      }
      const fl = extractFloorLabel(e.floor, e.floorZone);
      if (floorFilter !== 'all' && fl !== floorFilter) return false;
      const dept = extractDepartmentLabel(e.department, e.floorZone, e.building);
      if (departmentFilter !== 'all' && dept !== departmentFilter) return false;
      if (!q) return true;
      return (
        e.code.toLowerCase().includes(q) ||
        e.building.toLowerCase().includes(q) ||
        fl.toLowerCase().includes(q) ||
        dept.toLowerCase().includes(q) ||
        e.floorZone.toLowerCase().includes(q) ||
        e.brand.toLowerCase().includes(q) ||
        String(e.unitNumber).includes(q) ||
        EXTINGUISHER_TYPE_META[e.extinguisherType].label.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'unit_desc') {
        return compareByUnitAndCode(b, a);
      }
      if (sortBy === 'code_asc') {
        const numA = extractFirstNumber(a.code);
        const numB = extractFirstNumber(b.code);
        if (numA !== null && numB !== null && numA !== numB) {
          return numA - numB;
        }
        return compareNaturalText(a.code, b.code);
      }
      if (sortBy === 'building_asc') {
        const bCmp = compareNaturalText(a.building, b.building);
        if (bCmp !== 0) return bCmp;
        const fCmp = compareNaturalText(
          extractFloorLabel(a.floor, a.floorZone),
          extractFloorLabel(b.floor, b.floorZone)
        );
        if (fCmp !== 0) return fCmp;
        return compareByUnitAndCode(a, b);
      }
      if (sortBy === 'expiry_asc') {
        const expA = a.expiryDate || '9999-12-31';
        const expB = b.expiryDate || '9999-12-31';
        if (expA !== expB) return expA.localeCompare(expB);
        return compareByUnitAndCode(a, b);
      }
      return compareByUnitAndCode(a, b);
    });
  }, [
    sortedExtinguishers,
    searchText,
    statusFilter,
    buildingFilter,
    floorFilter,
    departmentFilter,
    sortBy,
    isZoneRestrictedInspector,
    hasGlobalZoneAccess,
    onlyMyZones,
    currentRole,
    normalizedZones,
  ]);

  const historyInspectorOptions = useMemo(() => {
    const names = new Set<string>();
    for (const rec of inspections) {
      const n = (rec.inspectorName || '').trim();
      if (n) names.add(n);
    }
    return Array.from(names).sort(compareNaturalText);
  }, [inspections]);

  const filteredInspections = useMemo(() => {
    return inspections.filter((rec) => {
      if (histFilterExtId !== 'all' && rec.extinguisherId !== histFilterExtId) {
        return false;
      }
      if (histFilterResult !== 'all' && rec.overallResult !== histFilterResult) {
        return false;
      }
      if (
        histFilterInspector !== 'all' &&
        (rec.inspectorName || '').trim() !== histFilterInspector
      ) {
        return false;
      }
      return true;
    });
  }, [inspections, histFilterExtId, histFilterResult, histFilterInspector]);

  const effectiveSelectedExtId =
    inspectableExtinguishers.some((e) => e.id === selectedExtId)
      ? selectedExtId
      : inspectableExtinguishers[0]?.id || '';

  const selectedExtForInspect = inspectableExtinguishers.find(
    (e) => e.id === effectiveSelectedExtId
  );

  const startInspectForUnit = (extId: string) => {
    if (!permissions.canInspect) return;
    const target = sortedExtinguishers.find((e) => e.id === extId);
    if (target && !canUserInspectExtinguisher(target, currentRole, normalizedZones)) {
      return;
    }
    setSelectedExtId(extId);
    const now = formatThaiDateTimeNow();
    setInspectionDate(now.date);
    setInspectionTime(now.time);
    setInspectorName(defaultStaffName);
    setPressureGaugeCheck('normal');
    setSafetyPinSealCheck('normal');
    setHoseNozzleCheck('normal');
    setCylinderBodyCheck('normal');
    setMountAndSignCheck('normal');
    setAccessibilityCheck('normal');
    setExtinguisherStatus('ready');
    setOverallResult('normal');
    setIssueDetails('');
    setCorrectiveAction('');
    onChangeTab('inspect');
  };

  const openAddModal = () => {
    const nextUnit =
      sortedExtinguishers.reduce((max, e) => Math.max(max, e.unitNumber), 0) + 1;
    setEditingExt(null);
    setFUnitNumber(String(nextUnit));
    setFCode(`FE-${String(100 + nextUnit)}`);
    setFBuilding('');
    setFFloor('ชั้น 1');
    setFDepartment('');
    setFFloorZone('');
    setFType('dry_chemical');
    setFCapacity('15 ปอนด์');
    setFBrand('Imperial');
    setFSerial('');
    setFExpiry('');
    setFStatus('ready');
    setFNotes('');
    setFormModalMode('add');
  };

  const openEditModal = (ext: Extinguisher) => {
    setEditingExt(ext);
    setFUnitNumber(String(ext.unitNumber));
    setFCode(ext.code);
    setFBuilding(ext.building);
    setFFloor(ext.floor || extractFloorLabel(ext.floor, ext.floorZone));
    setFDepartment(
      ext.department || extractDepartmentLabel(ext.department, ext.floorZone, ext.building)
    );
    setFFloorZone(ext.floorZone);
    setFType(ext.extinguisherType);
    setFCapacity(ext.capacityLabel);
    setFBrand(ext.brand);
    setFSerial(ext.serialNumber);
    setFExpiry(ext.expiryDate);
    setFStatus(ext.status);
    setFNotes(ext.notes);
    setFormModalMode('edit');
  };

  const handleSaveExtinguisherModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: NewExtinguisherPayload = {
      unitNumber: Number(fUnitNumber) || 1,
      code: fCode.trim(),
      building: fBuilding.trim(),
      floor: fFloor.trim(),
      department: fDepartment.trim(),
      floorZone: fFloorZone.trim(),
      extinguisherType: fType,
      capacityLabel: fCapacity.trim() || '15 ปอนด์',
      brand: fBrand.trim(),
      serialNumber: fSerial.trim(),
      expiryDate: fExpiry.trim(),
      status: fStatus,
      notes: fNotes.trim(),
    };
    const ok =
      formModalMode === 'edit' && editingExt
        ? await onUpdateExtinguisher(editingExt.id, payload)
        : await onAddExtinguisher(payload);
    if (ok) {
      setFormModalMode(null);
      setEditingExt(null);
    }
  };

  const handleConfirmDeleteExt = async () => {
    if (!deletingExt) return;
    const ok = await onDeleteExtinguisher(deletingExt.id, deleteHistoryToo);
    if (ok) {
      setDeletingExt(null);
      setDeleteHistoryToo(false);
    }
  };

  const handleInspectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSelectedExtId) return;
    const hasDefect =
      pressureGaugeCheck === 'abnormal' ||
      safetyPinSealCheck === 'abnormal' ||
      hoseNozzleCheck === 'abnormal' ||
      cylinderBodyCheck === 'abnormal' ||
      mountAndSignCheck === 'abnormal' ||
      accessibilityCheck === 'abnormal';
    const computedOverall: ExtinguisherCheckResult =
      overallResult === 'abnormal' || hasDefect ? 'abnormal' : 'normal';

    const ok = await onSubmitInspection({
      extinguisherId: effectiveSelectedExtId,
      inspectorName: inspectorName.trim() || defaultStaffName,
      inspectionDate,
      inspectionTime,
      pressureGaugeCheck,
      safetyPinSealCheck,
      hoseNozzleCheck,
      cylinderBodyCheck,
      mountAndSignCheck,
      accessibilityCheck,
      extinguisherStatus,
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
      'รหัสถัง',
      'อาคาร',
      'ชั้น',
      'แผนก',
      'จุดติดตั้ง',
      'ชนิดสารดับเพลิง',
      'ขนาด',
      'เกจแรงดัน',
      'สลักนิรภัย/ซีล',
      'สายฉีด/หัวฉีด',
      'สภาพตัวถัง',
      'ป้าย/จุดติดตั้ง',
      'การเข้าถึง',
      'สถานะถัง',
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
      r.extinguisherCode,
      r.building,
      extractFloorLabel(r.floor, r.floorZone),
      extractDepartmentLabel(r.department, r.floorZone, r.building),
      r.floorZone,
      EXTINGUISHER_TYPE_META[r.extinguisherType].label,
      r.capacityLabel,
      r.pressureGaugeCheck === 'normal' ? 'ปกติ' : 'ผิดปกติ',
      r.safetyPinSealCheck === 'normal' ? 'ปกติ' : 'ผิดปกติ',
      r.hoseNozzleCheck === 'normal' ? 'ปกติ' : 'ผิดปกติ',
      r.cylinderBodyCheck === 'normal' ? 'ปกติ' : 'ผิดปกติ',
      r.mountAndSignCheck === 'normal' ? 'ปกติ' : 'ผิดปกติ',
      r.accessibilityCheck === 'normal' ? 'ปกติ' : 'ผิดปกติ',
      EXTINGUISHER_STATUS_META[r.extinguisherStatus].label,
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
    a.download = `surin-extinguisher-inspections-${formatThaiDateTimeNow().date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderCheckToggle = (
    label: string,
    hint: string,
    value: ExtinguisherCheckResult,
    onChange: (next: ExtinguisherCheckResult) => void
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
      {/* Sub-navigation Bar inside Module 2 */}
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
                  ({extinguishers.length})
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
                ยังไม่มีข้อมูลถังดับเพลิงในฐานข้อมูล Cloud Firestore
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                กำลังแสดงข้อมูลตัวอย่าง 8 ถัง — ผู้ดูแลระบบสามารถกดนำเข้าชุดตั้งต้น 8 ถังหรือเพิ่มถังใหม่ได้ทันที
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
              {actionBusy ? 'กำลังนำเข้า...' : 'นำเข้าทะเบียนถังดับเพลิงตั้งต้น (8 ถัง)'}
            </button>
          )}
        </div>
      )}

      {/* Inspector Responsibility Banner */}
      {isZoneRestrictedInspector && (
        <div
          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            normalizedZones.length === 0
              ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              {normalizedZones.length === 0 ? (
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              ) : (
                <MapPin className="w-4 h-4 text-accent shrink-0" />
              )}
              <span>
                พื้นที่รับผิดชอบตรวจเช็กถังดับเพลิงของคุณ (
                {inspectableExtinguishers.length} ถัง)
              </span>
            </div>

            {normalizedZones.length === 0 ? (
              <p className="text-xs text-amber-800 dark:text-amber-300">
                บัญชีของคุณยังไม่ได้รับมอบหมายอาคารและชั้นสำหรับตรวจเช็กถังดับเพลิง — กรุณาติดต่อ Admin เพื่อกำหนดสิทธิ์อาคารและชั้น
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {normalizedZones.map((z) => (
                  <span
                    key={z}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                  >
                    {formatExtinguisherZoneLabel(z)}
                  </span>
                ))}
              </div>
            )}
          </div>

          {!hasGlobalZoneAccess && (
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 shrink-0 self-start sm:self-center">
              <button
                type="button"
                onClick={() => setOnlyMyZones(true)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  onlyMyZones
                    ? 'btn-accent'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                เฉพาะเขตที่รับผิดชอบ ({inspectableExtinguishers.length})
              </button>
              <button
                type="button"
                onClick={() => setOnlyMyZones(false)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  !onlyMyZones
                    ? 'btn-accent'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                ดูทั้งโรงพยาบาล ({sortedExtinguishers.length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                โมดูล 2 · ความปลอดภัยอัคคีภัย โรงพยาบาลสุรินทร์
              </p>
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
                ภาพรวมเครื่องดับเพลิง ({summary.total} ถัง)
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {permissions.canManageEquipment && onOpenPermissions && (
                <button
                  type="button"
                  onClick={onOpenPermissions}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <MapPin className="w-3.5 h-3.5 text-accent" />
                  กำหนดผู้รับผิดชอบอาคาร/ชั้น
                </button>
              )}
              {permissions.canManageEquipment && (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มถังดับเพลิง
                </button>
              )}
              {permissions.canInspect && inspectableExtinguishers.length > 0 && (
                <button
                  type="button"
                  onClick={() => startInspectForUnit(effectiveSelectedExtId)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent whitespace-nowrap shrink-0"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  บันทึกตรวจเช็กถังดับเพลิง
                </button>
              )}
            </div>
          </div>

          {/* 4-Col KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">ถังดับเพลิงทั้งหมด</div>
              <div className="text-2xl font-semibold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
                {summary.total}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                ติดตั้งตามอาคารโรงพยาบาล
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">พร้อมใช้งาน</div>
              <div className="text-2xl font-semibold font-mono-num text-emerald-700 dark:text-emerald-400 mt-1">
                {summary.readyCount}
              </div>
              <div className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                เกจและอุปกรณ์ปกติ
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">ต้องแก้ไข / หมดอายุ</div>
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
                ต้องตรวจสอบเร่งด่วน
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">รอหัวหน้ารับทราบผล</div>
              <div className="text-2xl font-semibold font-mono-num text-amber-700 dark:text-amber-400 mt-1">
                {summary.pendingAckCount}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                จากประวัติทั้งหมด {inspections.length} ครั้ง
              </div>
            </div>
          </div>

          {/* Search, Building/Floor/Department Filters & Quick Table */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="ค้นหารหัสถัง อาคาร ชั้น แผนก..."
                    className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  />
                </div>
                <div className="flex items-center gap-2 overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: 'ทั้งหมด' },
                      { id: 'ready', label: 'พร้อมใช้' },
                      { id: 'needs_attention', label: 'ต้องแก้ไข' },
                      { id: 'expired', label: 'หมดอายุ' },
                      { id: 'maintenance', label: 'ส่งซ่อม' },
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

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    กรองตามอาคาร
                  </label>
                  <select
                    value={buildingFilter}
                    onChange={(e) => {
                      const nextBuilding = e.target.value;
                      setBuildingFilter(nextBuilding);
                      setFloorFilter('all');
                      setDepartmentFilter('all');
                    }}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  >
                    <option value="all">ทุกอาคาร ({buildingOptions.length} อาคาร)</option>
                    {buildingOptions.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    กรองตามชั้น
                  </label>
                  <select
                    value={floorFilter}
                    onChange={(e) => {
                      setFloorFilter(e.target.value);
                      setDepartmentFilter('all');
                    }}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  >
                    <option value="all">ทุกชั้น ({floorOptions.length} ชั้น)</option>
                    {floorOptions.map((fl) => (
                      <option key={fl} value={fl}>
                        {fl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    กรองตามแผนก / หน่วยงาน
                  </label>
                  <select
                    value={departmentFilter}
                    onChange={(e) => setDepartmentFilter(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  >
                    <option value="all">ทุกแผนก ({departmentOptions.length} แผนก)</option>
                    {departmentOptions.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    เรียงลำดับ
                  </label>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as ExtinguisherSortBy)}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  >
                    <option value="unit_asc">เลขลำดับ (1 → มาก)</option>
                    <option value="unit_desc">เลขลำดับ (มาก → 1)</option>
                    <option value="code_asc">รหัสถัง (เรียงตามตัวเลข)</option>
                    <option value="building_asc">อาคาร · ชั้น</option>
                    <option value="expiry_asc">วันหมดอายุ (ใกล้สุดก่อน)</option>
                  </select>
                </div>
              </div>

              {(hasActiveFilters || filteredExtinguishers.length !== sortedExtinguishers.length) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                  <span className="font-mono-num">
                    แสดง {filteredExtinguishers.length} จากทั้งหมด {sortedExtinguishers.length} ถัง
                  </span>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetOverviewFilters}
                      className="text-xs font-medium text-accent hover:underline"
                    >
                      ล้างตัวกรองทั้งหมด
                    </button>
                  )}
                </div>
              )}
            </div>

            {filteredExtinguishers.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Flame className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  ไม่พบถังดับเพลิงที่ตรงกับเงื่อนไข
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetOverviewFilters}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg"
                    >
                      ล้างตัวกรอง
                    </button>
                  )}
                  {permissions.canManageEquipment && (
                    <button
                      type="button"
                      onClick={openAddModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      เพิ่มถังดับเพลิงใหม่
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-4 whitespace-nowrap">ลำดับ / รหัสถัง</th>
                      <th className="py-3 px-4 whitespace-nowrap">อาคาร · ชั้น</th>
                      <th className="py-3 px-4 whitespace-nowrap">แผนก / จุดติดตั้ง</th>
                      <th className="py-3 px-4 whitespace-nowrap">ชนิดสาร / ขนาด</th>
                      <th className="py-3 px-4 whitespace-nowrap">วันหมดอายุ</th>
                      <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                      <th className="py-3 px-4 whitespace-nowrap">ตรวจล่าสุด</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">ดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {filteredExtinguishers.map((ext) => {
                      const statusMeta = EXTINGUISHER_STATUS_META[ext.status];
                      const typeMeta = EXTINGUISHER_TYPE_META[ext.extinguisherType];
                      const floorLabel = extractFloorLabel(ext.floor, ext.floorZone);
                      const deptLabel = extractDepartmentLabel(
                        ext.department,
                        ext.floorZone,
                        ext.building
                      );
                      return (
                        <tr
                          key={ext.id}
                          className={`transition-colors ${
                            statusMeta.rowHighlight ||
                            'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                              {ext.code}
                            </div>
                            <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                              #{String(ext.unitNumber).padStart(2, '0')}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {ext.building}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                              {floorLabel}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {deptLabel}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {ext.floorZone || '-'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className={`text-xs font-semibold ${typeMeta.colorClass}`}>
                              {typeMeta.shortLabel}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num">
                              {ext.capacityLabel} · {ext.brand || '-'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono-num text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {ext.expiryDate || '-'}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className={`text-xs font-semibold ${statusMeta.textColor}`}>
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-mono-num text-xs text-slate-700 dark:text-slate-300">
                              {ext.lastCheckedAt || '-'}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {ext.lastInspectorName || '-'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              {permissions.canInspect &&
                                (canUserInspectExtinguisher(ext, currentRole, normalizedZones) ? (
                                  <button
                                    type="button"
                                    onClick={() => startInspectForUnit(ext.id)}
                                    className="text-xs font-medium text-accent hover:underline"
                                  >
                                    ตรวจเช็ก
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400 dark:text-slate-500">
                                    นอกเขต
                                  </span>
                                ))}
                              <button
                                type="button"
                                onClick={() => {
                                  setHistFilterExtId(ext.id);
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
              แบบฟอร์มตรวจเช็กมาตรฐานความปลอดภัยอัคคีภัย (6 รายการหลัก)
            </p>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
              บันทึกตรวจเช็กเครื่องดับเพลิง
            </h1>
          </div>

          {extinguishers.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                ยังไม่มีถังดับเพลิงในทะเบียน กรุณาเพิ่มถังดับเพลิงก่อนบันทึกการตรวจเช็ก
              </p>
              {permissions.canManageEquipment && (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg btn-accent"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มถังดับเพลิง
                </button>
              )}
            </div>
          ) : inspectableExtinguishers.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-xl p-8 text-center space-y-3">
              <AlertTriangle className="w-8 h-8 text-amber-600 dark:text-amber-400 mx-auto" />
              <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
                ไม่พบถังดับเพลิงในอาคารและชั้นที่คุณรับผิดชอบ
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                {normalizedZones.length === 0
                  ? 'บัญชีของคุณยังไม่ได้รับมอบหมายอาคารและชั้นสำหรับตรวจถังดับเพลิง กรุณาติดต่อผู้ดูแลระบบ (Admin) เพื่อกำหนดพื้นที่รับผิดชอบ'
                  : 'ยังไม่มีรายการถังดับเพลิงที่ตรงกับอาคารและชั้นที่คุณได้รับมอบหมาย กรุณาตรวจสอบกับผู้ดูแลระบบ (Admin)'}
              </p>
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
                    เลือกถังดับเพลิงที่ต้องการตรวจเช็ก * (แสดงเฉพาะเขตที่คุณรับผิดชอบ{' '}
                    {inspectableExtinguishers.length} ถัง)
                  </label>
                  <select
                    value={effectiveSelectedExtId}
                    onChange={(e) => setSelectedExtId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  >
                    {inspectableExtinguishers.map((ext) => (
                      <option key={ext.id} value={ext.id}>
                        #{String(ext.unitNumber).padStart(2, '0')} {ext.code} — {ext.building} ·{' '}
                        {extractFloorLabel(ext.floor, ext.floorZone)} ·{' '}
                        {extractDepartmentLabel(ext.department, ext.floorZone, ext.building)} [
                        {EXTINGUISHER_TYPE_META[ext.extinguisherType].shortLabel} {ext.capacityLabel}]
                      </option>
                    ))}
                  </select>
                  {selectedExtForInspect && (
                    <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
                      <span>ยี่ห้อ: {selectedExtForInspect.brand || '-'}</span>
                      <span className="font-mono-num">
                        Serial: {selectedExtForInspect.serialNumber || '-'}
                      </span>
                      <span className="font-mono-num">
                        หมดอายุ: {selectedExtForInspect.expiryDate || '-'}
                      </span>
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
                    maxLength={FIELD_LIMITS_EXTINGUISHER.inspectorName}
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
              </div>

              {/* 6 Safety Checks */}
              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  รายการตรวจสอบสภาพถังดับเพลิง 6 จุด
                </h2>
                {renderCheckToggle(
                  '1. เกจวัดแรงดัน (Pressure Gauge)',
                  'เข็มวัดแรงดันชี้ในแถบสีเขียว (หรือชั่งน้ำหนักกรณีถัง CO2)',
                  pressureGaugeCheck,
                  setPressureGaugeCheck
                )}
                {renderCheckToggle(
                  '2. สลักนิรภัยและสายรัดซีล (Safety Pin & Seal)',
                  'สลักนิรภัยอยู่ครบ สายซีลพลาสติกไม่ขาดหรือหลุด',
                  safetyPinSealCheck,
                  setSafetyPinSealCheck
                )}
                {renderCheckToggle(
                  '3. สายฉีดและหัวฉีด (Hose & Nozzle)',
                  'สายไม่แตกร้าว เปื่อย บวม ไม่อุดตัน และข้อต่อแน่นหนา',
                  hoseNozzleCheck,
                  setHoseNozzleCheck
                )}
                {renderCheckToggle(
                  '4. ตัวถังและฉลากวิธีใช้งาน (Cylinder Body & Label)',
                  'ตัวถังไม่บุบ ไม่เป็นสนิมรุนแรง ฉลากวิธีใช้และวันหมดอายุอ่านได้ชัด',
                  cylinderBodyCheck,
                  setCylinderBodyCheck
                )}
                {renderCheckToggle(
                  '5. ขาแขวน / ตู้เก็บ และป้ายสัญลักษณ์ (Mount & Sign)',
                  'แขวนในระดับมาตรฐาน มั่นคง มีป้ายชี้ตำแหน่งชัดเจน',
                  mountAndSignCheck,
                  setMountAndSignCheck
                )}
                {renderCheckToggle(
                  '6. พื้นที่โดยรอบและการเข้าถึง (Accessibility)',
                  'ไม่มีสิ่งของวางกีดขวาง สามารถหยิบใช้งานฉุกเฉินได้ทันที',
                  accessibilityCheck,
                  setAccessibilityCheck
                )}
              </div>

              {/* Status & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    สถานะถังหลังการตรวจสอบ
                  </label>
                  <select
                    value={extinguisherStatus}
                    onChange={(e) =>
                      setExtinguisherStatus(e.target.value as ExtinguisherStatus)
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="ready">พร้อมใช้งาน</option>
                    <option value="needs_attention">ต้องเฝ้าระวัง / แก้ไข</option>
                    <option value="expired">หมดอายุ / แรงดันตก</option>
                    <option value="maintenance">ส่งอัดน้ำยา / ซ่อมบำรุง</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    สรุปผลตรวจรวม
                  </label>
                  <select
                    value={overallResult}
                    onChange={(e) =>
                      setOverallResult(e.target.value as ExtinguisherCheckResult)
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
                    maxLength={FIELD_LIMITS_EXTINGUISHER.issueDetails}
                    value={issueDetails}
                    onChange={(e) => setIssueDetails(e.target.value)}
                    placeholder="เช่น ซีลนิรภัยขาด, เข็มแรงดันตกต่ำกว่าแถบเขียว, ป้ายสัญลักษณ์หลุด"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    การแก้ไขเบื้องต้น / แผนดำเนินการ
                  </label>
                  <textarea
                    rows={2}
                    maxLength={FIELD_LIMITS_EXTINGUISHER.correctiveAction}
                    value={correctiveAction}
                    onChange={(e) => setCorrectiveAction(e.target.value)}
                    placeholder="เช่น นำถังสำรองมาเปลี่ยนชั่วคราว และส่งอัดน้ำยาใหม่"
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
                  {actionBusy ? 'กำลังบันทึก...' : 'บันทึกผลการตรวจเช็ก'}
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
                จัดการทะเบียนถังดับเพลิงทุกอาคาร (เพิ่ม แก้ไข และลบรายการ)
              </p>
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
                ทะเบียนเครื่องดับเพลิง ({extinguishers.length} ถัง)
              </h1>
            </div>
            {permissions.canManageEquipment && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มถังดับเพลิง
              </button>
            )}
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="ค้นหารหัสถัง อาคาร ชั้น แผนก หรือยี่ห้อ..."
                    className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  />
                </div>
                {!permissions.canManageEquipment && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    เฉพาะ Admin ที่เพิ่ม/แก้ไข/ลบทะเบียนถังได้
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <select
                  value={buildingFilter}
                  onChange={(e) => {
                    setBuildingFilter(e.target.value);
                    setFloorFilter('all');
                    setDepartmentFilter('all');
                  }}
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="all">ทุกอาคาร ({buildingOptions.length} อาคาร)</option>
                  {buildingOptions.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>

                <select
                  value={floorFilter}
                  onChange={(e) => {
                    setFloorFilter(e.target.value);
                    setDepartmentFilter('all');
                  }}
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="all">ทุกชั้น ({floorOptions.length} ชั้น)</option>
                  {floorOptions.map((fl) => (
                    <option key={fl} value={fl}>
                      {fl}
                    </option>
                  ))}
                </select>

                <select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="all">ทุกแผนก ({departmentOptions.length} แผนก)</option>
                  {departmentOptions.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as ExtinguisherSortBy)}
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="unit_asc">เรียงเลขลำดับ (1 → มาก)</option>
                  <option value="unit_desc">เรียงเลขลำดับ (มาก → 1)</option>
                  <option value="code_asc">เรียงรหัสถัง (ตัวเลข)</option>
                  <option value="building_asc">เรียงอาคาร · ชั้น</option>
                  <option value="expiry_asc">เรียงวันหมดอายุ</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4 whitespace-nowrap">ลำดับ</th>
                    <th className="py-3 px-4 whitespace-nowrap">รหัส / Serial</th>
                    <th className="py-3 px-4 whitespace-nowrap">อาคาร · ชั้น</th>
                    <th className="py-3 px-4 whitespace-nowrap">แผนก / จุดติดตั้ง</th>
                    <th className="py-3 px-4 whitespace-nowrap">ชนิดสารดับเพลิง</th>
                    <th className="py-3 px-4 whitespace-nowrap">ขนาด / ยี่ห้อ</th>
                    <th className="py-3 px-4 whitespace-nowrap">วันหมดอายุ</th>
                    <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                  {filteredExtinguishers.map((ext) => {
                    const statusMeta = EXTINGUISHER_STATUS_META[ext.status];
                    const typeMeta = EXTINGUISHER_TYPE_META[ext.extinguisherType];
                    const floorLabel = extractFloorLabel(ext.floor, ext.floorZone);
                    const deptLabel = extractDepartmentLabel(
                      ext.department,
                      ext.floorZone,
                      ext.building
                    );
                    return (
                      <tr
                        key={ext.id}
                        className={`transition-colors ${
                          statusMeta.rowHighlight ||
                          'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="py-3.5 px-4 font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {String(ext.unitNumber).padStart(2, '0')}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                            {ext.code}
                          </div>
                          <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                            {ext.serialNumber || '-'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {ext.building}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                            {floorLabel}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {deptLabel}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {ext.floorZone || '-'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`text-xs font-semibold ${typeMeta.colorClass}`}>
                            {typeMeta.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono-num text-slate-800 dark:text-slate-200">
                            {ext.capacityLabel}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {ext.brand || '-'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono-num text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {ext.expiryDate || '-'}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`text-xs font-semibold ${statusMeta.textColor}`}>
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3">
                            {permissions.canInspect &&
                              (canUserInspectExtinguisher(ext, currentRole, normalizedZones) ? (
                                <button
                                  type="button"
                                  onClick={() => startInspectForUnit(ext.id)}
                                  className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:underline"
                                >
                                  ตรวจเช็ก
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400 dark:text-slate-500">
                                  นอกเขต
                                </span>
                              ))}
                            {permissions.canManageEquipment && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(ext)}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  แก้ไข
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteHistoryToo(false);
                                    setDeletingExt(ext);
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 dark:text-rose-400 hover:underline"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  ลบ
                                </button>
                              </>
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
        </div>
      )}

      {/* TAB 4: HISTORY & ACKNOWLEDGE */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                บันทึกการตรวจเช็กย้อนหลังและลงชื่อรับทราบผลโดยหัวหน้างาน
              </p>
              <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
                ประวัติการตรวจเช็กเครื่องดับเพลิง ({filteredInspections.length} รายการ)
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
                value={histFilterExtId}
                onChange={(e) => setHistFilterExtId(e.target.value)}
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">ถังดับเพลิงทั้งหมด ({sortedExtinguishers.length} ถัง)</option>
                {sortedExtinguishers.map((ext) => (
                  <option key={ext.id} value={ext.id}>
                    #{String(ext.unitNumber).padStart(2, '0')} {ext.code} — {ext.building} ·{' '}
                    {extractFloorLabel(ext.floor, ext.floorZone)}
                  </option>
                ))}
              </select>

              <select
                value={histFilterInspector}
                onChange={(e) => setHistFilterInspector(e.target.value)}
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">ผู้ลงตรวจทั้งหมด ({historyInspectorOptions.length} คน)</option>
                {historyInspectorOptions.map((name) => (
                  <option key={name} value={name}>
                    ผู้ตรวจ: {name}
                  </option>
                ))}
              </select>

              <select
                value={histFilterResult}
                onChange={(e) =>
                  setHistFilterResult(e.target.value as 'all' | 'normal' | 'abnormal')
                }
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">ผลการตรวจทั้งหมด</option>
                <option value="normal">ผ่านเกณฑ์ปกติ</option>
                <option value="abnormal">พบข้อบกพร่อง</option>
              </select>

              {(histFilterExtId !== 'all' ||
                histFilterInspector !== 'all' ||
                histFilterResult !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setHistFilterExtId('all');
                    setHistFilterInspector('all');
                    setHistFilterResult('all');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 bg-slate-100 dark:bg-slate-800 rounded-lg"
                >
                  <X className="w-3 h-3" />
                  ล้างตัวกรอง
                </button>
              )}
            </div>

            {filteredInspections.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                ยังไม่มีประวัติการตรวจเช็กถังดับเพลิงตามเงื่อนไขที่เลือก
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredInspections.map((rec) => {
                  const statusMeta = EXTINGUISHER_STATUS_META[rec.extinguisherStatus];
                  const checkItems: {
                    label: string;
                    value: ExtinguisherCheckResult;
                  }[] = [
                    { label: 'เกจแรงดัน', value: rec.pressureGaugeCheck },
                    { label: 'สลัก/ซีล', value: rec.safetyPinSealCheck },
                    { label: 'สาย/หัวฉีด', value: rec.hoseNozzleCheck },
                    { label: 'ตัวถัง', value: rec.cylinderBodyCheck },
                    { label: 'จุดติดตั้ง/ป้าย', value: rec.mountAndSignCheck },
                    { label: 'ทางเข้าถึง', value: rec.accessibilityCheck },
                  ];

                  return (
                    <div
                      key={rec.id}
                      className="p-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <button
                            type="button"
                            onClick={() => setHistFilterExtId(rec.extinguisherId)}
                            className="font-mono-num font-semibold text-accent hover:underline"
                            title="คลิกเพื่อกรองประวัติเฉพาะถังนี้"
                          >
                            {rec.extinguisherCode}
                          </button>
                          <span className="text-slate-400">·</span>
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {rec.building}
                          </span>
                          {rec.floorZone && (
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              ({rec.floorZone})
                            </span>
                          )}
                          <span className={`text-xs font-semibold ${statusMeta.textColor}`}>
                            · {statusMeta.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono-num">
                            {rec.inspectionDate} {rec.inspectionTime}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setHistFilterInspector((rec.inspectorName || '').trim())
                            }
                            className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-medium hover:text-accent hover:underline"
                            title="คลิกเพื่อดูประวัติที่ผู้ตรวจคนนี้ลงไว้ทั้งหมด"
                          >
                            <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                            <span>ผู้ลงตรวจ: {rec.inspectorName}</span>
                          </button>
                          <span>
                            ผลรวม:{' '}
                            <strong
                              className={
                                rec.overallResult === 'normal'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }
                            >
                              {rec.overallResult === 'normal' ? 'ผ่านเกณฑ์ปกติ' : 'พบข้อบกพร่อง'}
                            </strong>
                          </span>
                        </div>

                        {/* Linked All 6 Check Item Results */}
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {checkItems.map((item) => {
                            const badgeClass =
                              item.value === 'normal'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-900'
                                : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-900 font-semibold';
                            const valueText =
                              item.value === 'normal' ? 'ปกติ' : 'ผิดปกติ';

                            return (
                              <button
                                key={item.label}
                                type="button"
                                onClick={() => setViewingInspRecord(rec)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border transition-opacity hover:opacity-85 ${badgeClass}`}
                                title="คลิกเพื่อดูรายละเอียดผลการตรวจครบทุกข้อ"
                              >
                                <span>{item.label}:</span>
                                <span>{valueText}</span>
                              </button>
                            );
                          })}
                        </div>

                        {(rec.issueDetails || rec.correctiveAction) && (
                          <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5 pt-0.5">
                            {rec.issueDetails && <div>หมายเหตุ/ปัญหา: {rec.issueDetails}</div>}
                            {rec.correctiveAction && (
                              <div className="text-slate-500 dark:text-slate-400">
                                การแก้ไข: {rec.correctiveAction}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setViewingInspRecord(rec)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          ดูผลครบทุกข้อ
                        </button>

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

      {/* Add / Edit Extinguisher Modal */}
      {formModalMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {formModalMode === 'edit' && editingExt
                    ? `แก้ไขข้อมูลถังดับเพลิง — ${editingExt.code}`
                    : 'เพิ่มถังดับเพลิงใหม่'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ระบุรหัสถัง อาคาร จุดติดตั้ง ชนิดสารดับเพลิง ขนาด และวันหมดอายุ
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFormModalMode(null);
                  setEditingExt(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveExtinguisherModal} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ลำดับ *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={10000}
                    value={fUnitNumber}
                    onChange={(e) => setFUnitNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    รหัสถังดับเพลิง *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS_EXTINGUISHER.code}
                    value={fCode}
                    onChange={(e) => setFCode(e.target.value)}
                    placeholder="เช่น FE-109"
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    อาคาร / สถานที่ติดตั้ง *
                  </label>
                  <input
                    type="text"
                    required
                    list="ext-building-presets"
                    maxLength={FIELD_LIMITS_EXTINGUISHER.building}
                    value={fBuilding}
                    onChange={(e) => setFBuilding(e.target.value)}
                    placeholder="เช่น อาคารผู้ป่วยนอก"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                  <datalist id="ext-building-presets">
                    {buildingOptions.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ชั้น *
                  </label>
                  <input
                    type="text"
                    required
                    list="ext-floor-presets"
                    maxLength={FIELD_LIMITS_EXTINGUISHER.floor}
                    value={fFloor}
                    onChange={(e) => setFFloor(e.target.value)}
                    placeholder="เช่น ชั้น 1"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                  <datalist id="ext-floor-presets">
                    {EXTINGUISHER_FLOOR_PRESETS.map((fl) => (
                      <option key={fl} value={fl} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    แผนก / หน่วยงาน *
                  </label>
                  <input
                    type="text"
                    required
                    list="ext-department-presets"
                    maxLength={FIELD_LIMITS_EXTINGUISHER.department}
                    value={fDepartment}
                    onChange={(e) => setFDepartment(e.target.value)}
                    placeholder="เช่น ห้องฉุกเฉิน (ER)"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                  <datalist id="ext-department-presets">
                    {departmentOptions.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    จุดติดตั้งเฉพาะ (รายละเอียดเพิ่มเติม)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS_EXTINGUISHER.floorZone}
                    value={fFloorZone}
                    onChange={(e) => setFFloorZone(e.target.value)}
                    placeholder="เช่น หน้าห้องตรวจหัวใจ ฝั่งลิฟต์โดยสาร"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ชนิดสารดับเพลิง *
                  </label>
                  <select
                    value={fType}
                    onChange={(e) => setFType(e.target.value as ExtinguisherType)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    {(Object.keys(EXTINGUISHER_TYPE_META) as ExtinguisherType[]).map(
                      (typeKey) => (
                        <option key={typeKey} value={typeKey}>
                          {EXTINGUISHER_TYPE_META[typeKey].label}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ขนาดถัง *
                  </label>
                  <input
                    type="text"
                    required
                    list="ext-capacity-presets"
                    maxLength={FIELD_LIMITS_EXTINGUISHER.capacityLabel}
                    value={fCapacity}
                    onChange={(e) => setFCapacity(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                  <datalist id="ext-capacity-presets">
                    {EXTINGUISHER_CAPACITY_PRESETS.map((cap) => (
                      <option key={cap} value={cap} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ยี่ห้อ
                  </label>
                  <input
                    type="text"
                    list="ext-brand-presets"
                    maxLength={FIELD_LIMITS_EXTINGUISHER.brand}
                    value={fBrand}
                    onChange={(e) => setFBrand(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                  <datalist id="ext-brand-presets">
                    {EXTINGUISHER_BRAND_PRESETS.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    หมายเลขซีเรียล (Serial No.)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS_EXTINGUISHER.serialNumber}
                    value={fSerial}
                    onChange={(e) => setFSerial(e.target.value)}
                    placeholder="เช่น SRN-FE-2609"
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    วันหมดอายุ / กำหนดอัดน้ำยา
                  </label>
                  <input
                    type="date"
                    value={fExpiry}
                    onChange={(e) => setFExpiry(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    สถานะปัจจุบัน
                  </label>
                  <select
                    value={fStatus}
                    onChange={(e) =>
                      setFStatus(e.target.value as ExtinguisherStatus)
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="ready">พร้อมใช้งาน</option>
                    <option value="needs_attention">ต้องเฝ้าระวัง / แก้ไข</option>
                    <option value="expired">หมดอายุ / แรงดันตก</option>
                    <option value="maintenance">ส่งอัดน้ำยา / ซ่อมบำรุง</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  หมายเหตุ
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS_EXTINGUISHER.notes}
                  value={fNotes}
                  onChange={(e) => setFNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFormModalMode(null);
                    setEditingExt(null);
                  }}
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
                    : 'เพิ่มถังดับเพลิง'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Extinguisher Confirmation Modal */}
      {deletingExt && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  ยืนยันการลบถังดับเพลิง
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  ต้องการลบ{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {deletingExt.code}
                  </span>{' '}
                  ({deletingExt.building}) ออกจากทะเบียนใช่หรือไม่?
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteHistoryToo}
                onChange={(e) => setDeleteHistoryToo(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>ลบประวัติการตรวจเช็กทั้งหมดของถังดับเพลิงนี้ด้วย</span>
            </label>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingExt(null)}
                disabled={actionBusy}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteExt}
                disabled={actionBusy}
                className="px-4 py-2 text-sm font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50"
              >
                {actionBusy ? 'กำลังลบ...' : 'ยืนยันลบถังดับเพลิง'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Inspection Detail Modal (Linked Inspector & All 6 Check Results) */}
      {viewingInspRecord && (() => {
        const rec =
          inspections.find((r) => r.id === viewingInspRecord.id) ||
          viewingInspRecord;
        const statusMeta = EXTINGUISHER_STATUS_META[rec.extinguisherStatus];
        const detailChecks: {
          no: number;
          label: string;
          desc: string;
          value: ExtinguisherCheckResult;
        }[] = [
          {
            no: 1,
            label: 'เกจวัดแรงดัน (Pressure Gauge)',
            desc: 'เข็มวัดแรงดันชี้ในแถบสีเขียว (หรือชั่งน้ำหนักกรณีถัง CO2)',
            value: rec.pressureGaugeCheck,
          },
          {
            no: 2,
            label: 'สลักนิรภัยและสายรัดซีล (Safety Pin & Seal)',
            desc: 'สลักนิรภัยอยู่ครบ สายซีลพลาสติกไม่ขาดหรือหลุด',
            value: rec.safetyPinSealCheck,
          },
          {
            no: 3,
            label: 'สายฉีดและหัวฉีด (Hose & Nozzle)',
            desc: 'สายไม่แตกร้าว เปื่อย บวม ไม่อุดตัน และข้อต่อแน่นหนา',
            value: rec.hoseNozzleCheck,
          },
          {
            no: 4,
            label: 'ตัวถังและฉลากวิธีใช้งาน (Cylinder Body & Label)',
            desc: 'ตัวถังไม่บุบ ไม่เป็นสนิมรุนแรง ฉลากวิธีใช้และวันหมดอายุอ่านได้ชัด',
            value: rec.cylinderBodyCheck,
          },
          {
            no: 5,
            label: 'ขาแขวน / ตู้เก็บ และป้ายสัญลักษณ์ (Mount & Sign)',
            desc: 'แขวนในระดับมาตรฐาน มั่นคง มีป้ายชี้ตำแหน่งชัดเจน',
            value: rec.mountAndSignCheck,
          },
          {
            no: 6,
            label: 'พื้นที่โดยรอบและการเข้าถึง (Accessibility)',
            desc: 'ไม่มีสิ่งของวางกีดขวาง สามารถหยิบใช้งานฉุกเฉินได้ทันที',
            value: rec.accessibilityCheck,
          },
        ];

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    รายละเอียดผลการตรวจเช็ก —{' '}
                    <span className="font-mono-num">{rec.extinguisherCode}</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {rec.building} · {extractFloorLabel(rec.floor, rec.floorZone)} ·{' '}
                    {extractDepartmentLabel(rec.department, rec.floorZone, rec.building)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingInspRecord(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                  aria-label="ปิดหน้าต่าง"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                {/* Linked Inspector & Meta */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 text-xs">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">ผู้ลงบันทึก / ผู้ตรวจ</div>
                    <button
                      type="button"
                      onClick={() => {
                        setHistFilterInspector((rec.inspectorName || '').trim());
                        setViewingInspRecord(null);
                      }}
                      className="mt-0.5 inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      {rec.inspectorName}
                    </button>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">วันและเวลาที่ตรวจ</div>
                    <div className="mt-0.5 font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                      {rec.inspectionDate} {rec.inspectionTime}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">ชนิดและขนาด</div>
                    <div className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                      {EXTINGUISHER_TYPE_META[rec.extinguisherType].label} ({rec.capacityLabel})
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">สถานะถัง / ผลตรวจรวม</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      <span className={`font-semibold ${statusMeta.textColor}`}>
                        {statusMeta.label}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span
                        className={`font-semibold ${
                          rec.overallResult === 'normal'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {rec.overallResult === 'normal' ? 'ผ่านเกณฑ์ปกติ' : 'พบข้อบกพร่อง'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* All 6 Checklist Items */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    ผลการตรวจเช็กครบทุกข้อ (6 รายการ)
                  </h3>
                  <div className="border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-200 dark:divide-slate-700 overflow-hidden">
                    {detailChecks.map((item) => {
                      const badgeStyle =
                        item.value === 'normal'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-900'
                          : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-900';
                      const valueLabel =
                        item.value === 'normal' ? 'ปกติ' : 'ผิดปกติ';

                      return (
                        <div
                          key={item.no}
                          className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-slate-900"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {item.no}. {item.label}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {item.desc}
                            </div>
                          </div>
                          <span
                            className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border shrink-0 self-start sm:self-center ${badgeStyle}`}
                          >
                            {valueLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Issues & Corrective Action */}
                {(rec.issueDetails || rec.correctiveAction) && (
                  <div className="space-y-2 text-xs bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5">
                    {rec.issueDetails && (
                      <div>
                        <div className="font-semibold text-slate-700 dark:text-slate-300">
                          รายละเอียดปัญหาที่พบ
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                          {rec.issueDetails}
                        </p>
                      </div>
                    )}
                    {rec.correctiveAction && (
                      <div>
                        <div className="font-semibold text-slate-700 dark:text-slate-300">
                          การแก้ไขเบื้องต้น / แผนดำเนินการ
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                          {rec.correctiveAction}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Linked Acknowledgement Status */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-xs">
                    <span className="text-slate-500 dark:text-slate-400">การรับทราบผล: </span>
                    {rec.acknowledgedStatus === 'acknowledged' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        รับทราบแล้วโดย {rec.acknowledgedBy}
                      </span>
                    ) : (
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        รอหัวหน้างานรับทราบ
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {rec.acknowledgedStatus !== 'acknowledged' &&
                      permissions.canAcknowledge && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={async () => {
                            await onAcknowledgeInspection(rec.id, defaultStaffName);
                          }}
                          className="px-3.5 py-2 text-xs font-medium rounded-lg btn-accent disabled:opacity-50"
                        >
                          ลงชื่อรับทราบผล
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => setViewingInspRecord(null)}
                      className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700"
                    >
                      ปิด
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Delete Inspection Confirmation Modal */}
      {deletingInspId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-sm w-full p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              ลบประวัติการตรวจเช็กนี้?
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              รายการตรวจเช็กถังดับเพลิงที่เลือกจะถูกลบออกจากระบบอย่างถาวร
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
