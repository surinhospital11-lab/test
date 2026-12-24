import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Columns3,
  Database,
  Droplets,
  LayoutGrid,
  Search,
  Table2,
  Wrench,
} from 'lucide-react';
import { RolePermissions } from '../data/roles';
import {
  FUEL_STATUS_META,
  MACHINE_STATUS_LABELS,
} from '../data/surinGenerators';
import { FuelStatus, Generator, HospitalSettings } from '../types/generator';
import { compareByUnitAndCode, compareNaturalText } from '../utils/naturalSort';

interface DashboardViewProps {
  generators: Generator[];
  inspectionsCount: number;
  settings: HospitalSettings;
  permissions: RolePermissions;
  needsCloudSeed: boolean;
  missingHistoricalCount?: number;
  legacyInspectionsCount?: number;
  actionBusy: boolean;
  onSeedCloud: () => void;
  onImportHistorical?: () => void;
  onReplaceWithHistorical?: () => void;
  onStartInspection: (generatorId: string) => void;
  onEditGenerator: (generatorId: string) => void;
  onOpenRefill: (generatorId: string) => void;
}

type FilterKey = 'all' | 'attention' | 'sufficient' | 'invalid';
type ViewMode = 'table' | 'cards' | 'board' | 'grouped';
type GroupByMode = 'brand' | 'building';

export const DashboardView: React.FC<DashboardViewProps> = ({
  generators,
  inspectionsCount,
  settings,
  permissions,
  needsCloudSeed,
  missingHistoricalCount = 0,
  legacyInspectionsCount = 0,
  actionBusy,
  onSeedCloud,
  onImportHistorical,
  onReplaceWithHistorical,
  onStartInspection,
  onEditGenerator,
  onOpenRefill,
}) => {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [groupBy, setGroupBy] = useState<GroupByMode>('brand');

  const metrics = useMemo(() => {
    const totalUnits = generators.length;
    const totalCapacity = generators.reduce((sum, g) => sum + g.tankCapacityLiters, 0);
    const sufficientCount = generators.filter((g) => g.fuelStatus === 'sufficient').length;
    const watchCount = generators.filter((g) => g.fuelStatus === 'watch').length;
    const refillCount = generators.filter((g) => g.fuelStatus === 'refill').length;
    const urgentCount = generators.filter((g) => g.fuelStatus === 'urgent').length;
    const invalidCount = generators.filter((g) => g.fuelStatus === 'invalid_data').length;
    const attentionUnits = generators.filter((g) =>
      ['urgent', 'refill', 'watch', 'invalid_data'].includes(g.fuelStatus)
    );

    return {
      totalUnits,
      totalCapacity,
      sufficientCount,
      watchCount,
      refillCount,
      urgentCount,
      invalidCount,
      attentionUnits,
    };
  }, [generators]);

  const filteredGenerators = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return generators
      .filter((g) => {
        const matchesFilter =
          filter === 'all'
            ? true
            : filter === 'attention'
            ? ['urgent', 'refill', 'watch', 'invalid_data'].includes(g.fuelStatus)
            : filter === 'sufficient'
            ? g.fuelStatus === 'sufficient'
            : g.fuelStatus === 'invalid_data';

        if (!matchesFilter) return false;
        if (!q) return true;
        return (
          g.name.toLowerCase().includes(q) ||
          g.building.toLowerCase().includes(q) ||
          g.powerRating.toLowerCase().includes(q) ||
          (g.brand || '').toLowerCase().includes(q)
        );
      })
      .sort(compareByUnitAndCode);
  }, [generators, filter, searchTerm]);

  const boardColumns = useMemo(() => {
    return [
      {
        id: 'critical',
        title: 'เร่งด่วน / ตรวจสอบข้อมูล',
        subtitle: `ต่ำกว่า ${settings.refillThreshold}% หรือค่าเกินถัง`,
        units: filteredGenerators.filter(
          (g) => g.fuelStatus === 'urgent' || g.fuelStatus === 'invalid_data'
        ),
        headerColor: 'text-red-700 dark:text-red-400',
      },
      {
        id: 'watch',
        title: 'เฝ้าระวัง / ควรเติมน้ำมัน',
        subtitle: `${settings.refillThreshold}–${settings.sufficientThreshold - 1}%`,
        units: filteredGenerators.filter(
          (g) => g.fuelStatus === 'watch' || g.fuelStatus === 'refill'
        ),
        headerColor: 'text-amber-700 dark:text-amber-400',
      },
      {
        id: 'sufficient',
        title: 'ปริมาณเพียงพอ (ปกติ)',
        subtitle: `ตั้งแต่ ${settings.sufficientThreshold}% ขึ้นไป`,
        units: filteredGenerators.filter(
          (g) => g.fuelStatus === 'sufficient' || g.fuelStatus === 'pending'
        ),
        headerColor: 'text-emerald-700 dark:text-emerald-400',
      },
    ];
  }, [filteredGenerators, settings]);

  const groupedUnits = useMemo(() => {
    const map = new Map<string, Generator[]>();
    for (const g of filteredGenerators) {
      const key =
        groupBy === 'brand'
          ? g.brand || 'ยังไม่ระบุยี่ห้อ'
          : g.building || 'ยังไม่ระบุอาคาร';
      const existing = map.get(key) || [];
      existing.push(g);
      map.set(key, existing);
    }
    return Array.from(map.entries())
      .map(
        ([k, units]) =>
          [k, [...units].sort(compareByUnitAndCode)] as [string, Generator[]]
      )
      .sort((a, b) => {
        if (b[1].length !== a[1].length) return b[1].length - a[1].length;
        return compareNaturalText(a[0], b[0]);
      });
  }, [filteredGenerators, groupBy]);

  const renderStatusIcon = (status: FuelStatus) => {
    if (status === 'sufficient')
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    if (status === 'watch')
      return <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
    if (status === 'refill')
      return <Droplets className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />;
    return <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />;
  };

  return (
    <div className="space-y-8">
      {/* Institutional Context Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {settings.hospitalName} · {settings.departmentName}
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
            ภาพรวมปริมาณน้ำมันเชื้อเพลิงเครื่องกำเนิดไฟฟ้าสำรอง
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
          <span>เกณฑ์มาตรฐาน:</span>
          <span className="font-medium text-emerald-700 dark:text-emerald-400">
            เพียงพอ ≥{settings.sufficientThreshold}%
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-amber-700 dark:text-amber-400">
            เฝ้าระวัง {settings.watchThreshold}–{settings.sufficientThreshold - 1}%
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-orange-700 dark:text-orange-400">
            ควรเติม {settings.refillThreshold}–{settings.watchThreshold - 1}%
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-red-700 dark:text-red-400">
            เร่งด่วน &lt;{settings.refillThreshold}%
          </span>
        </div>
      </div>

      {/* First-Time Cloud Seeding Action Bar */}
      {needsCloudSeed && (
        <div className="bg-accent-soft border border-accent-soft rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-accent shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {permissions.canSeedDatabase
                  ? 'พร้อมเริ่มต้นฐานข้อมูลโรงพยาบาลสุรินทร์ (10 เครื่อง)'
                  : 'กำลังแสดงข้อมูลทะเบียนตั้งต้น 10 เครื่อง (รอผู้ดูแลระบบนำเข้าฐานข้อมูลกลาง)'}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {permissions.canSeedDatabase
                  ? 'กดปุ่มด้านขวาเพื่อบันทึกข้อมูลเครื่องกำเนิดไฟฟ้าทั้ง 10 เครื่องพร้อมยี่ห้อและรายชื่ออาคารลงฐานข้อมูลถาวรครั้งแรก'
                  : 'กรุณาแจ้งผู้ดูแลระบบ (Admin) กดนำเข้าทะเบียนตั้งต้นเพื่อให้ทุกบัญชีบันทึกข้อมูลร่วมกันแบบเรียลไทม์'}
              </p>
            </div>
          </div>
          {permissions.canSeedDatabase && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={onSeedCloud}
              className="px-4 py-2 text-sm font-medium rounded-lg btn-accent disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {actionBusy ? 'กำลังนำเข้าข้อมูล...' : 'นำเข้าทะเบียนตั้งต้น 10 เครื่อง'}
            </button>
          )}
        </div>
      )}

      {/* Historical Inspections Cloud Import / Replace Shortcut */}
      {!needsCloudSeed &&
        permissions.canInspect &&
        (missingHistoricalCount > 0 || (permissions.canDeleteInspections && legacyInspectionsCount > 0)) && (
          <div className="bg-accent-soft border border-accent/30 rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Database className="w-5 h-5 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {legacyInspectionsCount > 0
                    ? `พบข้อมูลเก่าในระบบ ${legacyInspectionsCount} รายการ และข้อมูลตรวจเช็กย้อนหลัง 176 รายการ (ส.ค.–ธ.ค. 2569)`
                    : `พบประวัติตรวจเช็กย้อนหลัง ${missingHistoricalCount} รายการ (ส.ค.–ธ.ค. 2569)`}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {permissions.canDeleteInspections
                    ? 'สามารถกดปุ่มด้านขวาเพื่อลบข้อมูลเก่าทั้งหมดทิ้ง แล้วนำเข้าข้อมูลจริงจากแบบฟอร์มทั้ง 176 รายการแทนที่ทันที'
                    : 'บันทึกการตรวจย้อนหลังจาก Google Forms ของเจ้าหน้าที่ทั้ง 3 ท่าน พร้อมนำเข้าสู่ฐานข้อมูล Firebase ในคลิกเดียว'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {permissions.canDeleteInspections && onReplaceWithHistorical && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={onReplaceWithHistorical}
                  className="px-4 py-2 text-xs sm:text-sm font-medium rounded-lg btn-accent disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  {actionBusy ? 'กำลังดำเนินการ...' : 'ลบข้อมูลเก่าและนำเข้า 176 รายการ'}
                </button>
              )}
              {missingHistoricalCount > 0 && onImportHistorical && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={onImportHistorical}
                  className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  {actionBusy ? 'กำลังนำเข้าข้อมูล...' : `นำเข้าเฉพาะที่ขาด (${missingHistoricalCount})`}
                </button>
              )}
            </div>
          </div>
        )}

      {/* 4-Column Flat KPI Strip */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            เครื่องกำเนิดไฟฟ้าทั้งหมด
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-slate-900 dark:text-slate-100 font-mono-num">
              {metrics.totalUnits}
            </span>
            <span className="text-sm text-slate-500 dark:text-slate-400">เครื่อง</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 font-mono-num">
            ความจุถังรวม {metrics.totalCapacity.toLocaleString()} ลิตร
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            ปริมาณเพียงพอ (≥{settings.sufficientThreshold}%)
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-emerald-700 dark:text-emerald-400 font-mono-num">
              {metrics.sufficientCount}
            </span>
            <span className="text-sm text-slate-500 dark:text-slate-400">เครื่อง</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 font-mono-num">
            บันทึกตรวจสะสม {inspectionsCount} รายการ
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            เฝ้าระวัง / ควรเติมน้ำมัน
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold text-amber-700 dark:text-amber-400 font-mono-num">
              {metrics.watchCount + metrics.refillCount}
            </span>
            <span className="text-sm text-slate-500 dark:text-slate-400">เครื่อง</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            เฝ้าระวัง {metrics.watchCount} · ควรเติม {metrics.refillCount}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            เร่งด่วน / ตรวจสอบข้อมูล
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-3xl font-semibold font-mono-num ${
                metrics.urgentCount + metrics.invalidCount > 0
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {metrics.urgentCount + metrics.invalidCount}
            </span>
            <span className="text-sm text-slate-500 dark:text-slate-400">รายการ</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            เร่งด่วน {metrics.urgentCount} · ข้อมูลผิดปกติ {metrics.invalidCount}
          </p>
        </div>
      </section>

      {/* Priority Attention & Data Anomaly Section */}
      {metrics.attentionUnits.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                รายการที่ต้องติดตามและข้อสังเกตจากข้อมูล
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                เครื่องที่มีระดับน้ำมันต่ำกว่า {settings.sufficientThreshold}% หรือพบค่าเกินความจุถังที่ต้องตรวจสอบก่อนใช้งานจริง
              </p>
            </div>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 font-mono-num">
              ทั้งหมด {metrics.attentionUnits.length} เครื่อง
            </span>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {metrics.attentionUnits.map((unit) => {
              const meta = FUEL_STATUS_META[unit.fuelStatus];
              const isAnomaly = unit.fuelStatus === 'invalid_data';
              return (
                <div
                  key={unit.id}
                  className={`px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                    isAnomaly ? 'bg-rose-50/60 dark:bg-rose-950/30' : 'bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      {renderStatusIcon(unit.fuelStatus)}
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {unit.name}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-700 dark:text-slate-200 font-medium">
                        {unit.building}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600 dark:text-slate-300">{unit.brand}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400 font-mono-num">
                        {unit.powerRating}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {isAnomaly ? (
                        <>
                          <span className="font-semibold text-rose-800 dark:text-rose-400">
                            พบข้อมูลผิดปกติ:
                          </span>{' '}
                          ความจุถังระบุ{' '}
                          <span className="font-mono-num">
                            {unit.tankCapacityLiters.toLocaleString()}
                          </span>{' '}
                          ลิตร แต่ปริมาณน้ำมันคงเหลือระบุ{' '}
                          <span className="font-mono-num">
                            {unit.currentFuelLiters.toLocaleString()}
                          </span>{' '}
                          ลิตร (คิดเป็น{' '}
                          <span className="font-mono-num font-semibold">
                            {unit.fuelPercent.toFixed(2)}%
                          </span>
                          ) · ตรวจล่าสุด {unit.lastCheckedAt}
                        </>
                      ) : (
                        <>
                          คงเหลือ{' '}
                          <span className="font-mono-num font-medium text-slate-900 dark:text-slate-100">
                            {unit.currentFuelLiters.toLocaleString()} /{' '}
                            {unit.tankCapacityLiters.toLocaleString()} ลิตร
                          </span>{' '}
                          (
                          <span className={`font-mono-num font-semibold ${meta.textColor}`}>
                            {unit.fuelPercent.toFixed(2)}%
                          </span>{' '}
                          — {meta.label}) · ตรวจล่าสุด {unit.lastCheckedAt}
                        </>
                      )}
                    </p>
                  </div>

                  {(permissions.canInspect || permissions.canRefill || permissions.canEditSpecs) && (
                    <div className="flex items-center gap-2 shrink-0">
                      {isAnomaly ? (
                        permissions.canEditSpecs && (
                          <button
                            type="button"
                            onClick={() => onEditGenerator(unit.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-800 dark:text-rose-300 bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-800 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors whitespace-nowrap"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            แก้ไขความจุ / ตัวเลข
                          </button>
                        )
                      ) : (
                        permissions.canRefill && (
                          <button
                            type="button"
                            onClick={() => onOpenRefill(unit.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                          >
                            <Droplets className="w-3.5 h-3.5" />
                            บันทึกเติมน้ำมัน
                          </button>
                        )
                      )}
                      {permissions.canInspect && (
                        <button
                          type="button"
                          onClick={() => onStartInspection(unit.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent transition-colors whitespace-nowrap"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          ตรวจเช็กใหม่
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Multi-View Generator Display Section */}
      <section className="space-y-4">
        {/* Filter + Search + Multi-View Switcher Toolbar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Status Filter Segmented Control */}
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  { key: 'all', label: `ทั้งหมด (${generators.length})` },
                  { key: 'attention', label: `ต้องติดตาม (${metrics.attentionUnits.length})` },
                  { key: 'sufficient', label: `เพียงพอ (${metrics.sufficientCount})` },
                  { key: 'invalid', label: `ข้อมูลผิดปกติ (${metrics.invalidCount})` },
                ] as { key: FilterKey; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filter === tab.key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหาเครื่อง ยี่ห้อ หรืออาคาร..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-accent"
              />
            </div>
          </div>

          {/* Multi-View Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              มุมมอง:
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  { id: 'table', label: 'ตาราง', icon: Table2 },
                  { id: 'cards', label: 'การ์ดถังน้ำมัน', icon: LayoutGrid },
                  { id: 'board', label: 'บอร์ดสถานะ', icon: Columns3 },
                  { id: 'grouped', label: 'จัดกลุ่ม', icon: Building2 },
                ] as { id: ViewMode; label: string; icon: typeof Table2 }[]
              ).map((v) => {
                const Icon = v.icon;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setViewMode(v.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      viewMode === v.id
                        ? 'bg-white dark:bg-slate-900 text-accent shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{v.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* VIEW 1: TABLE VIEW */}
        {viewMode === 'table' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4 whitespace-nowrap">เครื่องกำเนิดไฟฟ้า</th>
                    <th className="py-3 px-4 whitespace-nowrap">ชื่ออาคาร / สถานที่ตั้ง</th>
                    <th className="py-3 px-4 whitespace-nowrap">ยี่ห้อ / ขนาดเครื่อง</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">คงเหลือ / ความจุ (ลิตร)</th>
                    <th className="py-3 px-4 whitespace-nowrap w-44">ระดับน้ำมัน (%)</th>
                    <th className="py-3 px-4 whitespace-nowrap">สถานะน้ำมัน</th>
                    <th className="py-3 px-4 whitespace-nowrap">ตรวจเช็กล่าสุด</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">ดำเนินการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                  {filteredGenerators.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-10 px-6 text-center text-slate-500 dark:text-slate-400"
                      >
                        ไม่พบรายการเครื่องกำเนิดไฟฟ้าที่ตรงกับเงื่อนไขการค้นหา
                      </td>
                    </tr>
                  ) : (
                    filteredGenerators.map((gen) => {
                      const meta = FUEL_STATUS_META[gen.fuelStatus];
                      const barWidth =
                        gen.fuelStatus === 'invalid_data'
                          ? 100
                          : Math.min(100, Math.max(0, gen.fuelPercent));
                      return (
                        <tr
                          key={gen.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            <div>{gen.name}</div>
                            <div className="text-xs font-normal text-slate-500 dark:text-slate-400">
                              {MACHINE_STATUS_LABELS[gen.machineStatus]}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200 min-w-[180px]">
                            {gen.building}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {gen.brand}
                            </div>
                            <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                              {gen.powerRating}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-num whitespace-nowrap">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {gen.currentFuelLiters.toLocaleString()}
                            </span>
                            <span className="text-slate-400"> / </span>
                            <span className="text-slate-600 dark:text-slate-400">
                              {gen.tankCapacityLiters.toLocaleString()}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${meta.barColor}`}
                                  style={{ width: `${barWidth}%` }}
                                />
                              </div>
                              <span
                                className={`text-xs font-semibold font-mono-num w-14 text-right ${meta.textColor}`}
                              >
                                {gen.fuelPercent.toFixed(gen.fuelPercent % 1 === 0 ? 0 : 2)}%
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
                              {renderStatusIcon(gen.fuelStatus)}
                              <span className={meta.textColor}>{meta.label}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400 font-mono-num whitespace-nowrap">
                            {gen.lastCheckedAt}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            {permissions.canInspect ? (
                              <button
                                type="button"
                                onClick={() => onStartInspection(gen.id)}
                                className="text-xs font-medium text-accent hover:underline"
                              >
                                บันทึกตรวจเช็ก
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400 dark:text-slate-500">ดูอย่างเดียว</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW 2: FUEL TANK CARD GRID VIEW */}
        {viewMode === 'cards' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredGenerators.length === 0 ? (
              <div className="col-span-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-10 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
                ไม่พบรายการเครื่องกำเนิดไฟฟ้าที่ตรงกับเงื่อนไขการค้นหา
              </div>
            ) : (
              filteredGenerators.map((gen) => {
                const meta = FUEL_STATUS_META[gen.fuelStatus];
                const barWidth =
                  gen.fuelStatus === 'invalid_data'
                    ? 100
                    : Math.min(100, Math.max(0, gen.fuelPercent));
                return (
                  <article
                    key={gen.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                            {gen.name}
                          </h3>
                          <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5 truncate">
                            {gen.building}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            <span>{gen.brand}</span>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono-num">{gen.powerRating}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{MACHINE_STATUS_LABELS[gen.machineStatus]}</span>
                          </p>
                        </div>
                        <div className="inline-flex items-center gap-1 text-xs font-semibold shrink-0">
                          {renderStatusIcon(gen.fuelStatus)}
                          <span className={meta.textColor}>{meta.shortLabel}</span>
                        </div>
                      </div>

                      {/* Tank Gauge Visual */}
                      <div className="pt-1 space-y-1.5">
                        <div className="flex items-baseline justify-between">
                          <span className={`text-2xl font-semibold font-mono-num ${meta.textColor}`}>
                            {gen.fuelPercent.toFixed(gen.fuelPercent % 1 === 0 ? 0 : 2)}%
                          </span>
                          <span className="text-xs font-mono-num text-slate-600 dark:text-slate-400">
                            <strong className="text-slate-900 dark:text-slate-100">
                              {gen.currentFuelLiters.toLocaleString()}
                            </strong>{' '}
                            / {gen.tankCapacityLiters.toLocaleString()} ลิตร
                          </span>
                        </div>
                        <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${meta.barColor}`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 dark:text-slate-400 font-mono-num truncate">
                        {gen.lastCheckedAt}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        {permissions.canEditSpecs && (
                          <button
                            type="button"
                            onClick={() => onEditGenerator(gen.id)}
                            className="font-medium text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            แก้ไข
                          </button>
                        )}
                        {permissions.canInspect && (
                          <button
                            type="button"
                            onClick={() => onStartInspection(gen.id)}
                            className="font-medium text-accent hover:underline"
                          >
                            ตรวจเช็ก
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* VIEW 3: STATUS BOARD (KANBAN TRIAGE) */}
        {viewMode === 'board' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
            {boardColumns.map((col) => (
              <div
                key={col.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between gap-2">
                  <div>
                    <h3 className={`text-sm font-semibold ${col.headerColor}`}>{col.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{col.subtitle}</p>
                  </div>
                  <span className="text-sm font-semibold font-mono-num text-slate-700 dark:text-slate-200">
                    {col.units.length}
                  </span>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {col.units.length === 0 ? (
                    <div className="py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      ไม่มีเครื่องในสถานะนี้
                    </div>
                  ) : (
                    col.units.map((unit) => {
                      const meta = FUEL_STATUS_META[unit.fuelStatus];
                      return (
                        <div key={unit.id} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {unit.name} · {unit.building}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {unit.brand} · <span className="font-mono-num">{unit.powerRating}</span>
                              </div>
                            </div>
                            <span className={`text-sm font-semibold font-mono-num shrink-0 ${meta.textColor}`}>
                              {unit.fuelPercent.toFixed(unit.fuelPercent % 1 === 0 ? 0 : 1)}%
                            </span>
                          </div>
                          <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${meta.barColor}`}
                              style={{
                                width: `${
                                  unit.fuelStatus === 'invalid_data'
                                    ? 100
                                    : Math.min(100, Math.max(0, unit.fuelPercent))
                                }%`,
                              }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono-num text-slate-600 dark:text-slate-400">
                              {unit.currentFuelLiters.toLocaleString()} /{' '}
                              {unit.tankCapacityLiters.toLocaleString()} ลิตร
                            </span>
                            {unit.fuelStatus === 'invalid_data' ? (
                              permissions.canEditSpecs && (
                                <button
                                  type="button"
                                  onClick={() => onEditGenerator(unit.id)}
                                  className="font-medium text-accent hover:underline"
                                >
                                  แก้ไขข้อมูล
                                </button>
                              )
                            ) : (
                              permissions.canInspect && (
                                <button
                                  type="button"
                                  onClick={() => onStartInspection(unit.id)}
                                  className="font-medium text-accent hover:underline"
                                >
                                  ตรวจเช็ก
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* VIEW 4: GROUPED VIEW (BY BRAND OR BUILDING) */}
        {viewMode === 'grouped' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                จัดกลุ่มเครื่องกำเนิดไฟฟ้าเพื่อดูภาพรวมความจุน้ำมันสำรองแยกตามยี่ห้อหรืออาคาร
              </p>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setGroupBy('brand')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    groupBy === 'brand'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  แยกตามยี่ห้อเครื่อง
                </button>
                <button
                  type="button"
                  onClick={() => setGroupBy('building')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    groupBy === 'building'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  แยกตามอาคาร
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {groupedUnits.map(([groupName, units]) => {
                const groupCap = units.reduce((acc, u) => acc + u.tankCapacityLiters, 0);
                const groupFuel = units.reduce(
                  (acc, u) => acc + (u.fuelStatus === 'invalid_data' ? 0 : u.currentFuelLiters),
                  0
                );
                return (
                  <div
                    key={groupName}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                  >
                    <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {groupName}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                          {units.length} เครื่อง · คงเหลือ {groupFuel.toLocaleString()} /{' '}
                          {groupCap.toLocaleString()} ลิตร
                        </p>
                      </div>
                    </div>
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {units.map((u) => {
                        const meta = FUEL_STATUS_META[u.fuelStatus];
                        return (
                          <div
                            key={u.id}
                            className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {u.name} ·{' '}
                                <span className="font-normal text-slate-600 dark:text-slate-300">
                                  {groupBy === 'brand' ? u.building : u.brand}
                                </span>
                              </div>
                              <div className="text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                                {u.powerRating} · {u.currentFuelLiters.toLocaleString()} /{' '}
                                {u.tankCapacityLiters.toLocaleString()} ลิตร
                              </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className={`font-mono-num font-semibold ${meta.textColor}`}>
                                {u.fuelPercent.toFixed(u.fuelPercent % 1 === 0 ? 0 : 1)}%
                              </span>
                              {permissions.canInspect && (
                                <button
                                  type="button"
                                  onClick={() => onStartInspection(u.id)}
                                  className="font-medium text-accent hover:underline"
                                >
                                  ตรวจเช็ก
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
