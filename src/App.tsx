import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarDays,
  ClipboardCheck,
  FileSpreadsheet,
  Flame,
  Fuel,
  Gauge,
  History,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  Moon,
  Palette,
  Server,
  ShieldCheck,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { BuildingRegistryView } from './components/BuildingRegistryView';
import { DashboardView } from './components/DashboardView';
import { DisplaySettingsView } from './components/DisplaySettingsView';
import {
  ElectricalDutyModuleView,
  ElectricalDutySubTab,
} from './components/ElectricalDutyModuleView';
import {
  ExtinguisherModuleView,
  ExtinguisherSubTab,
} from './components/ExtinguisherModuleView';
import {
  FirePumpModuleView,
  FirePumpSubTab,
} from './components/FirePumpModuleView';
import { HistoryView } from './components/HistoryView';
import { InspectionFormView } from './components/InspectionFormView';
import { LoginView, SuspendedView } from './components/LoginView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallControls';
import { RegistryView } from './components/RegistryView';
import { ReportsAndSheetsView } from './components/ReportsAndSheetsView';
import { SuccessConfettiModal } from './components/SuccessConfettiModal';
import { UsersPermissionsView } from './components/UsersPermissionsView';
import { formatAccountIdentifier, ROLE_META } from './data/roles';
import { useBuildingSystem } from './hooks/useBuildingSystem';
import { useDisplaySettings } from './hooks/useDisplaySettings';
import { useElectricalDutySystem } from './hooks/useElectricalDutySystem';
import { useExtinguisherSystem } from './hooks/useExtinguisherSystem';
import { useFirePumpSystem } from './hooks/useFirePumpSystem';
import { useFuelSystem } from './hooks/useFuelSystem';
import { ThemeMode } from './types/generator';
import { maskEmail } from './utils/displaySettings';

type ActiveModule =
  | 'generators'
  | 'extinguishers'
  | 'electrical'
  | 'firepumps'
  | 'buildings'
  | 'permissions'
  | 'display';
type GeneratorSubTab = 'dashboard' | 'inspect' | 'registry' | 'history' | 'reports';

const THEME_OPTIONS: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'สว่าง', icon: Sun },
  { id: 'dark', label: 'มืด', icon: Moon },
  { id: 'emerald', label: 'มรกต สธ.', icon: Leaf },
];

const GENERATOR_SUB_TABS: {
  id: GeneratorSubTab;
  label: string;
  breadcrumb: string;
  icon: typeof LayoutDashboard;
  requiresInspect?: boolean;
}[] = [
  {
    id: 'dashboard',
    label: 'ภาพรวม Dashboard',
    breadcrumb: 'ภาพรวมน้ำมันและเครื่องกำเนิดไฟฟ้า',
    icon: LayoutDashboard,
  },
  {
    id: 'inspect',
    label: 'บันทึกตรวจเช็ก (4 ส่วน)',
    breadcrumb: 'แบบฟอร์มตรวจเช็กเครื่องกำเนิดไฟฟ้า',
    icon: ClipboardCheck,
    requiresInspect: true,
  },
  {
    id: 'registry',
    label: 'ทะเบียนเครื่อง',
    breadcrumb: 'ทะเบียนเครื่องกำเนิดไฟฟ้า',
    icon: Server,
  },
  {
    id: 'history',
    label: 'ประวัติและรับทราบผล',
    breadcrumb: 'ประวัติการตรวจสอบเครื่องกำเนิดไฟฟ้า',
    icon: History,
  },
  {
    id: 'reports',
    label: 'รายงาน & Sheets',
    breadcrumb: 'รายงานผู้บริหารและการตั้งค่า',
    icon: FileSpreadsheet,
  },
];

const EXTINGUISHER_BREADCRUMBS: Record<ExtinguisherSubTab, string> = {
  overview: 'ภาพรวมเครื่องดับเพลิง',
  inspect: 'บันทึกตรวจเช็กเครื่องดับเพลิง',
  registry: 'ทะเบียนถังดับเพลิง',
  history: 'ประวัติการตรวจเช็กถังดับเพลิง',
};

const ELECTRICAL_BREADCRUMBS: Record<ElectricalDutySubTab, string> = {
  overview: 'ภาพรวมช่างเวรไฟฟ้าและสาธารณูปโภค',
  roster: 'ตารางเวรช่างไฟฟ้าและสาธารณูปโภค',
  report: 'เขียนรายงานช่างเวร (2 ตำแหน่ง)',
  history: 'ประวัติรายงานช่างเวร',
};

const FIRE_PUMP_BREADCRUMBS: Record<FirePumpSubTab, string> = {
  overview: 'ภาพรวมระบบ Fire Pump',
  inspect: 'บันทึกตรวจเช็ก Fire Pump',
  registry: 'ทะเบียนเครื่อง Fire Pump',
  history: 'ประวัติการตรวจเช็ก Fire Pump',
};

export default function App() {
  const [activeModule, setActiveModule] = useState<ActiveModule>('generators');
  const [genTab, setGenTab] = useState<GeneratorSubTab>('dashboard');
  const [extTab, setExtTab] = useState<ExtinguisherSubTab>('overview');
  const [elecTab, setElecTab] = useState<ElectricalDutySubTab>('overview');
  const [fpTab, setFpTab] = useState<FirePumpSubTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inspectTargetId, setInspectTargetId] = useState<string | null>(null);
  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [refillTargetId, setRefillTargetId] = useState<string | null>(null);

  const display = useDisplaySettings();
  const theme = display.legacyTheme;
  const setTheme = display.setQuickTheme;
  const system = useFuelSystem();

  const staffDisplayName =
    system.staffProfile?.displayName ||
    system.user?.displayName ||
    'เจ้าหน้าที่โรงพยาบาลสุรินทร์';

  const canAccessExtinguishers = system.allowedModules.includes('extinguishers');
  const canAccessElectrical = system.allowedModules.includes('electrical');
  const canAccessFirePumps = system.allowedModules.includes('firepumps');
  const canAccessGenerators = system.allowedModules.includes('generators');

  const extinguisherSystem = useExtinguisherSystem({
    user: system.user,
    authReady: system.authReady,
    staffReady: system.staffReady,
    isSuspended: system.isSuspended,
    canAccess: canAccessExtinguishers,
    staffDisplayName,
    currentRole: system.currentRole,
    assignedExtinguisherZones: system.staffProfile?.assignedExtinguisherZones,
    permissions: system.permissions,
    showToast: system.showToast,
  });

  const electricalDutySystem = useElectricalDutySystem({
    user: system.user,
    authReady: system.authReady,
    staffReady: system.staffReady,
    isSuspended: system.isSuspended,
    canAccess: canAccessElectrical,
    staffDisplayName,
    permissions: system.permissions,
    showToast: system.showToast,
  });

  const firePumpSystem = useFirePumpSystem({
    user: system.user,
    authReady: system.authReady,
    staffReady: system.staffReady,
    isSuspended: system.isSuspended,
    canAccess: canAccessFirePumps,
    staffDisplayName,
    permissions: system.permissions,
    showToast: system.showToast,
  });

  const buildingSystem = useBuildingSystem({
    user: system.user,
    authReady: system.authReady,
    staffReady: system.staffReady,
    isSuspended: system.isSuspended,
    permissions: system.permissions,
    showToast: system.showToast,
  });

  useEffect(() => {
    if (!system.staffReady || system.isSuspended) return;
    if (
      activeModule !== 'buildings' &&
      activeModule !== 'permissions' &&
      activeModule !== 'display' &&
      !system.allowedModules.includes(activeModule)
    ) {
      setActiveModule(system.allowedModules[0] || 'permissions');
    }
  }, [activeModule, system.allowedModules, system.staffReady, system.isSuspended]);

  useEffect(() => {
    if (genTab === 'inspect' && !system.permissions.canInspect) {
      setGenTab('dashboard');
    }
    if (extTab === 'inspect' && !system.permissions.canInspect) {
      setExtTab('overview');
    }
    if (elecTab === 'report' && !system.permissions.canInspect) {
      setElecTab('overview');
    }
    if (fpTab === 'inspect' && !system.permissions.canInspect) {
      setFpTab('overview');
    }
  }, [genTab, extTab, elecTab, fpTab, system.permissions.canInspect]);

  const visibleGenTabs = useMemo(
    () =>
      GENERATOR_SUB_TABS.filter(
        (tab) => !tab.requiresInspect || system.permissions.canInspect
      ),
    [system.permissions.canInspect]
  );

  const currentGenTabMeta =
    visibleGenTabs.find((tab) => tab.id === genTab) || visibleGenTabs[0];

  const handleStartInspection = useCallback(
    (generatorId?: string) => {
      if (!system.permissions.canInspect || !canAccessGenerators) return;
      setInspectTargetId(generatorId || null);
      setActiveModule('generators');
      setGenTab('inspect');
      setMobileMenuOpen(false);
    },
    [system.permissions.canInspect, canAccessGenerators]
  );

  const handleEditGenerator = useCallback(
    (generatorId: string) => {
      if (!system.permissions.canEditSpecs || !canAccessGenerators) return;
      setEditTargetId(generatorId);
      setActiveModule('generators');
      setGenTab('registry');
      setMobileMenuOpen(false);
    },
    [system.permissions.canEditSpecs, canAccessGenerators]
  );

  const handleOpenRefill = useCallback(
    (generatorId: string) => {
      if (!system.permissions.canRefill || !canAccessGenerators) return;
      setRefillTargetId(generatorId);
      setActiveModule('generators');
      setGenTab('registry');
      setMobileMenuOpen(false);
    },
    [system.permissions.canRefill, canAccessGenerators]
  );

  const handleClearRegistryModals = useCallback(() => {
    setEditTargetId(null);
    setRefillTargetId(null);
  }, []);

  const roleMeta = ROLE_META[system.currentRole];

  const renderToast = () => {
    if (!system.toast) return null;
    if (system.toast.type === 'success') {
      return (
        <SuccessConfettiModal
          open
          confettiKey={system.toast.id}
          title="ดำเนินการสำเร็จ"
          message={system.toast.message}
          onClose={system.clearToast}
        />
      );
    }
    return (
      <div
        role="status"
        className={`fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl border text-sm font-medium shadow-lg no-print ${
          system.toast.type === 'error'
            ? 'bg-red-900 text-white border-red-800'
            : 'bg-slate-900 text-white border-slate-800'
        }`}
      >
        {system.toast.message}
      </div>
    );
  };

  // 1. Auth / Staff Profile Loading Gate
  if (!system.authReady || (system.user && !system.staffReady)) {
    return (
      <div className="min-h-screen bg-app text-app flex items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-8 py-7 text-center space-y-4 max-w-sm w-full">
          <div className="w-10 h-10 rounded-lg btn-accent flex items-center justify-center mx-auto">
            <Fuel className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            โรงพยาบาลสุรินทร์
          </p>
          {system.staffError ? (
            <div className="space-y-3">
              <p className="text-xs text-red-700 dark:text-red-400 leading-relaxed">
                {system.staffError}
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={system.retryStaffBootstrap}
                  className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent"
                >
                  ลองใหม่อีกครั้ง
                </button>
                <button
                  type="button"
                  onClick={system.handleSignOut}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                >
                  ออกจากระบบ
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              กำลังตรวจสอบสิทธิ์การเข้าสู่ระบบ...
            </p>
          )}
        </div>
        {renderToast()}
      </div>
    );
  }

  // 2. Unauthenticated Login Gate
  if (!system.user) {
    return (
      <>
        <LoginView
          theme={theme}
          onChangeTheme={setTheme}
          onSignInGoogle={system.handleSignIn}
          onSignInWithPassword={system.handleSignInWithPassword}
          onRegisterWithPassword={system.handleRegisterWithPassword}
          onResetPassword={system.handleResetPassword}
          authError={system.authError}
          onClearAuthError={system.clearAuthError}
          busy={system.signInBusy}
        />
        {renderToast()}
        <OfflineIndicator />
      </>
    );
  }

  // 3. Suspended Account Gate
  if (system.isSuspended) {
    return (
      <>
        <SuspendedView
          email={system.user.email || ''}
          displayName={staffDisplayName}
          onSignOut={system.handleSignOut}
        />
        {renderToast()}
      </>
    );
  }

  const renderThemeSelector = () => (
    <div className="space-y-1.5">
      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
        ธีมการแสดงผล
      </div>
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
        {THEME_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = theme === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTheme(opt.id)}
              className={`inline-flex items-center justify-center gap-1 py-1.5 px-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white dark:bg-slate-900 text-accent shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderSidebarNav = (closeDrawer?: () => void) => (
    <nav className="flex-1 p-3 space-y-5 overflow-y-auto">
      <div className="space-y-1">
        <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          โมดูลงานตรวจเช็ก
        </div>

        {system.allowedModules.length === 0 && (
          <div className="px-3 py-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg">
            ยังไม่ได้รับสิทธิ์เข้าถึงโมดูลใด กรุณาติดต่อผู้ดูแลระบบ
          </div>
        )}

        {canAccessGenerators && (
          <button
            type="button"
            onClick={() => {
              setActiveModule('generators');
              closeDrawer?.();
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeModule === 'generators'
                ? 'bg-slate-100 dark:bg-slate-800 text-accent'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <span className="inline-flex items-center gap-3 min-w-0">
              <Fuel className="w-4 h-4 shrink-0" />
              <span className="truncate">1. เครื่องกำเนิดไฟฟ้า</span>
            </span>
            <span className="text-xs font-mono-num text-slate-400 dark:text-slate-500 shrink-0">
              {system.generators.length}
            </span>
          </button>
        )}

        {canAccessExtinguishers && (
          <button
            type="button"
            onClick={() => {
              setActiveModule('extinguishers');
              closeDrawer?.();
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeModule === 'extinguishers'
                ? 'bg-slate-100 dark:bg-slate-800 text-accent'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <span className="inline-flex items-center gap-3 min-w-0">
              <Flame className="w-4 h-4 shrink-0" />
              <span className="truncate">2. เครื่องดับเพลิง</span>
            </span>
            <span className="text-xs font-mono-num text-slate-400 dark:text-slate-500 shrink-0">
              {extinguisherSystem.extinguishers.length}
            </span>
          </button>
        )}

        {canAccessElectrical && (
          <button
            type="button"
            onClick={() => {
              setActiveModule('electrical');
              closeDrawer?.();
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeModule === 'electrical'
                ? 'bg-slate-100 dark:bg-slate-800 text-accent'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <span className="inline-flex items-center gap-3 min-w-0">
              <Zap className="w-4 h-4 shrink-0" />
              <span className="truncate">3. ช่างเวรไฟฟ้าและสาธารณูปโภค</span>
            </span>
            <span className="text-xs font-mono-num text-slate-400 dark:text-slate-500 shrink-0">
              {electricalDutySystem.reports.length}
            </span>
          </button>
        )}

        {canAccessFirePumps && (
          <button
            type="button"
            onClick={() => {
              setActiveModule('firepumps');
              closeDrawer?.();
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              activeModule === 'firepumps'
                ? 'bg-slate-100 dark:bg-slate-800 text-accent'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <span className="inline-flex items-center gap-3 min-w-0">
              <Gauge className="w-4 h-4 shrink-0" />
              <span className="truncate">4. ตรวจเช็ค Fire Pump</span>
            </span>
            <span className="text-xs font-mono-num text-slate-400 dark:text-slate-500 shrink-0">
              {firePumpSystem.firePumps.length}
            </span>
          </button>
        )}
      </div>

      <div className="space-y-1">
        <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          การจัดการระบบ
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveModule('buildings');
            closeDrawer?.();
          }}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeModule === 'buildings'
              ? 'bg-slate-100 dark:bg-slate-800 text-accent'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <span className="inline-flex items-center gap-3 min-w-0">
            <Building2 className="w-4 h-4 shrink-0" />
            <span className="truncate">ทะเบียนอาคาร</span>
          </span>
          <span className="text-xs font-mono-num text-slate-400 dark:text-slate-500 shrink-0">
            {buildingSystem.buildings.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveModule('permissions');
            closeDrawer?.();
          }}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeModule === 'permissions'
              ? 'bg-slate-100 dark:bg-slate-800 text-accent'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <span className="inline-flex items-center gap-3 min-w-0">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {system.isAdmin ? 'ผู้ใช้งานและสิทธิ์' : 'สิทธิ์การใช้งานของฉัน'}
            </span>
          </span>
          {system.isAdmin &&
            system.staffList.filter((m) => (m.status || 'active') === 'suspended').length > 0 && (
              <span className="px-1.5 py-0.5 text-[11px] font-mono-num font-semibold rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 shrink-0">
                {system.staffList.filter((m) => (m.status || 'active') === 'suspended').length}
              </span>
            )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveModule('display');
            closeDrawer?.();
          }}
          className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeModule === 'display'
              ? 'bg-slate-100 dark:bg-slate-800 text-accent'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Palette className="w-4 h-4 shrink-0" />
          <span className="truncate">การแสดงผล</span>
        </button>
      </div>
    </nav>
  );

  const breadcrumbModuleLabel =
    activeModule === 'generators'
      ? 'โมดูล 1: เครื่องกำเนิดไฟฟ้า'
      : activeModule === 'extinguishers'
      ? 'โมดูล 2: ตรวจเช็คเครื่องดับเพลิง'
      : activeModule === 'electrical'
      ? 'โมดูล 3: ช่างเวรไฟฟ้าและสาธารณูปโภค'
      : activeModule === 'firepumps'
      ? 'โมดูล 4: ตรวจเช็ค Fire Pump'
      : 'การจัดการระบบ';

  const breadcrumbPageLabel =
    activeModule === 'generators'
      ? currentGenTabMeta.breadcrumb
      : activeModule === 'extinguishers'
      ? EXTINGUISHER_BREADCRUMBS[extTab]
      : activeModule === 'electrical'
      ? ELECTRICAL_BREADCRUMBS[elecTab]
      : activeModule === 'firepumps'
      ? FIRE_PUMP_BREADCRUMBS[fpTab]
      : activeModule === 'buildings'
      ? 'ทะเบียนอาคาร'
      : activeModule === 'display'
      ? 'การแสดงผล'
      : 'ผู้ใช้งานและสิทธิ์';

  const showTopInspectCta =
    system.permissions.canInspect &&
    ((activeModule === 'generators' && canAccessGenerators && genTab !== 'inspect') ||
      (activeModule === 'extinguishers' && canAccessExtinguishers && extTab !== 'inspect') ||
      (activeModule === 'electrical' && canAccessElectrical && elecTab !== 'report') ||
      (activeModule === 'firepumps' && canAccessFirePumps && fpTab !== 'inspect'));

  return (
    <div className="min-h-screen bg-app text-app flex transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg btn-accent flex items-center justify-center shrink-0">
              <Fuel className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                โรงพยาบาลสุรินทร์
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                วิศวกรรมทางการแพทย์
              </div>
            </div>
          </div>
        </div>

        {renderSidebarNav()}

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-4">
          <PWAInstallButton />
          {renderThemeSelector()}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="min-w-0">
              <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {staffDisplayName}
              </div>
              <div className="text-slate-500 dark:text-slate-400 truncate font-mono-num">
                {maskEmail(
                  formatAccountIdentifier(system.user.email || ''),
                  display.settings.privacyMode
                )}
              </div>
              <div className={`text-[11px] font-semibold mt-0.5 ${roleMeta.textColor}`}>
                สิทธิ์: {roleMeta.shortLabel}
              </div>
            </div>
            <button
              type="button"
              onClick={system.handleSignOut}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              ออกจากระบบ
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg btn-accent flex items-center justify-center">
                  <Fuel className="w-4 h-4" />
                </div>
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  โรงพยาบาลสุรินทร์
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                aria-label="ปิดเมนู"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarNav(() => setMobileMenuOpen(false))}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <PWAInstallButton />
              {renderThemeSelector()}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {staffDisplayName}
                  </div>
                  <div className={`text-[11px] font-semibold mt-0.5 ${roleMeta.textColor}`}>
                    สิทธิ์: {roleMeta.shortLabel}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void system.handleSignOut();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  ออกจากระบบ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb Left + 1 Primary Action Right */}
        <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
              aria-label="เปิดเมนูนำทาง"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap">
                {breadcrumbModuleLabel}
              </span>
              <span className="text-slate-300 dark:text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {breadcrumbPageLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeModule === 'electrical' && elecTab !== 'roster' && (
              <button
                type="button"
                onClick={() => setElecTab('roster')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                เปิดตารางเวร
              </button>
            )}
            {showTopInspectCta && (
              <button
                type="button"
                onClick={() => {
                  if (activeModule === 'extinguishers') {
                    setExtTab('inspect');
                  } else if (activeModule === 'electrical') {
                    setElecTab('report');
                  } else if (activeModule === 'firepumps') {
                    setFpTab('inspect');
                  } else {
                    handleStartInspection();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent transition-colors whitespace-nowrap shrink-0"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                {activeModule === 'extinguishers'
                  ? 'บันทึกตรวจถังดับเพลิง'
                  : activeModule === 'electrical'
                  ? 'เขียนรายงานช่างเวร'
                  : activeModule === 'firepumps'
                  ? 'บันทึกตรวจ Fire Pump'
                  : 'บันทึกตรวจเช็ก'}
              </button>
            )}
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          {system.loadingCloud ? (
            <div className="space-y-4">
              <div className="h-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
              <div className="h-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
            </div>
          ) : activeModule === 'extinguishers' && canAccessExtinguishers ? (
            <ExtinguisherModuleView
              activeTab={extTab}
              onChangeTab={setExtTab}
              extinguishers={extinguisherSystem.extinguishers}
              inspections={extinguisherSystem.inspections}
              permissions={system.permissions}
              currentRole={system.currentRole}
              assignedExtinguisherZones={system.staffProfile?.assignedExtinguisherZones}
              defaultStaffName={staffDisplayName}
              needsCloudSeed={extinguisherSystem.needsCloudSeed}
              actionBusy={extinguisherSystem.actionBusy}
              onOpenPermissions={() => setActiveModule('permissions')}
              onSeedCloud={extinguisherSystem.seedInitialExtinguishers}
              onAddExtinguisher={extinguisherSystem.addExtinguisher}
              onUpdateExtinguisher={extinguisherSystem.updateExtinguisher}
              onDeleteExtinguisher={extinguisherSystem.deleteExtinguisher}
              onSubmitInspection={extinguisherSystem.submitExtinguisherInspection}
              onAcknowledgeInspection={
                extinguisherSystem.acknowledgeExtinguisherInspection
              }
              onDeleteInspection={extinguisherSystem.deleteExtinguisherInspection}
            />
          ) : activeModule === 'buildings' ? (
            <BuildingRegistryView
              buildings={buildingSystem.buildings}
              generators={system.generators}
              extinguishers={extinguisherSystem.extinguishers}
              firePumps={firePumpSystem.firePumps}
              permissions={system.permissions}
              needsCloudSeed={buildingSystem.needsCloudSeed}
              actionBusy={buildingSystem.actionBusy}
              onSeedCloud={buildingSystem.seedInitialBuildings}
              onAddBuilding={buildingSystem.addBuilding}
              onUpdateBuilding={buildingSystem.updateBuilding}
              onDeleteBuilding={buildingSystem.deleteBuilding}
              onAddFloor={buildingSystem.addFloor}
              onRenameFloor={buildingSystem.renameFloor}
              onRemoveFloor={buildingSystem.removeFloor}
              onAddDepartment={buildingSystem.addDepartment}
              onRenameDepartment={buildingSystem.renameDepartment}
              onRemoveDepartment={buildingSystem.removeDepartment}
            />
          ) : activeModule === 'display' ? (
            <DisplaySettingsView
              settings={display.settings}
              resolvedColorMode={display.resolvedColorMode}
              onUpdateSettings={display.updateSettings}
              onUpdateAppearance={display.updateAppearance}
              onApplyPreset={display.applyPreset}
              onResetSettings={display.resetSettings}
              showToast={system.showToast}
            />
          ) : activeModule === 'electrical' && canAccessElectrical ? (
            <ElectricalDutyModuleView
              activeTab={elecTab}
              onChangeTab={setElecTab}
              shifts={electricalDutySystem.shifts}
              reports={electricalDutySystem.reports}
              permissions={system.permissions}
              defaultStaffName={staffDisplayName}
              privacyMode={display.settings.privacyMode}
              needsCloudSeed={electricalDutySystem.needsCloudSeed}
              actionBusy={electricalDutySystem.actionBusy}
              onSeedCloud={electricalDutySystem.seedStarterRoster}
              onUpsertShift={electricalDutySystem.upsertShiftEntry}
              onDeleteShift={electricalDutySystem.deleteShiftEntry}
              onSubmitReport={electricalDutySystem.submitShiftReport}
              onAcknowledgeReport={electricalDutySystem.acknowledgeShiftReport}
              onDeleteReport={electricalDutySystem.deleteShiftReport}
            />
          ) : activeModule === 'firepumps' && canAccessFirePumps ? (
            <FirePumpModuleView
              activeTab={fpTab}
              onChangeTab={setFpTab}
              firePumps={firePumpSystem.firePumps}
              inspections={firePumpSystem.inspections}
              permissions={system.permissions}
              defaultStaffName={staffDisplayName}
              needsCloudSeed={firePumpSystem.needsCloudSeed}
              actionBusy={firePumpSystem.actionBusy}
              onSeedCloud={firePumpSystem.seedInitialFirePumps}
              onAddFirePump={firePumpSystem.addFirePump}
              onUpdateFirePump={firePumpSystem.updateFirePump}
              onDeleteFirePump={firePumpSystem.deleteFirePump}
              onSubmitInspection={firePumpSystem.submitFirePumpInspection}
              onAcknowledgeInspection={
                firePumpSystem.acknowledgeFirePumpInspection
              }
              onDeleteInspection={firePumpSystem.deleteFirePumpInspection}
            />
          ) : (activeModule === 'permissions' || !canAccessGenerators) && system.staffProfile ? (
            <UsersPermissionsView
              currentUid={system.user.uid}
              currentProfile={system.staffProfile}
              currentRole={system.currentRole}
              allowedModules={system.allowedModules}
              isAdmin={system.isAdmin}
              privacyMode={display.settings.privacyMode}
              staffList={system.staffList}
              roleInvites={system.roleInvites}
              staffDirectoryError={system.staffDirectoryError}
              refreshingStaff={system.refreshingStaff}
              extinguishers={extinguisherSystem.extinguishers}
              buildings={buildingSystem.buildings}
              actionBusy={system.actionBusy}
              onRefreshStaffDirectory={system.refreshStaffDirectory}
              onUpdateOwnProfile={system.updateOwnProfile}
              onUpdateStaffRoleAndStatus={system.updateStaffRoleAndStatus}
              onUpdateStaffExtinguisherZones={system.updateStaffExtinguisherZones}
              onUpdateStaffAllowedModules={system.updateStaffAllowedModules}
              onUpsertRoleInvite={system.upsertRoleInvite}
              onDeleteRoleInvite={system.deleteRoleInvite}
            />
          ) : (
            <div className="space-y-6">
              {/* Sub-navigation Bar inside Module 1 */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 flex items-center gap-1 overflow-x-auto no-print">
                {visibleGenTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = genTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setGenTab(tab.id)}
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
                          ({system.generators.length})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {genTab === 'dashboard' ? (
                <DashboardView
                  generators={system.generators}
                  inspectionsCount={system.inspections.length}
                  settings={system.settings}
                  permissions={system.permissions}
                  needsCloudSeed={system.needsCloudSeed}
                  missingHistoricalCount={system.missingHistoricalCount}
                  legacyInspectionsCount={system.legacyInspectionsCount}
                  actionBusy={system.actionBusy}
                  onSeedCloud={system.seedInitialGenerators}
                  onImportHistorical={system.importHistoricalInspections}
                  onReplaceWithHistorical={system.replaceAllWithHistoricalInspections}
                  onStartInspection={handleStartInspection}
                  onEditGenerator={handleEditGenerator}
                  onOpenRefill={handleOpenRefill}
                />
              ) : genTab === 'inspect' && system.permissions.canInspect ? (
                <InspectionFormView
                  generators={system.generators}
                  settings={system.settings}
                  defaultGeneratorId={inspectTargetId}
                  defaultInspectorName={
                    system.staffProfile?.displayName || system.user.displayName || undefined
                  }
                  actionBusy={system.actionBusy}
                  onSubmit={system.submitInspection}
                  onCancel={() => setGenTab('dashboard')}
                />
              ) : genTab === 'registry' ? (
                <RegistryView
                  generators={system.generators}
                  permissions={system.permissions}
                  defaultStaffName={staffDisplayName}
                  initialEditGeneratorId={editTargetId}
                  initialRefillGeneratorId={refillTargetId}
                  actionBusy={system.actionBusy}
                  onClearInitialModals={handleClearRegistryModals}
                  onAddGenerator={system.addGenerator}
                  onDeleteGenerator={system.deleteGenerator}
                  onUpdateSpec={system.updateGeneratorSpec}
                  onRecordRefill={system.recordRefill}
                  onStartInspection={handleStartInspection}
                />
              ) : genTab === 'history' ? (
                <HistoryView
                  generators={system.generators}
                  inspections={system.inspections}
                  photoCache={system.photoCache}
                  settings={system.settings}
                  defaultSupervisorName={staffDisplayName}
                  canAcknowledge={system.permissions.canAcknowledge}
                  canInspect={system.permissions.canInspect}
                  canDelete={system.permissions.canDeleteInspections}
                  actionBusy={system.actionBusy}
                  missingHistoricalCount={system.missingHistoricalCount}
                  legacyInspectionsCount={system.legacyInspectionsCount}
                  onImportHistorical={system.importHistoricalInspections}
                  onReplaceWithHistorical={system.replaceAllWithHistoricalInspections}
                  onImportTsvRecords={system.importInspectionsBatch}
                  onDeleteInspection={system.deleteInspection}
                  onDeleteAllInspections={system.deleteAllInspections}
                  onLoadPhotos={system.loadInspectionPhotos}
                  onAcknowledge={system.acknowledgeInspection}
                  onStartNewInspection={(generatorId) => handleStartInspection(generatorId)}
                />
              ) : (
                <ReportsAndSheetsView
                  generators={system.generators}
                  inspections={system.inspections}
                  refills={system.refills}
                  settings={system.settings}
                  theme={theme}
                  canEditSettings={system.permissions.canEditSettings}
                  actionBusy={system.actionBusy}
                  onSaveSettings={system.saveHospitalSettings}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {renderToast()}
      <OfflineIndicator />
    </div>
  );
}
