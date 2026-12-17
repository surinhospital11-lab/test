import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  FileCheck2,
} from 'lucide-react';
import {
  FUEL_STATUS_META,
  MACHINE_STATUS_LABELS,
} from '../data/surinGenerators';
import { Generator, InspectionRecord } from '../types/generator';

interface HistoryViewProps {
  generators: Generator[];
  inspections: InspectionRecord[];
  defaultSupervisorName: string;
  canAcknowledge: boolean;
  canInspect: boolean;
  actionBusy: boolean;
  onAcknowledge: (inspectionId: string, supervisorName: string) => Promise<boolean>;
  onStartNewInspection: () => void;
}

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

export const HistoryView: React.FC<HistoryViewProps> = ({
  generators,
  inspections,
  defaultSupervisorName,
  canAcknowledge,
  canInspect,
  actionBusy,
  onAcknowledge,
  onStartNewInspection,
}) => {
  const [selectedGeneratorId, setSelectedGeneratorId] = useState<string>('all');
  const [resultFilter, setResultFilter] = useState<'all' | 'normal' | 'abnormal'>('all');
  const [ackFilter, setAckFilter] = useState<'all' | 'pending' | 'acknowledged'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [supervisorInput, setSupervisorInput] = useState<string>(defaultSupervisorName);

  const filtered = useMemo(() => {
    return inspections.filter((item) => {
      if (selectedGeneratorId !== 'all' && item.generatorId !== selectedGeneratorId) return false;
      if (resultFilter !== 'all' && item.overallResult !== resultFilter) return false;
      if (ackFilter !== 'all' && item.acknowledgedStatus !== ackFilter) return false;
      return true;
    });
  }, [inspections, selectedGeneratorId, resultFilter, ackFilter]);

  const pendingCount = useMemo(
    () => inspections.filter((i) => i.acknowledgedStatus === 'pending').length,
    [inspections]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            บันทึกย้อนหลังและระบบลงชื่อรับทราบผลการตรวจสอบโดยหัวหน้างาน
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
            ประวัติการตรวจเช็ก ({inspections.length} รายการ)
          </h1>
        </div>
        <div className="text-xs text-slate-600 dark:text-slate-400">
          รอรับทราบผล:{' '}
          <span className="font-mono-num font-semibold text-amber-700 dark:text-amber-400">
            {pendingCount} รายการ
          </span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedGeneratorId}
            onChange={(e) => setSelectedGeneratorId(e.target.value)}
            className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-accent"
          >
            <option value="all">ทุกเครื่องกำเนิดไฟฟ้า (1–10)</option>
            {generators.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.brand}) — {g.building}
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
        </div>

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
              className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg w-56 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-accent"
            />
          </div>
        )}
      </section>

      {/* Inspection Records List */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              ยังไม่มีรายการตรวจเช็กที่ตรงตามตัวกรอง
            </p>
            {canInspect && (
              <button
                type="button"
                onClick={onStartNewInspection}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg btn-accent"
              >
                <ClipboardCheck className="w-4 h-4" />
                บันทึกการตรวจเช็กใหม่
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((rec) => {
              const meta = FUEL_STATUS_META[rec.fuelStatus];
              const isExpanded = expandedId === rec.id;
              return (
                <div key={rec.id} className="bg-white dark:bg-slate-900">
                  <div className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        {rec.overallResult === 'abnormal' ? (
                          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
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
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                          {rec.inspectionDate} {rec.inspectionTime}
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

                    <div className="flex items-center gap-3 shrink-0">
                      {canAcknowledge && rec.acknowledgedStatus === 'pending' && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => onAcknowledge(rec.id, supervisorInput)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-50 whitespace-nowrap"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          ลงชื่อรับทราบผล
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : rec.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                      >
                        {isExpanded ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียดครบ 4 ส่วน'}
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-6 py-5 bg-slate-50/70 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 text-xs">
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
                            <span className="text-slate-900 dark:text-slate-100">
                              {rec.inspectorName}
                            </span>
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
                          ส่วนที่ 4: สรุปผลและหลักฐาน
                        </h4>
                        <div className="space-y-1.5 text-slate-600 dark:text-slate-400">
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
                          {rec.photoEvidenceNote && (
                            <div>
                              หลักฐานภาพถ่าย:{' '}
                              <span className="text-slate-900 dark:text-slate-100">
                                {rec.photoEvidenceNote}
                              </span>
                            </div>
                          )}
                          {rec.photoUrl && (
                            <a
                              href={rec.photoUrl}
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
            })}
          </div>
        )}
      </section>
    </div>
  );
};
