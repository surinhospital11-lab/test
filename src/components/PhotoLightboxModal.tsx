import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  ImageOff,
  Loader2,
  X,
} from 'lucide-react';
import { FUEL_STATUS_META } from '../data/surinGenerators';
import { getSafeHttpUrl, InspectionPhoto, InspectionRecord } from '../types/generator';
import { formatThaiShortDate } from '../utils/weeklyHistory';

interface PhotoLightboxModalProps {
  record: InspectionRecord;
  photos: InspectionPhoto[];
  loading: boolean;
  initialIndex?: number;
  onClose: () => void;
}

export const PhotoLightboxModal: React.FC<PhotoLightboxModalProps> = ({
  record,
  photos,
  loading,
  initialIndex = 0,
  onClose,
}) => {
  const [activeIndex, setActiveIndex] = useState<number>(initialIndex);

  useEffect(() => {
    setActiveIndex(Math.min(initialIndex, Math.max(0, photos.length - 1)));
  }, [initialIndex, photos.length]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && photos.length > 1) {
        setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length);
      } else if (e.key === 'ArrowRight' && photos.length > 1) {
        setActiveIndex((prev) => (prev + 1) % photos.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, photos.length]);

  const currentPhoto = photos[activeIndex] || null;
  const fuelMeta = FUEL_STATUS_META[record.fuelStatus];
  const safePhotoUrl = getSafeHttpUrl(record.photoUrl);

  const handleDownload = () => {
    if (!currentPhoto) return;
    const link = document.createElement('a');
    link.href = currentPhoto.dataUrl;
    link.download =
      currentPhoto.fileName ||
      `${record.generatorId}_${record.inspectionDate}_${activeIndex + 1}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="ดูรูปภาพหลักฐานการตรวจเช็ก"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {record.generatorName} — {record.building}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
              <span>
                {formatThaiShortDate(record.inspectionDate)} {record.inspectionTime} น.
              </span>
              <span>ผู้ตรวจ: {record.inspectorName}</span>
              <span className={`font-semibold ${fuelMeta.textColor}`}>
                น้ำมัน {record.fuelPercent.toFixed(1)}% ({record.remainingFuelLiters.toLocaleString()} ลิตร)
              </span>
              {record.voltageOutputV != null && <span>ไฟ {record.voltageOutputV}V</span>}
              {record.batteryVoltageV != null && <span>แบต {record.batteryVoltageV}V</span>}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentPhoto && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">บันทึกรูป</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="ปิดหน้าต่างรูปภาพ"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Viewer Area */}
        <div className="relative flex-1 min-h-[280px] bg-slate-950 flex items-center justify-center overflow-hidden p-4">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-slate-300 text-xs">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span>กำลังโหลดรูปภาพหลักฐาน...</span>
            </div>
          ) : currentPhoto ? (
            <>
              <img
                src={currentPhoto.dataUrl}
                alt={currentPhoto.caption || `รูปภาพตรวจเช็ก ${record.generatorName}`}
                className="max-h-[62vh] max-w-full object-contain rounded-md select-none"
              />
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length)
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 border border-white/15"
                    aria-label="รูปก่อนหน้า"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIndex((prev) => (prev + 1) % photos.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 border border-white/15"
                    aria-label="รูปถัดไป"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 text-slate-400 text-xs text-center p-6">
              <ImageOff className="w-8 h-8" />
              <span>ไม่พบไฟล์รูปภาพในระบบ</span>
              {safePhotoUrl && (
                <a
                  href={safePhotoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-400 hover:underline mt-1"
                >
                  เปิดลิงก์รูปภาพภายนอก
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Caption & Thumbnails Footer */}
        <div className="px-4 sm:px-5 py-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          {currentPhoto && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-slate-700 dark:text-slate-200 font-medium">
                {currentPhoto.caption || currentPhoto.fileName}
              </div>
              <div className="text-slate-500 dark:text-slate-400 font-mono-num">
                รูปที่ {activeIndex + 1} / {photos.length}
              </div>
            </div>
          )}

          {photos.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {photos.map((photo, idx) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`shrink-0 rounded-lg overflow-hidden border-2 transition-all ${
                    idx === activeIndex
                      ? 'border-accent ring-2 ring-accent/30'
                      : 'border-slate-200 dark:border-slate-700 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img
                    src={photo.dataUrl}
                    alt={photo.caption || `รูปที่ ${idx + 1}`}
                    className="h-14 w-20 object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {safePhotoUrl && (
            <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">ลิงก์รูปถ่ายเพิ่มเติม:</span>
              <a
                href={safePhotoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-accent font-medium hover:underline"
              >
                เปิดลิงก์ต้นฉบับ
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
