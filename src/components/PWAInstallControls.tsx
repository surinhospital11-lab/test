import React, { useState } from 'react';
import { Download, ExternalLink, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

const APK_RELEASE_URL =
  'https://github.com/surinhospital11-lab/test/releases/latest/download/SurinHospital-Generator.apk';
const GITHUB_ACTIONS_URL = 'https://github.com/surinhospital11-lab/test/actions';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Suppress button when already running as an installed PWA / Android APK
  if (isInstalled) {
    return null;
  }

  return (
    <>
      <div className="space-y-1.5">
        {isInstallable ? (
          <button
            type="button"
            onClick={() => void install()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg btn-accent transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            ติดตั้งแอปลงมือถือ
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowGuideModal(true)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-accent bg-accent-soft border border-slate-200 dark:border-slate-700 rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            {isIOS ? 'ติดตั้งแอปบน iPhone' : 'ติดตั้งแอป / โหลด APK'}
          </button>
        )}
      </div>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ติดตั้งแอปลงมือถือและดาวน์โหลด APK"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  ติดตั้งแอปลงมือถือ / ดาวน์โหลดไฟล์ .APK
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ระบบตรวจเช็กเครื่องกำเนิดไฟฟ้าสำรอง โรงพยาบาลสุรินทร์
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  วิธีติดตั้งบน iPhone / iPad (Safari)
                </div>
                <p>1. แตะปุ่ม <strong>แชร์ (Share)</strong> ที่แถบด้านล่างของ Safari</p>
                <p>2. เลื่อนลงแล้วเลือก <strong>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong></p>
                <p>3. กด <strong>เพิ่ม (Add)</strong> เพื่อเปิดใช้งานเต็มจอเหมือนแอปจริง</p>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-slate-700 dark:text-slate-200">
                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    วิธีที่ 1: ติดตั้งเป็นแอป PWA ผ่าน Chrome (แนะนำ)
                  </div>
                  <p>
                    เปิดเว็บผ่าน Google Chrome บน Android แล้วกดเมนู <strong>⋮</strong> มุมขวาบน
                    เลือก <strong>ติดตั้งแอป (Install app)</strong> หรือ{' '}
                    <strong>เพิ่มลงหน้าจอหลัก</strong> (รองรับกล้องถ่ายรูปและล็อกอิน Google ครบถ้วน)
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    วิธีที่ 2: ดาวน์โหลดไฟล์ติดตั้ง Android (.APK)
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">
                    ดาวน์โหลดไฟล์ .APK ที่สร้างอัตโนมัติจาก GitHub (แนะนำเข้าสู่ระบบด้วยชื่อผู้ใช้/รหัสผ่าน)
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href={APK_RELEASE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg btn-accent whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      ดาวน์โหลดไฟล์ .APK ล่าสุด
                    </a>
                    <a
                      href={GITHUB_ACTIONS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      ดูสถานะ Build บน GitHub
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              ปิดหน้าต่าง
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg no-print"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>โหมดออฟไลน์ — กำลังแสดงข้อมูลที่บันทึกไว้ในเครื่อง</span>
    </div>
  );
};
