import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Database,
  Download,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  Images,
  List,
  Loader2,
  Minus,
  RefreshCw,
  Server,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  FUEL_STATUS_META,
  MACHINE_STATUS_LABELS,
} from '../data/surinGenerators';
import {
  escapeCsvCell,
  Generator,
  getSafeHttpUrl,
  HospitalSettings,
  InspectionPhoto,
  InspectionRecord,
} from '../types/generator';
import { parseGoogleSheetTsv } from '../utils/sheetImporter';
import {
  buildRecentWeeks,
  extractAvailableWeeks,
  formatThaiShortDate,
  getCurrentWeekKey,
  getWeekKeyForIsoDate,
  sortInspectionsNewestFirst,
  WeekBucket,
} from '../utils/weeklyHistory';
import { compareByUnitAndCode } from '../utils/naturalSort';
import { PhotoLightboxModal } from './PhotoLightboxModal';

interface HistoryViewProps {
  generators: Generator[];
  inspections: InspectionRecord[];
  photoCache: Record<string, InspectionPhoto>;
  settings?: HospitalSettings;
  defaultSupervisorName: string;
  canAcknowledge: boolean;
  canInspect: boolean;
  canDelete?: boolean;
  actionBusy: boolean;
  missingHistoricalCount?: number;
  legacyInspectionsCount?: number;
  onImportHistorical?: () => Promise<boolean>;
  onReplaceWithHistorical?: () => Promise<boolean>;
  onImportTsvRecords?: (
    records: InspectionRecord[],
    updateGenerators?: boolean,
    replaceExisting?: boolean
  ) => Promise<boolean>;
  onDeleteInspection?: (inspectionId: string) => Promise<boolean>;
  onDeleteAllInspections?: () => Promise<boolean>;
  onLoadPhotos: (photoIds: string[]) => Promise<InspectionPhoto[]>;
  onAcknowledge: (inspectionId: string, supervisorName: string) => Promise<boolean>;
  onStartNewInspection: (generatorId?: string) => void;
}

type HistoryTab = 'weekly_matrix' | 'per_unit_weekly' | 'photo_gallery' | 'all_list';

const FREQUENCY_LABELS = {
  daily: 'ตรวจประจำวัน',
  weekly: 'ตรวจประจำสัปดาห์',
  refill_check: 'ตรวจหลังเติมน้ำมัน',
};

const TEST_RUN_LABELS = {
  not_tested: 'ตรวจสภาพปกติ (ไม่สตาร์ท)',
  no_load: 'ทดสอบเดินเครื่องเปล่า (No-Load)',
  with_load: 'ทดสอบจ่ายโหลดจริง (With-Load)',
};

function downloadWeeklyCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const bom = '\uFEFF';
  const csv =
    bom +
    [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface InspectionRecordRowProps {
  rec: InspectionRecord;
  photoCache: Record<string, InspectionPhoto>;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onLoadPhotos: (photoIds: string[]) => Promise<InspectionPhoto[]>;
  onOpenLightbox: (record: InspectionRecord, startIndex?: number) => void;
  canAcknowledge: boolean;
  canDelete?: boolean;
  actionBusy: boolean;
  supervisorInput: string;
  onAcknowledge: (inspectionId: string, supervisorName: string) => Promise<boolean>;
  onRequestAcknowledge?: (record: InspectionRecord) => void;
  onRequestDelete?: (record: InspectionRecord) => void;
  compactHeader?: boolean;
}

const InspectionRecordRow: React.FC<InspectionRecordRowProps> = ({
  rec,
  photoCache,
  isExpanded,
  onToggleExpand,
  onLoadPhotos,
  onOpenLightbox,
  canAcknowledge,
  canDelete = false,
  actionBusy,
  supervisorInput,
  onAcknowledge,
  onRequestAcknowledge,
  onRequestDelete,
  compactHeader = false,
}) => {
  const meta = FUEL_STATUS_META[rec.fuelStatus];
  const photoIds = rec.photoIds || [];
  const photoCount = photoIds.length;
  const safePhotoUrl = getSafeHttpUrl(rec.photoUrl);
  const [loadingThumbs, setLoadingThumbs] = useState(false);

  // Lazy-load thumbnails when user expands this row
  useEffect(() => {
    if (!isExpanded || photoIds.length === 0) return;
    const missing = photoIds.filter((pid) => !photoCache[pid]);
    if (missing.length === 0) return;
    let active = true;
    setLoadingThumbs(true);
    void onLoadPhotos(missing).finally(() => {
      if (active) setLoadingThumbs(false);
    });
    return () => {
      active = false;
    };
  }, [isExpanded, photoIds, photoCache, onLoadPhotos]);

  const loadedPhotos = photoIds
    .map((pid) => photoCache[pid])
    .filter((p): p is InspectionPhoto => Boolean(p));

  return (
    <div className="bg-white dark:bg-slate-900">
      <div className="px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {rec.overallResult === 'abnormal' ? (
              <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            )}
            {!compactHeader && (
              <>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {rec.generatorName}
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-700 dark:text-slate-200 font-medium">
                  {rec.building}
                </span>
                {rec.brand && (
                  <>
                    <span className="text-slate-400">·</span>
                    <span className="text-xs text-slate-600 dark:text-slate-300">
                      {rec.brand}
                    </span>
                  </>
                )}
                <span className="text-slate-400">·</span>
              </>
            )}
            <span className="text-xs text-slate-700 dark:text-slate-200 font-semibold font-mono-num">
              {formatThaiShortDate(rec.inspectionDate)} ({rec.inspectionDate}) {rec.inspectionTime} น.
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {FREQUENCY_LABELS[rec.inspectionFrequency]}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
            <span>ผู้ตรวจ: {rec.inspectorName}</span>
            <span className="font-mono-num">
              น้ำมัน:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {rec.remainingFuelLiters.toLocaleString()}
              </strong>{' '}
              / {rec.tankCapacityLiters.toLocaleString()} ลิตร (
              <span className={`font-semibold ${meta.textColor}`}>
                {rec.fuelPercent.toFixed(2)}% — {meta.label}
              </span>
              )
            </span>
            {(rec.voltageOutputV != null || rec.batteryVoltageV != null) && (
              <span className="font-mono-num text-slate-600 dark:text-slate-300">
                {rec.voltageOutputV != null && `ไฟ ${rec.voltageOutputV}V`}
                {rec.voltageOutputV != null && rec.batteryVoltageV != null && ' · '}
                {rec.batteryVoltageV != null && `แบต ${rec.batteryVoltageV}V`}
              </span>
            )}
            <span>
              รับทราบผล:{' '}
              {rec.acknowledgedStatus === 'acknowledged' ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                  รับทราบแล้ว ({rec.acknowledgedBy})
                </span>
              ) : (
                <span className="text-amber-700 dark:text-amber-400 font-medium">
                  รอผู้รับทราบ
                </span>
              )}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {photoCount > 0 && (
            <button
              type="button"
              onClick={() => onOpenLightbox(rec, 0)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-accent bg-accent-soft border border-slate-200 dark:border-slate-700 rounded-lg hover:opacity-90 whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              ดูรูปภาพ ({photoCount})
            </button>
          )}
          {photoCount === 0 && safePhotoUrl && (
            <a
              href={safePhotoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-accent bg-accent-soft border border-slate-200 dark:border-slate-700 rounded-lg hover:opacity-90 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              เปิดลิงก์รูป
            </a>
          )}
          {canAcknowledge && rec.acknowledgedStatus === 'pending' && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() =>
                onRequestAcknowledge
                  ? onRequestAcknowledge(rec)
                  : void onAcknowledge(rec.id, supervisorInput)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-50 whitespace-nowrap"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              ลงชื่อรับทราบผล
            </button>
          )}
          {canDelete && onRequestDelete && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onRequestDelete(rec)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg hover:bg-red-100 dark:hover:bg-red-950/70 disabled:opacity-50 whitespace-nowrap"
              title="ลบรายการตรวจเช็กนี้"
            >
              <Trash2 className="w-3.5 h-3.5" />
              ลบ
            </button>
          )}
          <button
            type="button"
            onClick={onToggleExpand}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
          >
            {isExpanded ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียดครบ 4 ส่วน'}
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="px-5 py-5 bg-slate-50/70 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
          <div className="space-y-2">
            <h4 className="font-semibold text-slate-900 dark:text-slate-100">
              ส่วนที่ 1: ข้อมูลเครื่อง
            </h4>
            <div className="space-y-1 text-slate-600 dark:text-slate-400">
              <div>
                ยี่ห้อ:{' '}
                <span className="text-slate-900 dark:text-slate-100 font-medium">
                  {rec.brand || 'ยังไม่ระบุยี่ห้อ'}
                </span>
              </div>
              <div>
                ขนาดเครื่อง:{' '}
                <span className="font-mono-num text-slate-900 dark:text-slate-100">
                  {rec.powerRating}
                </span>
              </div>
              <div>
                สถานะเครื่อง:{' '}
                <span className="text-slate-900 dark:text-slate-100">
                  {MACHINE_STATUS_LABELS[rec.machineStatus]}
                </span>
              </div>
              <div>
                ผู้ตรวจสอบ:{' '}
                <span className="text-slate-900 dark:text-slate-100">{rec.inspectorName}</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-semibold text-slate-900 dark:text-slate-100">
              ส่วนที่ 2: ระบบน้ำมัน (6 รายการ)
            </h4>
            <div className="grid grid-cols-2 gap-y-1 gap-x-2 text-slate-600 dark:text-slate-400">
              <div>
                ถังน้ำมัน:{' '}
                <strong
                  className={
                    rec.tankCondition === 'abnormal'
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }
                >
                  {rec.tankCondition === 'normal' ? 'ปกติ' : 'ผิดปกติ'}
                </strong>
              </div>
              <div>
                การรั่วซึม:{' '}
                <strong
                  className={
                    rec.leakCheck === 'found'
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }
                >
                  {rec.leakCheck === 'none' ? 'ไม่พบ' : 'พบ'}
                </strong>
              </div>
              <div>
                มาตรวัด:{' '}
                <strong
                  className={
                    rec.gaugeCheck === 'abnormal'
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }
                >
                  {rec.gaugeCheck === 'normal' ? 'ปกติ' : 'ผิดปกติ'}
                </strong>
              </div>
              <div>
                ท่อ/ข้อต่อ:{' '}
                <strong
                  className={
                    rec.pipeJointCheck === 'abnormal'
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }
                >
                  {rec.pipeJointCheck === 'normal' ? 'ปกติ' : 'ผิดปกติ'}
                </strong>
              </div>
              <div>
                น้ำ/ปนเปื้อน:{' '}
                <strong
                  className={
                    rec.waterContamination === 'found'
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }
                >
                  {rec.waterContamination === 'none'
                    ? 'ไม่พบ'
                    : rec.waterContamination === 'found'
                    ? 'พบ'
                    : 'ไม่ได้ตรวจ'}
                </strong>
              </div>
              <div>
                ความสะอาด:{' '}
                <strong
                  className={
                    rec.areaCleanliness === 'needs_improvement'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }
                >
                  {rec.areaCleanliness === 'normal' ? 'ปกติ' : 'ต้องปรับปรุง'}
                </strong>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-semibold text-slate-900 dark:text-slate-100">
              ส่วนที่ 3: ไฟฟ้า แบตเตอรี่ และเครื่องยนต์
            </h4>
            {rec.voltageCheck === undefined &&
            rec.batteryCondition === undefined &&
            rec.voltageOutputV == null &&
            rec.batteryVoltageV == null ? (
              <p className="text-slate-500 dark:text-slate-400">
                รายการก่อนอัปเดต (ไม่ได้บันทึกข้อมูลส่วนนี้)
              </p>
            ) : (
              <div className="space-y-2 text-slate-600 dark:text-slate-400">
                {rec.testRunStatus && (
                  <div>
                    การทดสอบ:{' '}
                    <span className="text-slate-900 dark:text-slate-100 font-medium">
                      {TEST_RUN_LABELS[rec.testRunStatus]}
                    </span>
                  </div>
                )}

                {(rec.voltageOutputV != null ||
                  rec.frequencyHz != null ||
                  rec.batteryVoltageV != null ||
                  rec.runningHours != null ||
                  rec.coolantTempC != null ||
                  rec.oilPressureBar != null) && (
                  <div className="grid grid-cols-2 gap-y-1 gap-x-2 font-mono-num pb-1.5 border-b border-slate-200 dark:border-slate-700">
                    {rec.voltageOutputV != null && (
                      <div>
                        แรงดัน:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {rec.voltageOutputV} V
                        </strong>
                      </div>
                    )}
                    {rec.frequencyHz != null && (
                      <div>
                        ความถี่:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {rec.frequencyHz} Hz
                        </strong>
                      </div>
                    )}
                    {rec.batteryVoltageV != null && (
                      <div>
                        แบตเตอรี่:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {rec.batteryVoltageV} V
                        </strong>
                      </div>
                    )}
                    {rec.runningHours != null && (
                      <div>
                        ชม.สะสม:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {rec.runningHours.toLocaleString()} ชม.
                        </strong>
                      </div>
                    )}
                    {rec.coolantTempC != null && (
                      <div>
                        อุณหภูมิน้ำ:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {rec.coolantTempC} °C
                        </strong>
                      </div>
                    )}
                    {rec.oilPressureBar != null && (
                      <div>
                        แรงดัน นมค.:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {rec.oilPressureBar} Bar
                        </strong>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-y-1 gap-x-2">
                  {[
                    { label: 'ระบบไฟฟ้า', val: rec.voltageCheck },
                    { label: 'แบตเตอรี่', val: rec.batteryCondition },
                    { label: 'เครื่องชาร์จ', val: rec.batteryChargerCheck },
                    { label: 'น้ำมันเครื่อง', val: rec.engineOilLevel },
                    { label: 'น้ำหล่อเย็น', val: rec.coolantLevel },
                    { label: 'สายพาน/ท่อ', val: rec.beltHoseCheck },
                    { label: 'โหมด ATS', val: rec.atsModeCheck },
                    { label: 'กรอง/ไอเสีย', val: rec.airExhaustCheck },
                  ]
                    .filter((item) => item.val !== undefined)
                    .map((item) => (
                      <div key={item.label}>
                        {item.label}:{' '}
                        <strong
                          className={
                            item.val === 'abnormal'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }
                        >
                          {item.val === 'normal' ? 'ปกติ' : 'ผิดปกติ'}
                        </strong>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h4 className="font-semibold text-slate-900 dark:text-slate-100">
              ส่วนที่ 4: สรุปผลและรูปภาพหลักฐาน
            </h4>
            <div className="space-y-2 text-slate-600 dark:text-slate-400">
              <div>
                ปัญหาที่พบ:{' '}
                <span className="text-slate-900 dark:text-slate-100">
                  {rec.issueDetails || 'ไม่พบปัญหา'}
                </span>
              </div>
              <div>
                การแก้ไข:{' '}
                <span className="text-slate-900 dark:text-slate-100">
                  {rec.correctiveAction || '—'}
                </span>
              </div>

              {photoCount > 0 && (
                <div className="pt-1 space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    รูปถ่ายแนบ ({photoCount} รูป · คลิกเพื่อขยายดู)
                  </div>
                  {loadingThumbs && loadedPhotos.length === 0 ? (
                    <div className="inline-flex items-center gap-1.5 text-slate-500">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>กำลังโหลดรูปภาพ...</span>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {loadedPhotos.map((ph, idx) => (
                        <button
                          key={ph.id}
                          type="button"
                          onClick={() => onOpenLightbox(rec, idx)}
                          className="group relative rounded-lg overflow-hidden border border-slate-300 dark:border-slate-600 hover:border-accent transition-all"
                          title={ph.caption || `ดูรูปภาพที่ ${idx + 1}`}
                        >
                          <img
                            src={ph.dataUrl}
                            alt={ph.caption || `หลักฐานรูปที่ ${idx + 1}`}
                            className="h-16 w-20 object-cover group-hover:scale-105 transition-transform"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {rec.photoEvidenceNote && (
                <div>
                  บันทึกหลักฐาน:{' '}
                  <span className="text-slate-900 dark:text-slate-100">
                    {rec.photoEvidenceNote}
                  </span>
                </div>
              )}
              {safePhotoUrl && (
                <a
                  href={safePhotoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-accent font-medium hover:underline"
                >
                  เปิดลิงก์รูปถ่ายหลักฐาน
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface PhotoGalleryCardProps {
  record: InspectionRecord;
  photoCache: Record<string, InspectionPhoto>;
  onLoadPhotos: (photoIds: string[]) => Promise<InspectionPhoto[]>;
  onOpenLightbox: (record: InspectionRecord, startIndex?: number) => void;
}

const PhotoGalleryCard: React.FC<PhotoGalleryCardProps> = ({
  record,
  photoCache,
  onLoadPhotos,
  onOpenLightbox,
}) => {
  const firstPhotoId = record.photoIds?.[0];
  const firstPhoto = firstPhotoId ? photoCache[firstPhotoId] : undefined;
  const totalPhotos = record.photoIds?.length || 0;
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!firstPhotoId || firstPhoto) return;
    let active = true;
    setLoading(true);
    void onLoadPhotos([firstPhotoId]).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [firstPhotoId, firstPhoto, onLoadPhotos]);

  const fuelMeta = FUEL_STATUS_META[record.fuelStatus];
  const safeExternalUrl = getSafeHttpUrl(record.photoUrl);

  return (
    <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
      {totalPhotos > 0 ? (
        <button
          type="button"
          onClick={() => onOpenLightbox(record, 0)}
          className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden group text-left"
        >
          {firstPhoto ? (
            <img
              src={firstPhoto.dataUrl}
              alt={firstPhoto.caption || `${record.generatorName} ${record.inspectionDate}`}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
            />
          ) : loading ? (
            <div className="w-full h-full flex items-center justify-center text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          ) : (
            <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
              คลิกเพื่อเปิดดูรูปภาพ
            </div>
          )}
          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-slate-950/75 text-white text-[11px] font-mono-num">
            {totalPhotos} รูป
          </span>
          {record.overallResult === 'abnormal' && (
            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-red-600/90 text-white text-[11px] font-medium">
              พบผิดปกติ
            </span>
          )}
        </button>
      ) : safeExternalUrl ? (
        <a
          href={safeExternalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 flex flex-col items-center justify-center gap-2 text-accent hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors p-4 text-center"
        >
          <ExternalLink className="w-6 h-6" />
          <span className="text-xs font-medium">เปิดรูปถ่ายจากลิงก์ภายนอก</span>
        </a>
      ) : null}

      <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between text-xs">
        <div className="space-y-1">
          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
            {record.generatorName} — {record.building}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
            {formatThaiShortDate(record.inspectionDate)} · {record.inspectionTime} น. · ผู้ตรวจ:{' '}
            {record.inspectorName}
          </div>
          {firstPhoto?.caption && (
            <div className="text-slate-700 dark:text-slate-300 line-clamp-1">
              {firstPhoto.caption}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 font-mono-num">
          <span className={`font-semibold ${fuelMeta.textColor}`}>
            น้ำมัน {record.fuelPercent.toFixed(1)}%
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {record.voltageOutputV != null ? `${record.voltageOutputV}V` : ''}
            {record.voltageOutputV != null && record.batteryVoltageV != null ? ' · ' : ''}
            {record.batteryVoltageV != null ? `แบต ${record.batteryVoltageV}V` : ''}
          </span>
        </div>
      </div>
    </article>
  );
};

export const HistoryView: React.FC<HistoryViewProps> = ({
  generators,
  inspections,
  photoCache,
  settings,
  defaultSupervisorName,
  canAcknowledge,
  canInspect,
  canDelete = false,
  actionBusy,
  missingHistoricalCount = 0,
  legacyInspectionsCount = 0,
  onImportHistorical,
  onReplaceWithHistorical,
  onImportTsvRecords,
  onDeleteInspection,
  onDeleteAllInspections,
  onLoadPhotos,
  onAcknowledge,
  onStartNewInspection,
}) => {
  const sortedGenerators = useMemo(
    () => [...generators].sort(compareByUnitAndCode),
    [generators]
  );
  const [activeTab, setActiveTab] = useState<HistoryTab>('weekly_matrix');
  const [supervisorInput, setSupervisorInput] = useState<string>(defaultSupervisorName);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // In-app Confirm Dialog State
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'delete_one'; record: InspectionRecord }
    | { type: 'delete_all' }
    | { type: 'replace_historical' }
    | null
  >(null);

  // Acknowledgement Signing Modal State
  const [ackTarget, setAckTarget] = useState<InspectionRecord | null>(null);
  const [ackSignerName, setAckSignerName] = useState<string>(defaultSupervisorName);
  const [ackError, setAckError] = useState<string | null>(null);
  const [ackSubmitting, setAckSubmitting] = useState<boolean>(false);

  const handleOpenAckModal = (record: InspectionRecord) => {
    setAckTarget(record);
    setAckSignerName(supervisorInput.trim() || defaultSupervisorName);
    setAckError(null);
  };

  const handleConfirmAcknowledge = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!ackTarget || ackSubmitting) return;
    const trimmed = ackSignerName.trim();
    if (!trimmed) {
      setAckError('กรุณาระบุชื่อผู้ลงชื่อรับทราบผล');
      return;
    }
    setAckError(null);
    setAckSubmitting(true);
    try {
      const ok = await onAcknowledge(ackTarget.id, trimmed);
      if (ok) {
        setSupervisorInput(trimmed);
        setAckTarget(null);
      } else {
        setAckError('ไม่สามารถบันทึกการลงชื่อรับทราบผลได้ กรุณาตรวจสอบสิทธิ์หรือลองใหม่อีกครั้ง');
      }
    } catch {
      setAckError('เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล กรุณาลองใหม่อีกครั้ง');
    } finally {
      setAckSubmitting(false);
    }
  };

  // Lightbox Modal State
  const [lightboxState, setLightboxState] = useState<{
    record: InspectionRecord;
    initialIndex: number;
    loading: boolean;
  } | null>(null);

  // Google Sheets / TSV Import Modal State
  const [showTsvModal, setShowTsvModal] = useState(false);
  const [tsvInput, setTsvInput] = useState('');
  const [updateGeneratorsLatest, setUpdateGeneratorsLatest] = useState(true);
  const [replaceExistingBeforeImport, setReplaceExistingBeforeImport] = useState(false);

  const parsedTsv = useMemo(
    () => (tsvInput.trim() ? parseGoogleSheetTsv(tsvInput, generators, settings) : null),
    [tsvInput, generators, settings]
  );

  // Weekly Matrix State
  const [matrixWeekSpan, setMatrixWeekSpan] = useState<4 | 8 | 12 | 20>(8);
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [selectedCell, setSelectedCell] = useState<{
    generatorId: string;
    weekKey: string;
  } | null>(null);

  // Per-Unit Weekly Timeline State
  const [unitTabGeneratorId, setUnitTabGeneratorId] = useState<string>(
    generators[0]?.id || 'gen-01'
  );
  const [showEmptyWeeksInUnitTab, setShowEmptyWeeksInUnitTab] = useState<boolean>(true);

  // Photo Gallery State
  const [galleryGeneratorId, setGalleryGeneratorId] = useState<string>('all');
  const [galleryWeekFilter, setGalleryWeekFilter] = useState<string>('all');
  const [galleryLimit, setGalleryLimit] = useState<number>(18);

  // All List State
  const [selectedGeneratorId, setSelectedGeneratorId] = useState<string>('all');
  const [selectedWeekFilter, setSelectedWeekFilter] = useState<string>('all');
  const [resultFilter, setResultFilter] = useState<'all' | 'normal' | 'abnormal'>('all');
  const [ackFilter, setAckFilter] = useState<'all' | 'pending' | 'acknowledged'>('all');

  const currentWeekKey = useMemo(() => getCurrentWeekKey(), []);

  const handleOpenLightbox = (record: InspectionRecord, initialIndex = 0) => {
    const ids = record.photoIds || [];
    const missing = ids.filter((pid) => !photoCache[pid]);
    setLightboxState({
      record,
      initialIndex,
      loading: missing.length > 0,
    });
    if (missing.length > 0) {
      void onLoadPhotos(ids).finally(() => {
        setLightboxState((prev) =>
          prev && prev.record.id === record.id ? { ...prev, loading: false } : prev
        );
      });
    }
  };

  // Index inspections by `${generatorId}__${weekKey}`
  const recordsByGenAndWeek = useMemo(() => {
    const map = new Map<string, InspectionRecord[]>();
    for (const rec of inspections) {
      const wk = getWeekKeyForIsoDate(rec.inspectionDate);
      if (!wk) continue;
      const key = `${rec.generatorId}__${wk}`;
      const existing = map.get(key);
      if (existing) {
        existing.push(rec);
      } else {
        map.set(key, [rec]);
      }
    }
    for (const [k, list] of map.entries()) {
      map.set(k, sortInspectionsNewestFirst(list));
    }
    return map;
  }, [inspections]);

  // Count total inspections per generator
  const countByGenerator = useMemo(() => {
    const counts = new Map<string, number>();
    for (const rec of inspections) {
      counts.set(rec.generatorId, (counts.get(rec.generatorId) || 0) + 1);
    }
    return counts;
  }, [inspections]);

  // Records that have attached photos or external photo URL
  const recordsWithPhotos = useMemo(
    () =>
      sortInspectionsNewestFirst(
        inspections.filter(
          (rec) => (rec.photoIds && rec.photoIds.length > 0) || Boolean(getSafeHttpUrl(rec.photoUrl))
        )
      ),
    [inspections]
  );

  const filteredPhotoGallery = useMemo(() => {
    return recordsWithPhotos.filter((rec) => {
      if (galleryGeneratorId !== 'all' && rec.generatorId !== galleryGeneratorId) return false;
      if (galleryWeekFilter !== 'all') {
        const wk = getWeekKeyForIsoDate(rec.inspectionDate);
        if (wk !== galleryWeekFilter) return false;
      }
      return true;
    });
  }, [recordsWithPhotos, galleryGeneratorId, galleryWeekFilter]);

  // Matrix visible weeks (newest on the left)
  const visibleWeeks = useMemo(
    () => buildRecentWeeks(matrixWeekSpan, weekOffset),
    [matrixWeekSpan, weekOffset]
  );

  // All weeks present in dataset
  const availableWeeks = useMemo(() => extractAvailableWeeks(inspections), [inspections]);

  // Current week summary KPIs
  const currentWeekStats = useMemo(() => {
    let checkedUnits = 0;
    let abnormalUnits = 0;
    for (const gen of generators) {
      const recs = recordsByGenAndWeek.get(`${gen.id}__${currentWeekKey}`) || [];
      if (recs.length > 0) {
        checkedUnits += 1;
        if (recs.some((r) => r.overallResult === 'abnormal')) {
          abnormalUnits += 1;
        }
      }
    }
    const total = generators.length;
    return {
      checkedUnits,
      abnormalUnits,
      uncheckedUnits: Math.max(0, total - checkedUnits),
      total,
      percent: total > 0 ? Math.round((checkedUnits / total) * 100) : 0,
    };
  }, [generators, recordsByGenAndWeek, currentWeekKey]);

  const pendingCount = useMemo(
    () => inspections.filter((i) => i.acknowledgedStatus === 'pending').length,
    [inspections]
  );

  // Selected matrix cell detail
  const selectedCellDetail = useMemo(() => {
    if (!selectedCell) return null;
    const gen = generators.find((g) => g.id === selectedCell.generatorId);
    const week =
      visibleWeeks.find((w) => w.weekKey === selectedCell.weekKey) ||
      availableWeeks.find((w) => w.weekKey === selectedCell.weekKey);
    if (!gen || !week) return null;
    const records =
      recordsByGenAndWeek.get(`${selectedCell.generatorId}__${selectedCell.weekKey}`) || [];
    return { gen, week, records };
  }, [selectedCell, generators, visibleWeeks, availableWeeks, recordsByGenAndWeek]);

  // Per-unit weekly timeline buckets
  const activeUnitGenerator = useMemo(
    () => sortedGenerators.find((g) => g.id === unitTabGeneratorId) || sortedGenerators[0],
    [sortedGenerators, unitTabGeneratorId]
  );

  const unitWeeklyTimeline = useMemo(() => {
    if (!activeUnitGenerator) return [];
    const baseWeeks: WeekBucket[] = showEmptyWeeksInUnitTab ? buildRecentWeeks(8, 0) : [];

    const weekMap = new Map<string, WeekBucket>();
    for (const w of baseWeeks) {
      weekMap.set(w.weekKey, w);
    }

    for (const w of availableWeeks) {
      const recs = recordsByGenAndWeek.get(`${activeUnitGenerator.id}__${w.weekKey}`) || [];
      if (recs.length > 0 && !weekMap.has(w.weekKey)) {
        weekMap.set(w.weekKey, w);
      }
    }

    return Array.from(weekMap.values())
      .sort((a, b) => b.weekKey.localeCompare(a.weekKey))
      .map((week) => ({
        week,
        records: recordsByGenAndWeek.get(`${activeUnitGenerator.id}__${week.weekKey}`) || [],
      }));
  }, [activeUnitGenerator, showEmptyWeeksInUnitTab, availableWeeks, recordsByGenAndWeek]);

  // Filtered all-records list
  const filteredAllList = useMemo(() => {
    return sortInspectionsNewestFirst(
      inspections.filter((item) => {
        if (selectedGeneratorId !== 'all' && item.generatorId !== selectedGeneratorId) return false;
        if (selectedWeekFilter !== 'all') {
          const wk = getWeekKeyForIsoDate(item.inspectionDate);
          if (wk !== selectedWeekFilter) return false;
        }
        if (resultFilter !== 'all' && item.overallResult !== resultFilter) return false;
        if (ackFilter !== 'all' && item.acknowledgedStatus !== ackFilter) return false;
        return true;
      })
    );
  }, [inspections, selectedGeneratorId, selectedWeekFilter, resultFilter, ackFilter]);

  const handleExportWeeklyMatrixCsv = () => {
    const headers = [
      'หมายเลขเครื่อง',
      'อาคาร / สถานที่ตั้ง',
      'ยี่ห้อ',
      ...visibleWeeks.map((w) => `สัปดาห์ที่ ${w.isoWeek} (${w.shortLabel})`),
    ];
    const rows = sortedGenerators.map((gen) => [
      gen.name,
      gen.building,
      gen.brand,
      ...visibleWeeks.map((w) => {
        const recs = recordsByGenAndWeek.get(`${gen.id}__${w.weekKey}`) || [];
        if (recs.length === 0) return 'ยังไม่ตรวจ';
        const latest = recs[0];
        const hasAbnormal = recs.some((r) => r.overallResult === 'abnormal');
        const statusText = hasAbnormal ? 'ผิดปกติ' : 'ปกติ';
        const countSuffix = recs.length > 1 ? ` · ${recs.length} ครั้ง` : '';
        return `${statusText} (${latest.fuelPercent.toFixed(1)}%${countSuffix})`;
      }),
    ]);
    downloadWeeklyCsv('สรุปการตรวจรายสัปดาห์_แยกตามเครื่อง_รพ_สุรินทร์.csv', headers, rows);
  };

  const handleOpenUnitWeekly = (generatorId: string) => {
    setUnitTabGeneratorId(generatorId);
    setActiveTab('per_unit_weekly');
  };

  const lightboxPhotos = useMemo(() => {
    if (!lightboxState) return [];
    const ids = lightboxState.record.photoIds || [];
    return ids
      .map((pid) => photoCache[pid])
      .filter((item): item is InspectionPhoto => Boolean(item));
  }, [lightboxState, photoCache]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            ติดตามประวัติการตรวจเช็กแยกตามเครื่องกำเนิดไฟฟ้าในแต่ละสัปดาห์ พร้อมเรียกดูรูปภาพหลักฐาน
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
            ประวัติการตรวจเช็กรายสัปดาห์ ({inspections.length} รายการ)
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
          <span>
            สัปดาห์นี้ตรวจครบ:{' '}
            <strong className="font-mono-num text-emerald-700 dark:text-emerald-400">
              {currentWeekStats.checkedUnits}/{currentWeekStats.total} เครื่อง (
              {currentWeekStats.percent}%)
            </strong>
          </span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span>
            รอรับทราบผล:{' '}
            <strong className="font-mono-num text-amber-700 dark:text-amber-400">
              {pendingCount} รายการ
            </strong>
          </span>
        </div>
      </div>

      {/* One-Click Historical Replace / Import & Cleanup Banner */}
      {canInspect && (missingHistoricalCount > 0 || (canDelete && legacyInspectionsCount > 0)) && (
        <section className="bg-accent-soft border border-accent/30 rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-accent shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {legacyInspectionsCount > 0
                  ? `พบข้อมูลเก่า/ทดสอบในระบบ ${legacyInspectionsCount} รายการ และข้อมูลชุดใหม่ 176 รายการ (11 ส.ค. – 10 ธ.ค. 2569)`
                  : `พบข้อมูลตรวจเช็กย้อนหลัง ${missingHistoricalCount} รายการ (11 ส.ค. – 10 ธ.ค. 2569)`}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {canDelete
                  ? 'สามารถกดปุ่มด้านขวาเพื่อลบข้อมูลเก่าทั้งหมดทิ้ง แล้วนำเข้าข้อมูลจริงจากแบบฟอร์มทั้ง 176 รายการแทนที่ทันที'
                  : 'ข้อมูลจากแบบฟอร์ม Google Forms เดิมของโรงพยาบาลสุรินทร์ พร้อมนำเข้าสู่ฐานข้อมูล Firebase โดยไม่ซ้ำซ้อน'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canDelete && onReplaceWithHistorical && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setConfirmAction({ type: 'replace_historical' })}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg btn-accent disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {actionBusy ? 'กำลังดำเนินการ...' : 'ลบข้อมูลเก่าและนำเข้า 176 รายการ'}
              </button>
            )}
            {missingHistoricalCount > 0 && onImportHistorical && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void onImportHistorical()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                นำเข้าเฉพาะที่ขาด ({missingHistoricalCount})
              </button>
            )}
          </div>
        </section>
      )}

      {/* View Mode Switcher & Supervisor Name Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(
            [
              {
                id: 'weekly_matrix',
                label: 'ตารางรายสัปดาห์ (10 เครื่อง)',
                icon: CalendarDays,
              },
              {
                id: 'per_unit_weekly',
                label: 'แยกรายเครื่องทีละสัปดาห์',
                icon: Server,
              },
              {
                id: 'photo_gallery',
                label: `คลังรูปภาพ (${recordsWithPhotos.length})`,
                icon: Images,
              },
              {
                id: 'all_list',
                label: 'รายการทั้งหมด',
                icon: List,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-accent shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canInspect && onImportTsvRecords && (
            <button
              type="button"
              onClick={() => setShowTsvModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-accent" />
              นำเข้าจาก Sheets / TSV
            </button>
          )}

          {canDelete && onDeleteAllInspections && inspections.length > 0 && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => setConfirmAction({ type: 'delete_all' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg hover:bg-red-100 dark:hover:bg-red-950/70 disabled:opacity-50 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              ลบข้อมูลตรวจเช็กทั้งหมด
            </button>
          )}

          {canAcknowledge && (
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                ผู้รับทราบผล:
              </label>
              <input
                type="text"
                value={supervisorInput}
                onChange={(e) => setSupervisorInput(e.target.value)}
                placeholder="ระบุชื่อหัวหน้างาน"
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg w-48 sm:w-52 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-accent"
              />
            </div>
          )}
        </div>
      </section>

      {/* TAB 1: WEEKLY MATRIX (10 GENERATORS × WEEKS) */}
      {activeTab === 'weekly_matrix' && (
        <div className="space-y-4">
          {/* Matrix Controls */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {([4, 8, 12, 20] as const).map((span) => (
                  <button
                    key={span}
                    type="button"
                    onClick={() => setMatrixWeekSpan(span)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap font-mono-num ${
                      matrixWeekSpan === span
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {span} สัปดาห์
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setWeekOffset((prev) => prev + matrixWeekSpan)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  ย้อนหลัง
                </button>
                {weekOffset > 0 && (
                  <button
                    type="button"
                    onClick={() => setWeekOffset(0)}
                    className="px-2.5 py-1.5 text-xs font-medium text-accent bg-accent-soft border border-slate-200 dark:border-slate-700 rounded-lg whitespace-nowrap"
                  >
                    สัปดาห์นี้
                  </button>
                )}
                <button
                  type="button"
                  disabled={weekOffset === 0}
                  onClick={() => setWeekOffset((prev) => Math.max(0, prev - matrixWeekSpan))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 whitespace-nowrap"
                >
                  ถัดไป
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                {!(matrixWeekSpan === 20 && weekOffset === 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setMatrixWeekSpan(20);
                      setWeekOffset(0);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium text-accent bg-accent-soft border border-slate-200 dark:border-slate-700 rounded-lg hover:opacity-90 whitespace-nowrap"
                  >
                    ดู 20 สัปดาห์ (ส.ค.–ธ.ค.)
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ปกติ
                </span>
                <span className="inline-flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                  ผิดปกติ
                </span>
                <span className="inline-flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5 text-accent" />
                  มีรูปถ่าย
                </span>
                <span className="inline-flex items-center gap-1">
                  <Minus className="w-3.5 h-3.5 text-slate-400" />
                  ยังไม่ตรวจ
                </span>
              </div>
              <button
                type="button"
                onClick={handleExportWeeklyMatrixCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                ส่งออกรายสัปดาห์ CSV
              </button>
            </div>
          </section>

          {/* Matrix Table */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60">
                    <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-800 py-3 px-4 font-semibold text-slate-700 dark:text-slate-200 min-w-[200px] border-r border-slate-200 dark:border-slate-700">
                      เครื่องกำเนิดไฟฟ้า (1–{sortedGenerators.length})
                    </th>
                    {visibleWeeks.map((week) => (
                      <th
                        key={week.weekKey}
                        className={`py-2.5 px-3 text-center font-semibold min-w-[112px] border-r last:border-r-0 border-slate-200/70 dark:border-slate-800 ${
                          week.isCurrentWeek
                            ? 'bg-accent-soft text-accent'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="font-mono-num">
                          สัปดาห์ {week.isoWeek}
                          {week.isCurrentWeek ? ' · นี้' : ''}
                        </div>
                        <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400 mt-0.5 whitespace-nowrap">
                          {week.shortLabel}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {sortedGenerators.map((gen) => (
                    <tr
                      key={gen.id}
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 py-2.5 px-4 border-r border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => handleOpenUnitWeekly(gen.id)}
                          className="text-left group w-full"
                          title={`ดูประวัติรายสัปดาห์ทั้งหมดของ${gen.name}`}
                        >
                          <div className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-accent transition-colors flex items-center justify-between gap-2">
                            <span>{gen.name}</span>
                            <span className="text-[10px] font-normal text-slate-400 dark:text-slate-500 font-mono-num">
                              {countByGenerator.get(gen.id) || 0} ครั้ง
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                            {gen.building}
                          </div>
                        </button>
                      </td>

                      {visibleWeeks.map((week) => {
                        const recs = recordsByGenAndWeek.get(`${gen.id}__${week.weekKey}`) || [];
                        const isSelected =
                          selectedCell?.generatorId === gen.id &&
                          selectedCell?.weekKey === week.weekKey;
                        const hasAbnormal = recs.some((r) => r.overallResult === 'abnormal');
                        const hasPhoto = recs.some(
                          (r) => (r.photoIds && r.photoIds.length > 0) || Boolean(r.photoUrl)
                        );
                        const latest = recs[0];

                        return (
                          <td
                            key={week.weekKey}
                            className={`p-1.5 text-center border-r last:border-r-0 border-slate-200/60 dark:border-slate-800/80 ${
                              week.isCurrentWeek ? 'bg-accent-soft/40' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedCell(
                                  isSelected
                                    ? null
                                    : { generatorId: gen.id, weekKey: week.weekKey }
                                )
                              }
                              className={`w-full rounded-lg px-2 py-2 transition-all text-center ${
                                isSelected
                                  ? 'ring-2 ring-accent bg-white dark:bg-slate-800 shadow-xs'
                                  : recs.length > 0
                                  ? hasAbnormal
                                    ? 'bg-red-50/90 dark:bg-red-950/40 hover:bg-red-100/80 dark:hover:bg-red-950/60 border border-red-200/80 dark:border-red-900/60'
                                    : 'bg-emerald-50/80 dark:bg-emerald-950/30 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-900/50'
                                  : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/70 text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {recs.length > 0 && latest ? (
                                <div className="space-y-0.5">
                                  <div className="flex items-center justify-center gap-1">
                                    {hasAbnormal ? (
                                      <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                                    ) : (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    )}
                                    <span
                                      className={`font-mono-num font-semibold ${
                                        hasAbnormal
                                          ? 'text-red-700 dark:text-red-300'
                                          : 'text-emerald-800 dark:text-emerald-300'
                                      }`}
                                    >
                                      {latest.fuelPercent.toFixed(0)}%
                                    </span>
                                    {hasPhoto && (
                                      <Camera className="w-3 h-3 text-accent shrink-0" />
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono-num">
                                    {recs.length > 1
                                      ? `${recs.length} ครั้ง`
                                      : formatThaiShortDate(latest.inspectionDate)
                                          .split(' ')
                                          .slice(0, 2)
                                          .join(' ')}
                                  </div>
                                </div>
                              ) : (
                                <div className="py-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                                  —
                                </div>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60">
                    <td className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-800 py-2.5 px-4 font-semibold text-slate-700 dark:text-slate-200 border-r border-slate-200 dark:border-slate-700">
                      สรุปตรวจครบต่อสัปดาห์
                    </td>
                    {visibleWeeks.map((week) => {
                      const checked = generators.filter(
                        (g) =>
                          (recordsByGenAndWeek.get(`${g.id}__${week.weekKey}`)?.length || 0) > 0
                      ).length;
                      return (
                        <td
                          key={week.weekKey}
                          className="py-2.5 px-3 text-center font-mono-num font-semibold text-slate-700 dark:text-slate-300 border-r last:border-r-0 border-slate-200/70 dark:border-slate-800"
                        >
                          <span
                            className={
                              checked === generators.length && generators.length > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : checked > 0
                                ? 'text-slate-900 dark:text-slate-100'
                                : 'text-slate-400 dark:text-slate-500'
                            }
                          >
                            {checked}/{generators.length}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="px-4 py-2.5 bg-slate-50/50 dark:bg-slate-800/30 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span>
                คลิกที่ช่องใดก็ได้ในตารางเพื่อดูรายละเอียดและรูปถ่ายของเครื่องและสัปดาห์นั้น หรือคลิกชื่อเครื่องเพื่อดูประวัติย้อนหลังทีละสัปดาห์
              </span>
            </div>
          </section>

          {/* Selected Cell Detail Panel */}
          {selectedCellDetail && (
            <section className="bg-white dark:bg-slate-900 border border-accent/40 rounded-xl overflow-hidden shadow-xs">
              <div className="px-5 py-3.5 bg-accent-soft border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-accent">
                    สัปดาห์ที่ {selectedCellDetail.week.isoWeek} · {selectedCellDetail.week.fullLabel}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {selectedCellDetail.gen.name} ({selectedCellDetail.gen.brand}) —{' '}
                    {selectedCellDetail.gen.building}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenUnitWeekly(selectedCellDetail.gen.id)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    ดูทุกสัปดาห์ของเครื่องนี้
                  </button>
                  {canInspect && (
                    <button
                      type="button"
                      onClick={() => onStartNewInspection(selectedCellDetail.gen.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg btn-accent whitespace-nowrap"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      บันทึกตรวจเครื่องนี้
                    </button>
                  )}
                </div>
              </div>

              {selectedCellDetail.records.length === 0 ? (
                <div className="py-8 px-6 text-center space-y-2">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    ยังไม่มีบันทึกการตรวจเช็ก {selectedCellDetail.gen.name} ในสัปดาห์{' '}
                    {selectedCellDetail.week.fullLabel}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {selectedCellDetail.records.map((rec) => (
                    <InspectionRecordRow
                      key={rec.id}
                      rec={rec}
                      photoCache={photoCache}
                      compactHeader
                      isExpanded={expandedId === rec.id}
                      onToggleExpand={() => setExpandedId(expandedId === rec.id ? null : rec.id)}
                      onLoadPhotos={onLoadPhotos}
                      onOpenLightbox={handleOpenLightbox}
                      canAcknowledge={canAcknowledge}
                      canDelete={canDelete}
                      actionBusy={actionBusy}
                      supervisorInput={supervisorInput}
                      onAcknowledge={onAcknowledge}
                      onRequestAcknowledge={handleOpenAckModal}
                      onRequestDelete={(targetRec) =>
                        setConfirmAction({ type: 'delete_one', record: targetRec })
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 2: PER-UNIT WEEKLY TIMELINE */}
      {activeTab === 'per_unit_weekly' && activeUnitGenerator && (
        <div className="space-y-4">
          {/* Unit Selector Grid (10 Units) */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                เลือกเครื่องกำเนิดไฟฟ้าเพื่อดูประวัติการตรวจแต่ละสัปดาห์
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showEmptyWeeksInUnitTab}
                  onChange={(e) => setShowEmptyWeeksInUnitTab(e.target.checked)}
                />
                <span>แสดงสัปดาห์ที่ยังไม่ได้ตรวจด้วย (8 สัปดาห์ล่าสุด)</span>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {sortedGenerators.map((gen) => {
                const active = gen.id === activeUnitGenerator.id;
                const totalForUnit = countByGenerator.get(gen.id) || 0;
                const checkedThisWeek =
                  (recordsByGenAndWeek.get(`${gen.id}__${currentWeekKey}`)?.length || 0) > 0;
                return (
                  <button
                    key={gen.id}
                    type="button"
                    onClick={() => setUnitTabGeneratorId(gen.id)}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'border-accent bg-accent-soft'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-xs font-semibold ${
                          active ? 'text-accent' : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {gen.name}
                      </span>
                      {checkedThisWeek ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0" />
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {gen.building}
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono-num mt-1">
                      บันทึกแล้ว {totalForUnit} ครั้ง
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Generator Summary Strip */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {activeUnitGenerator.name} — {activeUnitGenerator.building}
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  ({activeUnitGenerator.brand} · {activeUnitGenerator.powerRating})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400 font-mono-num">
                <span>
                  น้ำมันปัจจุบัน:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {activeUnitGenerator.currentFuelLiters.toLocaleString()} /{' '}
                    {activeUnitGenerator.tankCapacityLiters.toLocaleString()} ลิตร (
                    {activeUnitGenerator.fuelPercent.toFixed(2)}%)
                  </strong>
                </span>
                <span>
                  สถานะ:{' '}
                  <strong className={FUEL_STATUS_META[activeUnitGenerator.fuelStatus].textColor}>
                    {FUEL_STATUS_META[activeUnitGenerator.fuelStatus].label}
                  </strong>
                </span>
                <span>ตรวจล่าสุด: {activeUnitGenerator.lastCheckedAt}</span>
              </div>
            </div>

            {canInspect && (
              <button
                type="button"
                onClick={() => onStartNewInspection(activeUnitGenerator.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent whitespace-nowrap shrink-0"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                บันทึกตรวจ {activeUnitGenerator.name}
              </button>
            )}
          </section>

          {/* Week-by-Week Timeline Cards */}
          {unitWeeklyTimeline.length === 0 ? (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-12 px-6 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                ยังไม่มีประวัติการตรวจเช็กของ {activeUnitGenerator.name}
              </p>
              {canInspect && (
                <button
                  type="button"
                  onClick={() => onStartNewInspection(activeUnitGenerator.id)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg btn-accent"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  เริ่มบันทึกตรวจเครื่องนี้
                </button>
              )}
            </section>
          ) : (
            <div className="space-y-3">
              {unitWeeklyTimeline.map(({ week, records }) => {
                const hasAbnormal = records.some((r) => r.overallResult === 'abnormal');
                const latest = records[0];
                return (
                  <section
                    key={week.weekKey}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                  >
                    <div
                      className={`px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 ${
                        week.isCurrentWeek
                          ? 'bg-accent-soft'
                          : 'bg-slate-50/70 dark:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <CalendarDays className="w-4 h-4 text-accent shrink-0" />
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          สัปดาห์ที่ {week.isoWeek} · {week.fullLabel}
                        </span>
                        {week.isCurrentWeek && (
                          <span className="text-[11px] font-semibold text-accent">
                            (สัปดาห์ปัจจุบัน)
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs">
                        {records.length > 0 && latest ? (
                          <>
                            <span className="font-mono-num text-slate-600 dark:text-slate-300">
                              ตรวจแล้ว{' '}
                              <strong className="text-slate-900 dark:text-slate-100">
                                {records.length}
                              </strong>{' '}
                              ครั้ง · ล่าสุด{' '}
                              <strong className={FUEL_STATUS_META[latest.fuelStatus].textColor}>
                                {latest.fuelPercent.toFixed(1)}%
                              </strong>
                            </span>
                            <span
                              className={`font-semibold ${
                                hasAbnormal
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {hasAbnormal ? 'พบผิดปกติ' : 'ปกติ'}
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">
                            ยังไม่มีบันทึกการตรวจในสัปดาห์นี้
                          </span>
                        )}
                      </div>
                    </div>

                    {records.length > 0 ? (
                      <div className="divide-y divide-slate-200 dark:divide-slate-800">
                        {records.map((rec) => (
                          <InspectionRecordRow
                            key={rec.id}
                            rec={rec}
                            photoCache={photoCache}
                            compactHeader
                            isExpanded={expandedId === rec.id}
                            onToggleExpand={() =>
                              setExpandedId(expandedId === rec.id ? null : rec.id)
                            }
                            onLoadPhotos={onLoadPhotos}
                            onOpenLightbox={handleOpenLightbox}
                            canAcknowledge={canAcknowledge}
                            canDelete={canDelete}
                            actionBusy={actionBusy}
                            supervisorInput={supervisorInput}
                            onAcknowledge={onAcknowledge}
                            onRequestAcknowledge={handleOpenAckModal}
                            onRequestDelete={(targetRec) =>
                              setConfirmAction({ type: 'delete_one', record: targetRec })
                            }
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="px-5 py-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>ไม่มีรายการบันทึกของ {activeUnitGenerator.name} ในช่วงเวลานี้</span>
                        {week.isCurrentWeek && canInspect && (
                          <button
                            type="button"
                            onClick={() => onStartNewInspection(activeUnitGenerator.id)}
                            className="text-accent font-medium hover:underline"
                          >
                            + บันทึกตรวจสัปดาห์นี้
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PHOTO GALLERY */}
      {activeTab === 'photo_gallery' && (
        <div className="space-y-4">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={galleryGeneratorId}
                onChange={(e) => setGalleryGeneratorId(e.target.value)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-accent"
              >
                <option value="all">ทุกเครื่องกำเนิดไฟฟ้า (1–{sortedGenerators.length})</option>
                {sortedGenerators.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.brand}) — {g.building}
                  </option>
                ))}
              </select>

              <select
                value={galleryWeekFilter}
                onChange={(e) => setGalleryWeekFilter(e.target.value)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-accent"
              >
                <option value="all">ทุกสัปดาห์</option>
                {availableWeeks.map((w) => (
                  <option key={w.weekKey} value={w.weekKey}>
                    สัปดาห์ที่ {w.isoWeek} ({w.shortLabel}){w.isCurrentWeek ? ' — สัปดาห์นี้' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
              พบรายการที่มีรูปภาพ {filteredPhotoGallery.length} รายการ
            </div>
          </section>

          {filteredPhotoGallery.length === 0 ? (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-12 px-6 text-center space-y-3">
              <Camera className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm text-slate-600 dark:text-slate-400">
                ยังไม่มีรูปภาพหลักฐานการตรวจเช็กในเงื่อนไขที่เลือก
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                สามารถถ่ายรูปหรือแนบรูปภาพได้สูงสุด 3 รูปต่อครั้งในหน้าบันทึกตรวจเช็ก (ส่วนที่ 4)
              </p>
              {canInspect && (
                <button
                  type="button"
                  onClick={() =>
                    onStartNewInspection(
                      galleryGeneratorId !== 'all' ? galleryGeneratorId : undefined
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg btn-accent"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  ไปหน้าบันทึกตรวจเช็กพร้อมแนบรูป
                </button>
              )}
            </section>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredPhotoGallery.slice(0, galleryLimit).map((rec) => (
                  <PhotoGalleryCard
                    key={rec.id}
                    record={rec}
                    photoCache={photoCache}
                    onLoadPhotos={onLoadPhotos}
                    onOpenLightbox={handleOpenLightbox}
                  />
                ))}
              </div>
              {filteredPhotoGallery.length > galleryLimit && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setGalleryLimit((prev) => prev + 18)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    แสดงรูปภาพเพิ่มเติม ({filteredPhotoGallery.length - galleryLimit} รายการ)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 4: ALL RECORDS CHRONOLOGICAL LIST */}
      {activeTab === 'all_list' && (
        <div className="space-y-4">
          {/* Filter Toolbar */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center gap-3">
            <select
              value={selectedGeneratorId}
              onChange={(e) => setSelectedGeneratorId(e.target.value)}
              className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-accent"
            >
              <option value="all">ทุกเครื่องกำเนิดไฟฟ้า (1–{sortedGenerators.length})</option>
              {sortedGenerators.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.brand}) — {g.building}
                </option>
              ))}
            </select>

            <select
              value={selectedWeekFilter}
              onChange={(e) => setSelectedWeekFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-accent"
            >
              <option value="all">ทุกสัปดาห์</option>
              {availableWeeks.map((w) => (
                <option key={w.weekKey} value={w.weekKey}>
                  สัปดาห์ที่ {w.isoWeek} ({w.shortLabel}){w.isCurrentWeek ? ' — สัปดาห์นี้' : ''}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  { value: 'all', label: 'ทั้งหมด' },
                  { value: 'normal', label: 'ปกติ' },
                  { value: 'abnormal', label: 'ผิดปกติ' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setResultFilter(opt.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    resultFilter === opt.value
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  { value: 'all', label: 'ทุกสถานะรับทราบ' },
                  { value: 'pending', label: 'รอรับทราบ' },
                  { value: 'acknowledged', label: 'รับทราบแล้ว' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setAckFilter(opt.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    ackFilter === opt.value
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          {/* Inspection Records List */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {filteredAllList.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  ยังไม่มีรายการตรวจเช็กที่ตรงตามตัวกรอง
                </p>
                {canInspect && (
                  <button
                    type="button"
                    onClick={() =>
                      onStartNewInspection(
                        selectedGeneratorId !== 'all' ? selectedGeneratorId : undefined
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg btn-accent"
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    บันทึกการตรวจเช็กใหม่
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredAllList.map((rec) => (
                  <InspectionRecordRow
                    key={rec.id}
                    rec={rec}
                    photoCache={photoCache}
                    isExpanded={expandedId === rec.id}
                    onToggleExpand={() => setExpandedId(expandedId === rec.id ? null : rec.id)}
                    onLoadPhotos={onLoadPhotos}
                    onOpenLightbox={handleOpenLightbox}
                    canAcknowledge={canAcknowledge}
                    canDelete={canDelete}
                    actionBusy={actionBusy}
                    supervisorInput={supervisorInput}
                    onAcknowledge={onAcknowledge}
                    onRequestAcknowledge={handleOpenAckModal}
                    onRequestDelete={(targetRec) =>
                      setConfirmAction({ type: 'delete_one', record: targetRec })
                    }
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Full-Screen Photo Lightbox Modal */}
      {lightboxState && (
        <PhotoLightboxModal
          record={lightboxState.record}
          photos={lightboxPhotos}
          loading={lightboxState.loading}
          initialIndex={lightboxState.initialIndex}
          onClose={() => setLightboxState(null)}
        />
      )}

      {/* Google Sheets / TSV Batch Import Modal */}
      {showTsvModal && onImportTsvRecords && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  นำเข้าประวัติจาก Google Sheets / TSV
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  คัดลอกแถวข้อมูลจาก Google Sheets (คั่นด้วย Tab ตามโครงสร้างฟอร์มเดิมของ รพ.สุรินทร์) แล้ววางด้านล่าง
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTsvModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  วางข้อมูลจาก Google Sheets (รองรับหัวตารางและข้อความหลายบรรทัดในเครื่องหมายคำพูด)
                </label>
                <textarea
                  rows={7}
                  value={tsvInput}
                  onChange={(e) => setTsvInput(e.target.value)}
                  placeholder="ประทับเวลา	ชื่อ-นามสกุลผู้ตรวจสอบ	วันที่และเวลาที่ตรวจเช็ก	เครื่องกำเนิดไฟฟ้า...	ระดับน้ำมันคงเหลือ (ลิตร)..."
                  className="w-full px-3 py-2.5 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-accent"
                />
              </div>

              {parsedTsv && (
                <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center gap-4">
                    <span>
                      อ่านข้อมูลได้:{' '}
                      <strong className="font-mono-num text-emerald-700 dark:text-emerald-400">
                        {parsedTsv.records.length} รายการ
                      </strong>
                    </span>
                    {parsedTsv.skippedRows > 0 && (
                      <span>
                        ข้ามแถวว่าง/ไม่สมบูรณ์:{' '}
                        <strong className="font-mono-num text-slate-700 dark:text-slate-200">
                          {parsedTsv.skippedRows} แถว
                        </strong>
                      </span>
                    )}
                    <span>
                      พบผิดปกติ / Alarm / เกินความจุถัง:{' '}
                      <strong className="font-mono-num text-red-700 dark:text-red-400">
                        {parsedTsv.records.filter((r) => r.overallResult === 'abnormal').length} รายการ
                      </strong>
                    </span>
                  </div>

                  {parsedTsv.warnings.length > 0 && (
                    <div className="text-amber-700 dark:text-amber-400 space-y-0.5">
                      {parsedTsv.warnings.slice(0, 5).map((w, i) => (
                        <div key={i}>• {w}</div>
                      ))}
                    </div>
                  )}

                  {parsedTsv.records.length > 0 && (
                    <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-white dark:bg-slate-900">
                      <div className="px-3 py-2 bg-slate-100/70 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200">
                        ตัวอย่างรายการที่จะนำเข้า ({Math.min(8, parsedTsv.records.length)} จาก{' '}
                        {parsedTsv.records.length} รายการ)
                      </div>
                      <div className="divide-y divide-slate-200 dark:divide-slate-800">
                        {parsedTsv.records.slice(0, 8).map((rec) => (
                          <div
                            key={rec.id}
                            className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="space-x-2">
                              <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                                {rec.inspectionDate} {rec.inspectionTime}
                              </span>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {rec.generatorName}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400">
                                ({rec.inspectorName})
                              </span>
                            </div>
                            <div className="flex items-center gap-2 font-mono-num">
                              <span>
                                {rec.remainingFuelLiters.toLocaleString()}/
                                {rec.tankCapacityLiters.toLocaleString()} ล. ({rec.fuelPercent.toFixed(1)}%)
                              </span>
                              {rec.overallResult === 'abnormal' ? (
                                <span className="text-red-700 dark:text-red-400 font-semibold">
                                  ผิดปกติ
                                </span>
                              ) : (
                                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                  ปกติ
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 pt-1">
                    <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={updateGeneratorsLatest}
                        onChange={(e) => setUpdateGeneratorsLatest(e.target.checked)}
                      />
                      <span>อัปเดตระดับน้ำมันล่าสุดของเครื่องจากแถวล่าสุดด้วย</span>
                    </label>
                    {canDelete && (
                      <label className="flex items-center gap-2 text-red-700 dark:text-red-400 cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={replaceExistingBeforeImport}
                          onChange={(e) => setReplaceExistingBeforeImport(e.target.checked)}
                        />
                        <span>ลบข้อมูลตรวจเช็กเก่าทั้งหมดทิ้งก่อนนำเข้าชุดใหม่นี้</span>
                      </label>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTsvModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={actionBusy || !parsedTsv || parsedTsv.records.length === 0}
                onClick={async () => {
                  if (!parsedTsv || parsedTsv.records.length === 0) return;
                  const ok = await onImportTsvRecords(
                    parsedTsv.records,
                    updateGeneratorsLatest,
                    replaceExistingBeforeImport
                  );
                  if (ok) {
                    setTsvInput('');
                    setReplaceExistingBeforeImport(false);
                    setShowTsvModal(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg btn-accent disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {actionBusy
                  ? 'กำลังนำเข้าข้อมูล...'
                  : replaceExistingBeforeImport
                  ? `ลบของเก่าและนำเข้า ${parsedTsv?.records.length || 0} รายการ`
                  : `นำเข้า ${parsedTsv?.records.length || 0} รายการลงระบบ`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Delete / Replace Actions */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-sm">
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 ${
                    confirmAction.type === 'replace_historical'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                />
                <span>
                  {confirmAction.type === 'delete_one'
                    ? 'ยืนยันการลบรายการตรวจเช็ก'
                    : confirmAction.type === 'delete_all'
                    ? 'ยืนยันการลบข้อมูลตรวจเช็กทั้งหมด'
                    : 'ยืนยันลบข้อมูลเก่าและนำเข้า 176 รายการใหม่'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                aria-label="ปิดหน้าต่างยืนยัน"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 text-xs text-slate-600 dark:text-slate-300 space-y-2">
              {confirmAction.type === 'delete_one' ? (
                <>
                  <p>คุณต้องการลบประวัติการตรวจเช็กเครื่องกำเนิดไฟฟ้ารายการนี้ใช่หรือไม่?</p>
                  <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3 space-y-1 text-slate-800 dark:text-slate-200">
                    <div className="font-semibold">
                      {confirmAction.record.generatorName} — {confirmAction.record.building}
                    </div>
                    <div className="font-mono-num">
                      วันที่ {formatThaiShortDate(confirmAction.record.inspectionDate)} เวลา{' '}
                      {confirmAction.record.inspectionTime} น.
                    </div>
                    <div>ผู้ตรวจ: {confirmAction.record.inspectorName}</div>
                  </div>
                </>
              ) : confirmAction.type === 'delete_all' ? (
                <p>
                  ระบบจะลบประวัติการตรวจเช็กเครื่องกำเนิดไฟฟ้าทั้งหมดในระบบจำนวน{' '}
                  <strong className="font-mono-num text-red-700 dark:text-red-400">
                    {inspections.length} รายการ
                  </strong>{' '}
                  (รวมถึงรูปภาพหลักฐานที่แนบไว้) การดำเนินการนี้ไม่สามารถย้อนกลับได้
                </p>
              ) : (
                <p>
                  ระบบจะลบข้อมูลการตรวจเช็กเก่าทั้งหมด ({inspections.length} รายการ) ทิ้งก่อน แล้วนำเข้าข้อมูลชุดใหม่จำนวน{' '}
                  <strong className="font-mono-num text-slate-900 dark:text-slate-100">
                    176 รายการ (11 ส.ค. – 10 ธ.ค. 2569)
                  </strong>{' '}
                  พร้อมอัปเดตสถานะน้ำมันล่าสุดของเครื่องทั้ง 10 เครื่องให้ตรงกับข้อมูลล่าสุด
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setConfirmAction(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={async () => {
                  let ok = false;
                  if (confirmAction.type === 'delete_one' && onDeleteInspection) {
                    ok = await onDeleteInspection(confirmAction.record.id);
                  } else if (confirmAction.type === 'delete_all' && onDeleteAllInspections) {
                    ok = await onDeleteAllInspections();
                  } else if (
                    confirmAction.type === 'replace_historical' &&
                    onReplaceWithHistorical
                  ) {
                    ok = await onReplaceWithHistorical();
                  }
                  if (ok) setConfirmAction(null);
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg disabled:opacity-50 ${
                  confirmAction.type === 'replace_historical'
                    ? 'btn-accent'
                    : 'bg-red-600 hover:bg-red-700 text-white'
                }`}
              >
                {confirmAction.type === 'replace_historical' ? (
                  <RefreshCw className="w-3.5 h-3.5" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                {actionBusy
                  ? 'กำลังดำเนินการ...'
                  : confirmAction.type === 'delete_one'
                  ? 'ยืนยันลบรายการนี้'
                  : confirmAction.type === 'delete_all'
                  ? 'ยืนยันลบทั้งหมด'
                  : 'ยืนยันลบของเก่าและนำเข้าใหม่'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Acknowledgement Signing Modal (Step 2) */}
      {ackTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => {
            if (!ackSubmitting) setAckTarget(null);
          }}
        >
          <form
            onSubmit={handleConfirmAcknowledge}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-sm">
                <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>ลงชื่อรับทราบผลการตรวจเช็ก</span>
              </div>
              <button
                type="button"
                disabled={ackSubmitting}
                onClick={() => setAckTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg disabled:opacity-50"
                aria-label="ปิดหน้าต่างลงชื่อรับทราบผล"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 space-y-1.5 text-slate-700 dark:text-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {ackTarget.generatorName} — {ackTarget.building}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      ackTarget.overallResult === 'normal'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                    }`}
                  >
                    {ackTarget.overallResult === 'normal' ? 'ปกติ' : 'พบความผิดปกติ'}
                  </span>
                </div>
                <div className="font-mono-num text-slate-600 dark:text-slate-300">
                  วันที่ {formatThaiShortDate(ackTarget.inspectionDate)} ({ackTarget.inspectionDate}){' '}
                  เวลา {ackTarget.inspectionTime} น.
                </div>
                <div>
                  ผู้ตรวจ: <span className="font-medium">{ackTarget.inspectorName}</span>
                </div>
                <div className="font-mono-num">
                  น้ำมันคงเหลือ:{' '}
                  <span className="font-semibold">
                    {ackTarget.remainingFuelLiters.toLocaleString()} /{' '}
                    {ackTarget.tankCapacityLiters.toLocaleString()} ลิตร (
                    {ackTarget.fuelPercent.toFixed(2)}%)
                  </span>
                  {ackTarget.batteryVoltageV != null ? ` · แบต ${ackTarget.batteryVoltageV}V` : ''}
                </div>
                {ackTarget.issueDetails && (
                  <div className="pt-1 text-amber-700 dark:text-amber-300">
                    หมายเหตุ/ปัญหา: {ackTarget.issueDetails}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="ack-signer-name"
                  className="block font-medium text-slate-700 dark:text-slate-200"
                >
                  ชื่อ-นามสกุล หรือตำแหน่งผู้ลงชื่อรับทราบผล <span className="text-red-500">*</span>
                </label>
                <input
                  id="ack-signer-name"
                  type="text"
                  autoFocus
                  maxLength={120}
                  value={ackSignerName}
                  onChange={(e) => {
                    setAckSignerName(e.target.value);
                    if (ackError) setAckError(null);
                  }}
                  placeholder="เช่น นายสมชาย ใจดี (หัวหน้างาน)"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  เมื่อยืนยันแล้ว รายการนี้จะเปลี่ยนสถานะเป็น &quot;รับทราบแล้ว&quot; และไม่สามารถย้อนกลับได้
                </p>
              </div>

              {ackError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{ackError}</span>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={ackSubmitting}
                onClick={() => setAckTarget(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={ackSubmitting || actionBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-50"
              >
                {ackSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    กำลังบันทึก...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    ยืนยันลงชื่อรับทราบผล
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
