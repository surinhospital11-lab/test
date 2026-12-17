import React, { useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Fuel,
  Leaf,
  Lock,
  LogIn,
  LogOut,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserPlus,
} from 'lucide-react';
import { ALL_ROLES, formatAccountIdentifier, ROLE_META } from '../data/roles';
import { FIELD_LIMITS, ThemeMode } from '../types/generator';

interface LoginViewProps {
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  onSignInGoogle: () => void;
  onSignInWithPassword: (identifier: string, password: string) => Promise<boolean>;
  onRegisterWithPassword: (params: {
    fullName: string;
    department: string;
    identifier: string;
    password: string;
  }) => Promise<boolean>;
  onResetPassword: (identifier: string) => Promise<boolean>;
  authError: string | null;
  onClearAuthError: () => void;
  busy?: boolean;
}

const THEME_OPTIONS: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'สว่าง', icon: Sun },
  { id: 'dark', label: 'มืด', icon: Moon },
  { id: 'emerald', label: 'มรกต สธ.', icon: Leaf },
];

type AuthTab = 'login' | 'register';

export const LoginView: React.FC<LoginViewProps> = ({
  theme,
  onChangeTheme,
  onSignInGoogle,
  onSignInWithPassword,
  onRegisterWithPassword,
  onResetPassword,
  authError,
  onClearAuthError,
  busy,
}) => {
  const [tab, setTab] = useState<AuthTab>('login');
  const [showPassword, setShowPassword] = useState(false);

  // Login form state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register form state
  const [regFullName, setRegFullName] = useState('');
  const [regDepartment, setRegDepartment] = useState(
    'กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์'
  );
  const [regIdentifier, setRegIdentifier] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setLocalError(null);
    onClearAuthError();
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    await onSignInWithPassword(loginIdentifier, loginPassword);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (regPassword.length < 6) {
      setLocalError('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setLocalError('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    await onRegisterWithPassword({
      fullName: regFullName,
      department: regDepartment,
      identifier: regIdentifier,
      password: regPassword,
    });
  };

  const handleForgotPassword = async () => {
    setLocalError(null);
    if (!loginIdentifier.trim()) {
      setLocalError('กรุณากรอกอีเมลในช่องชื่อผู้ใช้/อีเมลก่อนกดลืมรหัสผ่าน');
      return;
    }
    await onResetPassword(loginIdentifier);
  };

  const displayError = localError || authError;
  const inputClass =
    'w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent';

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="h-14 px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg btn-accent flex items-center justify-center shrink-0">
            <Fuel className="w-4 h-4" />
          </div>
          <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
            โรงพยาบาลสุรินทร์
          </span>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeTheme(opt.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  theme === opt.id
                    ? 'bg-white dark:bg-slate-900 text-accent shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Split Content */}
      <main className="flex-1 flex items-center justify-center p-6 lg:p-10">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Institutional Brief & Role Overview */}
          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <p className="text-xs font-semibold text-accent">
                กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์ · โรงพยาบาลสุรินทร์
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight leading-snug">
                ระบบตรวจเช็กปริมาณน้ำมันเชื้อเพลิงเครื่องกำเนิดไฟฟ้าสำรอง
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                บริหารจัดการเครื่องกำเนิดไฟฟ้าสำรองทั้ง 10 เครื่องพร้อมระบบบันทึกผลตรวจเช็ก 3 ส่วน
                คำนวณเปอร์เซ็นต์น้ำมันอัตโนมัติ แจ้งเตือนระดับน้ำมันต่ำ และควบคุมการเข้าถึงตามบทบาทหน้าที่ (RBAC)
              </p>
            </div>

            <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <ShieldCheck className="w-4 h-4 text-accent shrink-0" />
                <span>ระดับสิทธิ์การใช้งานในระบบ (4 ระดับ)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {ALL_ROLES.map((roleKey) => {
                  const meta = ROLE_META[roleKey];
                  return (
                    <div
                      key={roleKey}
                      className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-lg space-y-1"
                    >
                      <div className={`font-semibold ${meta.textColor}`}>{meta.shortLabel}</div>
                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                        {meta.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Right Auth Card (Login & Register) */}
          <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 flex flex-col justify-between gap-5">
            <div className="space-y-5">
              {/* Segmented Tab Switcher */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    tab === 'login'
                      ? 'bg-white dark:bg-slate-900 text-accent shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  เข้าสู่ระบบ
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('register')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    tab === 'register'
                      ? 'bg-white dark:bg-slate-900 text-accent shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  สมัครใช้งานใหม่
                </button>
              </div>

              {displayError && (
                <div
                  role="alert"
                  className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-800 dark:text-red-300 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{displayError}</span>
                </div>
              )}

              {tab === 'login' ? (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      เข้าสู่ระบบด้วยชื่อผู้ใช้และรหัสผ่าน
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      ใช้ชื่อผู้ใช้ (Username) หรืออีเมลที่ลงทะเบียนไว้
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      ชื่อผู้ใช้ หรือ อีเมล *
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="เช่น somchai01 หรือ name@gmail.com"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        รหัสผ่าน *
                      </label>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleForgotPassword()}
                        className="text-[11px] font-medium text-accent hover:underline disabled:opacity-50"
                      >
                        ลืมรหัสผ่าน?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่านอย่างน้อย 6 ตัวอักษร"
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg btn-accent disabled:opacity-50 transition-colors"
                  >
                    <Lock className="w-4 h-4" />
                    {busy ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      สมัครบัญชีเจ้าหน้าที่ใหม่
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      หากผู้ดูแลระบบกำหนดสิทธิ์ล่วงหน้าไว้จะเข้าใช้งานได้ทันที หากยังไม่ได้กำหนดสิทธิ์บัญชีจะรอการอนุมัติจากผู้ดูแลระบบเพื่อความปลอดภัยของข้อมูลโรงพยาบาล
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      ชื่อ-นามสกุล *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.inspectorName}
                      value={regFullName}
                      onChange={(e) => setRegFullName(e.target.value)}
                      placeholder="เช่น นายสมชาย วิศวกรรม"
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
                      value={regDepartment}
                      onChange={(e) => setRegDepartment(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      ชื่อผู้ใช้ (Username) หรือ อีเมล *
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={regIdentifier}
                      onChange={(e) => setRegIdentifier(e.target.value)}
                      placeholder="เช่น somchai01 หรือ somchai@gmail.com"
                      className={inputClass}
                    />
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      ชื่อผู้ใช้ใช้ภาษาอังกฤษ ตัวเลข หรือ . _ - (3–32 ตัวอักษร)
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        รหัสผ่าน *
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="อย่างน้อย 6 ตัว"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        ยืนยันรหัสผ่าน *
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder="กรอกซ้ำอีกครั้ง"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPassword}
                      onChange={(e) => setShowPassword(e.target.checked)}
                    />
                    <span>แสดงรหัสผ่าน</span>
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg btn-accent disabled:opacity-50 transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    {busy ? 'กำลังสร้างบัญชี...' : 'สมัครใช้งานและเข้าสู่ระบบ'}
                  </button>
                </form>
              )}
            </div>

            {/* Divider & Google Sign-In Option */}
            <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                หรือเข้าสู่ระบบด่วนด้วยบัญชี Google
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onSignInGoogle}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                เข้าสู่ระบบด้วยบัญชี Google
              </button>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                ผู้ดูแลระบบและเจ้าหน้าที่ที่กำหนดสิทธิ์ล่วงหน้าไว้ด้วยอีเมล Google สามารถกดเข้าสู่ระบบด้วยบัญชี Google ได้ทันที
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};

interface SuspendedViewProps {
  email: string;
  displayName: string;
  onSignOut: () => void;
}

export const SuspendedView: React.FC<SuspendedViewProps> = ({
  email,
  displayName,
  onSignOut,
}) => {
  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 space-y-5">
        <div className="flex items-center gap-3 text-red-700 dark:text-red-400">
          <ShieldAlert className="w-6 h-6 shrink-0" />
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            รอผู้ดูแลระบบอนุมัติสิทธิ์ / บัญชีถูกระงับชั่วคราว
          </h1>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          บัญชี <strong>{displayName}</strong> (
          <span className="font-mono-num">{formatAccountIdentifier(email)}</span>) ยังไม่ได้รับการเปิดใช้งานในระบบ
          เพื่อความปลอดภัยของข้อมูลเครื่องกำเนิดไฟฟ้าโรงพยาบาลสุรินทร์ กรุณาแจ้งผู้ดูแลระบบกลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์ เพื่ออนุมัติและกำหนดระดับสิทธิ์ให้บัญชีนี้ (เมื่ออนุมัติแล้วหน้าจอจะเปิดใช้งานให้อัตโนมัติ)
        </p>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          ออกจากระบบ
        </button>
      </div>
    </div>
  );
};
