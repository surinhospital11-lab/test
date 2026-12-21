import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  FileSpreadsheet,
  Fuel,
  History,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  Moon,
  Server,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { DashboardView } from './components/DashboardView';
import { HistoryView } from './components/HistoryView';
import { InspectionFormView } from './components/InspectionFormView';
import { LoginView, SuspendedView } from './components/LoginView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallControls';
import { RegistryView } from './components/RegistryView';
import { ReportsAndSheetsView } from './components/ReportsAndSheetsView';
import { UsersPermissionsView } from './components/UsersPermissionsView';
import { formatAccountIdentifier, ROLE_META } from './data/roles';
import { useFuelSystem } from './hooks/useFuelSystem';
import { ThemeMode } from './types/generator';

type NavView = 'dashboard' | 'inspect' | 'registry' | 'history' | 'reports' | 'permissions';

const THEME_STORAGE_KEY = 'surin-fuel-theme';

const THEME_OPTIONS: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'สว่าง', icon: Sun },
  { id: 'dark', label: 'มืด', icon: Moon },
  { id: 'emerald', label: 'มรกต สธ.', icon: Leaf },
];

function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'emerald') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

export default function App() {
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inspectTargetId, setInspectTargetId] = useState<string | null>(null);
  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [refillTargetId, setRefillTargetId] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

  const system = useFuelSystem();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'theme-emerald');
    if (theme === 'dark') {
      root.classList.add('dark');
    } else if (theme === 'emerald') {
      root.classList.add('theme-emerald');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme]);

  useEffect(() => {
    if (activeView === 'inspect' && !system.permissions.canInspect) {
      setActiveView('dashboard');
    }
  }, [activeView, system.permissions.canInspect]);

  const navItems = useMemo(() => {
    const items: { id: NavView; label: string; breadcrumb: string; icon: typeof LayoutDashboard }[] = [
      { id: 'dashboard', label: 'ภาพรวม Dashboard', breadcrumb: 'ภาพรวมน้ำมันเชื้อเพลิง', icon: LayoutDashboard },
    ];
    if (system.permissions.canInspect) {
      items.push({
        id: 'inspect',
        label: 'บันทึกตรวจเช็ก (4 ส่วน)',
        breadcrumb: 'แบบฟอร์มตรวจเช็กประจำวัน',
        icon: ClipboardCheck,
      });
    }
    items.push(
      { id: 'registry', label: 'ทะเบียนเครื่อง (10 เครื่อง)', breadcrumb: 'ทะเบียนเครื่องกำเนิดไฟฟ้า', icon: Server },
      { id: 'history', label: 'ประวัติและรับทราบผล', breadcrumb: 'ประวัติการตรวจสอบ', icon: History },
      { id: 'reports', label: 'รายงานผู้บริหาร & Sheets', breadcrumb: 'รายงานและการตั้งค่า', icon: FileSpreadsheet },
      {
        id: 'permissions',
        label: system.isAdmin ? 'ผู้ใช้งานและสิทธิ์' : 'สิทธิ์การใช้งานของฉัน',
        breadcrumb: 'ผู้ใช้งานและสิทธิ์',
        icon: ShieldCheck,
      }
    );
    return items;
  }, [system.permissions.canInspect, system.isAdmin]);

  const currentNav = navItems.find((item) => item.id === activeView) || navItems[0];

  const handleStartInspection = useCallback(
    (generatorId?: string) => {
      if (!system.permissions.canInspect) return;
      setInspectTargetId(generatorId || null);
      setActiveView('inspect');
      setMobileMenuOpen(false);
    },
    [system.permissions.canInspect]
  );

  const handleEditGenerator = useCallback(
    (generatorId: string) => {
      if (!system.permissions.canEditSpecs) return;
      setEditTargetId(generatorId);
      setActiveView('registry');
      setMobileMenuOpen(false);
    },
    [system.permissions.canEditSpecs]
  );

  const handleOpenRefill = useCallback(
    (generatorId: string) => {
      if (!system.permissions.canRefill) return;
      setRefillTargetId(generatorId);
      setActiveView('registry');
      setMobileMenuOpen(false);
    },
    [system.permissions.canRefill]
  );

  const handleClearRegistryModals = useCallback(() => {
    setEditTargetId(null);
    setRefillTargetId(null);
  }, []);

  const staffDisplayName =
    system.staffProfile?.displayName ||
    system.user?.displayName ||
    'เจ้าหน้าที่โรงพยาบาลสุรินทร์';

  const roleMeta = ROLE_META[system.currentRole];

  const renderToast = () =>
    system.toast ? (
      <div
        role="status"
        className={`fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl border text-sm font-medium shadow-lg no-print ${
          system.toast.type === 'success'
            ? 'bg-emerald-900 text-white border-emerald-800'
            : system.toast.type === 'error'
            ? 'bg-red-900 text-white border-red-800'
            : 'bg-slate-900 text-white border-slate-800'
        }`}
      >
        {system.toast.message}
      </div>
    ) : null;

  // 1. Auth / Staff Profile Loading Gate
  if (!system.authReady || (system.user && !system.staffReady)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-slate-100 flex items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-8 py-7 text-center space-y-3 max-w-sm w-full">
          <div className="w-10 h-10 rounded-lg btn-accent flex items-center justify-center mx-auto">
            <Fuel className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            โรงพยาบาลสุรินทร์
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            กำลังตรวจสอบสิทธิ์การเข้าสู่ระบบ...
          </p>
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

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-slate-100 flex transition-colors">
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

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-100 dark:bg-slate-800 text-accent'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-4">
          <PWAInstallButton />
          {renderThemeSelector()}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="min-w-0">
              <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {staffDisplayName}
              </div>
              <div className="text-slate-500 dark:text-slate-400 truncate font-mono-num">
                {formatAccountIdentifier(system.user.email || '')}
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
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-3 text-sm font-medium rounded-lg ${
                      active
                        ? 'bg-slate-100 dark:bg-slate-800 text-accent'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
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
                ระบบน้ำมันเครื่องกำเนิดไฟฟ้า
              </span>
              <span className="text-slate-300 dark:text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {currentNav.breadcrumb}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeView !== 'inspect' && system.permissions.canInspect && (
              <button
                type="button"
                onClick={() => handleStartInspection()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent transition-colors whitespace-nowrap shrink-0"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                บันทึกตรวจเช็ก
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
          ) : activeView === 'dashboard' ? (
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
          ) : activeView === 'inspect' && system.permissions.canInspect ? (
            <InspectionFormView
              generators={system.generators}
              settings={system.settings}
              defaultGeneratorId={inspectTargetId}
              defaultInspectorName={
                system.staffProfile?.displayName || system.user.displayName || undefined
              }
              actionBusy={system.actionBusy}
              onSubmit={system.submitInspection}
              onCancel={() => setActiveView('dashboard')}
            />
          ) : activeView === 'registry' ? (
            <RegistryView
              generators={system.generators}
              permissions={system.permissions}
              defaultStaffName={staffDisplayName}
              initialEditGeneratorId={editTargetId}
              initialRefillGeneratorId={refillTargetId}
              actionBusy={system.actionBusy}
              onClearInitialModals={handleClearRegistryModals}
              onUpdateSpec={system.updateGeneratorSpec}
              onRecordRefill={system.recordRefill}
              onStartInspection={handleStartInspection}
            />
          ) : activeView === 'history' ? (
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
          ) : activeView === 'permissions' && system.staffProfile ? (
            <UsersPermissionsView
              currentUid={system.user.uid}
              currentProfile={system.staffProfile}
              currentRole={system.currentRole}
              isAdmin={system.isAdmin}
              staffList={system.staffList}
              roleInvites={system.roleInvites}
              actionBusy={system.actionBusy}
              onUpdateOwnProfile={system.updateOwnProfile}
              onUpdateStaffRoleAndStatus={system.updateStaffRoleAndStatus}
              onUpsertRoleInvite={system.upsertRoleInvite}
              onDeleteRoleInvite={system.deleteRoleInvite}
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
        </main>
      </div>

      {renderToast()}
      <OfflineIndicator />
    </div>
  );
}
