import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ClipboardCheck,
  ImagePlus,
  Loader2,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  calculateFuelMetrics,
  formatThaiDateTimeNow,
  FUEL_STATUS_META,
  INSPECTOR_PRESETS,
} from '../data/surinGenerators';
import { NewInspectionPayload } from '../hooks/useFuelSystem';
import {
  BinaryCondition,
  CleanlinessStatus,
  FIELD_LIMITS,
  Generator,
  HospitalSettings,
  InspectionFrequency,
  LeakStatus,
  MachineStatus,
  PendingInspectionPhoto,
  TestRunStatus,
  WaterContaminationStatus,
} from '../types/generator';
import { compressInspectionImage } from '../utils/imageCompression';
import { compareByUnitAndCode } from '../utils/naturalSort';

interface InspectionFormViewProps {
  generators: Generator[];
  settings: HospitalSettings;
  defaultGeneratorId?: string | null;
  defaultInspectorName?: string;
  actionBusy: boolean;
  onSubmit: (payload: NewInspectionPayload) => Promise<boolean>;
  onCancel: () => void;
}

export const InspectionFormView: React.FC<InspectionFormViewProps> = ({
  generators,
  settings,
  defaultGeneratorId,
  defaultInspectorName,
  actionBusy,
  onSubmit,
  onCancel,
}) => {
  const initialNow = useMemo(() => formatThaiDateTimeNow(), []);
  const [generatorId, setGeneratorId] = useState<string>(
    defaultGeneratorId || generators[0]?.id || 'gen-01'
  );
  const [inspectorOption, setInspectorOption] = useState<string>(
    defaultInspectorName || INSPECTOR_PRESETS[0]
  );
  const [customInspector, setCustomInspector] = useState<string>('');
  const [inspectionDate, setInspectionDate] = useState<string>(initialNow.date);
  const [inspectionTime, setInspectionTime] = useState<string>(initialNow.time);
  const [inspectionFrequency, setInspectionFrequency] = useState<InspectionFrequency>('daily');
  const [machineStatus, setMachineStatus] = useState<MachineStatus>('ready');

  const selectedGenerator = useMemo(
    () => generators.find((g) => g.id === generatorId) || generators[0],
    [generators, generatorId]
  );

  const [remainingInput, setRemainingInput] = useState<string>(
    selectedGenerator ? String(selectedGenerator.currentFuelLiters) : ''
  );
  const [tankCondition, setTankCondition] = useState<BinaryCondition>('normal');
  const [leakCheck, setLeakCheck] = useState<LeakStatus>('none');
  const [gaugeCheck, setGaugeCheck] = useState<BinaryCondition>('normal');
  const [pipeJointCheck, setPipeJointCheck] = useState<BinaryCondition>('normal');
  const [waterContamination, setWaterContamination] = useState<WaterContaminationStatus>('none');
  const [areaCleanliness, setAreaCleanliness] = useState<CleanlinessStatus>('normal');

  // Part 3: Generator Electrical, Battery & Mechanical Checks
  const [voltageOutputInput, setVoltageOutputInput] = useState<string>('');
  const [frequencyInput, setFrequencyInput] = useState<string>('');
  const [batteryVoltageInput, setBatteryVoltageInput] = useState<string>('');
  const [runningHoursInput, setRunningHoursInput] = useState<string>('');
  const [coolantTempInput, setCoolantTempInput] = useState<string>('');
  const [oilPressureInput, setOilPressureInput] = useState<string>('');
  const [voltageCheck, setVoltageCheck] = useState<BinaryCondition>('normal');
  const [batteryCondition, setBatteryCondition] = useState<BinaryCondition>('normal');
  const [batteryChargerCheck, setBatteryChargerCheck] = useState<BinaryCondition>('normal');
  const [engineOilLevel, setEngineOilLevel] = useState<BinaryCondition>('normal');
  const [coolantLevel, setCoolantLevel] = useState<BinaryCondition>('normal');
  const [beltHoseCheck, setBeltHoseCheck] = useState<BinaryCondition>('normal');
  const [atsModeCheck, setAtsModeCheck] = useState<BinaryCondition>('normal');
  const [airExhaustCheck, setAirExhaustCheck] = useState<BinaryCondition>('normal');
  const [testRunStatus, setTestRunStatus] = useState<TestRunStatus>('not_tested');

  const [overallResult, setOverallResult] = useState<BinaryCondition>('normal');
  const [issueDetails, setIssueDetails] = useState<string>('');
  const [correctiveAction, setCorrectiveAction] = useState<string>('');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [photoEvidenceNote, setPhotoEvidenceNote] = useState<string>('');
  const [attachedPhotos, setAttachedPhotos] = useState<PendingInspectionPhoto[]>([]);
  const [photoProcessing, setPhotoProcessing] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (defaultGeneratorId) {
      setGeneratorId(defaultGeneratorId);
    }
  }, [defaultGeneratorId]);

  useEffect(() => {
    if (selectedGenerator) {
      setRemainingInput(String(selectedGenerator.currentFuelLiters));
      setMachineStatus(selectedGenerator.machineStatus);
    }
  }, [selectedGenerator?.id]);

  const parsedRemaining = remainingInput.trim() === '' ? null : Number(remainingInput);
  const parseOptionalNum = (val: string): number | null => {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  const liveCalc = useMemo(() => {
    if (!selectedGenerator) {
      return calculateFuelMetrics(null, null);
    }
    return calculateFuelMetrics(selectedGenerator.tankCapacityLiters, parsedRemaining, {
      sufficient: selectedGenerator.sufficientThreshold || settings.sufficientThreshold,
      watch: selectedGenerator.watchThreshold || settings.watchThreshold,
      refill: selectedGenerator.refillThreshold || settings.refillThreshold,
    });
  }, [selectedGenerator, parsedRemaining, settings]);

  const hasSafetyIssue =
    tankCondition === 'abnormal' ||
    leakCheck === 'found' ||
    gaugeCheck === 'abnormal' ||
    pipeJointCheck === 'abnormal' ||
    waterContamination === 'found' ||
    areaCleanliness === 'needs_improvement' ||
    voltageCheck === 'abnormal' ||
    batteryCondition === 'abnormal' ||
    batteryChargerCheck === 'abnormal' ||
    engineOilLevel === 'abnormal' ||
    coolantLevel === 'abnormal' ||
    beltHoseCheck === 'abnormal' ||
    atsModeCheck === 'abnormal' ||
    airExhaustCheck === 'abnormal' ||
    machineStatus !== 'ready' ||
    liveCalc.status === 'urgent' ||
    liveCalc.status === 'invalid_data';

  useEffect(() => {
    if (hasSafetyIssue) {
      setOverallResult('abnormal');
    } else {
      setOverallResult('normal');
    }
  }, [hasSafetyIssue]);

  const handlePhotoFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setFormError(null);

    const remainingSlots = FIELD_LIMITS.maxPhotosPerInspection - attachedPhotos.length;
    if (remainingSlots <= 0) {
      setFormError(`แนบได้สูงสุด ${FIELD_LIMITS.maxPhotosPerInspection} รูปต่อการตรวจเช็ก 1 ครั้ง`);
      e.target.value = '';
      return;
    }

    const files = Array.from(fileList).slice(0, remainingSlots);
    setPhotoProcessing(true);
    try {
      const processed: PendingInspectionPhoto[] = [];
      for (const file of files) {
        const compressed = await compressInspectionImage(file);
        processed.push(compressed);
      }
      setAttachedPhotos((prev) => {
        const next = [...prev, ...processed].slice(0, FIELD_LIMITS.maxPhotosPerInspection);
        const totalKb = next.reduce((sum, p) => sum + p.sizeKb, 0);
        setPhotoEvidenceNote(
          `แนบภาพถ่าย ${next.length} รูป (${totalKb} KB) เมื่อ ${inspectionDate} ${inspectionTime}`
        );
        return next;
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ไม่สามารถประมวลผลรูปภาพได้');
    } finally {
      setPhotoProcessing(false);
      e.target.value = '';
    }
  };

  const handleRemovePhoto = (tempId: string) => {
    setAttachedPhotos((prev) => {
      const next = prev.filter((p) => p.tempId !== tempId);
      if (next.length === 0) {
        setPhotoEvidenceNote('');
      } else {
        const totalKb = next.reduce((sum, p) => sum + p.sizeKb, 0);
        setPhotoEvidenceNote(
          `แนบภาพถ่าย ${next.length} รูป (${totalKb} KB) เมื่อ ${inspectionDate} ${inspectionTime}`
        );
      }
      return next;
    });
  };

  const handleUpdatePhotoCaption = (tempId: string, caption: string) => {
    setAttachedPhotos((prev) =>
      prev.map((p) => (p.tempId === tempId ? { ...p, caption } : p))
    );
  };

  const handleReset = () => {
    const now = formatThaiDateTimeNow();
    setInspectionDate(now.date);
    setInspectionTime(now.time);
    setTankCondition('normal');
    setLeakCheck('none');
    setGaugeCheck('normal');
    setPipeJointCheck('normal');
    setWaterContamination('none');
    setAreaCleanliness('normal');
    setVoltageOutputInput('');
    setFrequencyInput('');
    setBatteryVoltageInput('');
    setRunningHoursInput('');
    setCoolantTempInput('');
    setOilPressureInput('');
    setVoltageCheck('normal');
    setBatteryCondition('normal');
    setBatteryChargerCheck('normal');
    setEngineOilLevel('normal');
    setCoolantLevel('normal');
    setBeltHoseCheck('normal');
    setAtsModeCheck('normal');
    setAirExhaustCheck('normal');
    setTestRunStatus('not_tested');
    setIssueDetails('');
    setCorrectiveAction('');
    setPhotoUrl('');
    setPhotoEvidenceNote('');
    setAttachedPhotos([]);
    setFormError(null);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const finalInspector =
      inspectorOption === '__custom__' ? customInspector.trim() : inspectorOption.trim();

    if (!finalInspector) {
      setFormError('กรุณาระบุชื่อผู้ตรวจสอบ');
      return;
    }
    if (!selectedGenerator) {
      setFormError('กรุณาเลือกเครื่องกำเนิดไฟฟ้า');
      return;
    }
    if (parsedRemaining === null || Number.isNaN(parsedRemaining) || parsedRemaining < 0) {
      setFormError('กรุณากรอกปริมาณน้ำมันคงเหลือเป็นตัวเลขที่ถูกต้อง (ลิตร)');
      return;
    }

    const ok = await onSubmit({
      generatorId: selectedGenerator.id,
      inspectorName: finalInspector,
      inspectionDate,
      inspectionTime,
      inspectionFrequency,
      machineStatus,
      remainingFuelLiters: parsedRemaining,
      tankCondition,
      leakCheck,
      gaugeCheck,
      pipeJointCheck,
      waterContamination,
      areaCleanliness,
      voltageOutputV: parseOptionalNum(voltageOutputInput),
      frequencyHz: parseOptionalNum(frequencyInput),
      batteryVoltageV: parseOptionalNum(batteryVoltageInput),
      runningHours: parseOptionalNum(runningHoursInput),
      coolantTempC: parseOptionalNum(coolantTempInput),
      oilPressureBar: parseOptionalNum(oilPressureInput),
      voltageCheck,
      batteryCondition,
      batteryChargerCheck,
      engineOilLevel,
      coolantLevel,
      beltHoseCheck,
      atsModeCheck,
      airExhaustCheck,
      testRunStatus,
      overallResult,
      issueDetails,
      correctiveAction,
      photoEvidenceNote,
      photoUrl,
      photos: attachedPhotos,
    });

    if (ok) {
      handleReset();
      onCancel();
    }
  };

  const statusMeta = FUEL_STATUS_META[liveCalc.status];

  const inspectorList = useMemo(() => {
    const list = [...INSPECTOR_PRESETS];
    if (defaultInspectorName && !list.includes(defaultInspectorName)) {
      list.unshift(defaultInspectorName);
    }
    return list;
  }, [defaultInspectorName]);

  const inputClass =
    'w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent';

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          แบบฟอร์มตรวจเช็กประจำวัน / ประจำสัปดาห์ · {settings.hospitalName}
        </p>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
          บันทึกการตรวจเช็กน้ำมันเชื้อเพลิงและเครื่องกำเนิดไฟฟ้า (4 ส่วน)
        </h1>
      </div>

      {formError && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-4 py-3 flex items-center gap-2 text-sm text-red-800 dark:text-red-300">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <form onSubmit={handleFormSubmit} className="space-y-6">
        {/* PART 1: ข้อมูลการตรวจสอบ */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              ส่วนที่ 1: ข้อมูลการตรวจสอบและเครื่องกำเนิดไฟฟ้า
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              เลือกเครื่องกำเนิดไฟฟ้า ระบบจะแสดงชื่ออาคาร ยี่ห้อ ขนาดเครื่อง และความจุถังน้ำมันโดยอัตโนมัติ
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                ชื่อผู้ตรวจสอบ *
              </label>
              <select
                value={inspectorOption}
                onChange={(e) => setInspectorOption(e.target.value)}
                className={inputClass}
              >
                {inspectorList.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
                <option value="__custom__">ระบุชื่อผู้ตรวจสอบอื่น...</option>
              </select>
              {inspectorOption === '__custom__' && (
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.inspectorName}
                  value={customInspector}
                  onChange={(e) => setCustomInspector(e.target.value)}
                  placeholder="พิมพ์ชื่อ-นามสกุลผู้ตรวจสอบ"
                  className={`mt-2 ${inputClass}`}
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                รอบการตรวจเช็ก *
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(
                  [
                    { value: 'daily', label: 'ประจำวัน' },
                    { value: 'weekly', label: 'ประจำสัปดาห์' },
                    { value: 'refill_check', label: 'หลังเติมน้ำมัน' },
                  ] as { value: InspectionFrequency; label: string }[]
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setInspectionFrequency(item.value)}
                    className={`py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      inspectionFrequency === item.value
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                วันที่ตรวจสอบ *
              </label>
              <input
                type="date"
                required
                value={inspectionDate}
                onChange={(e) => setInspectionDate(e.target.value)}
                className={`${inputClass} font-mono-num`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                เวลาตรวจสอบ *
              </label>
              <input
                type="time"
                required
                value={inspectionTime}
                onChange={(e) => setInspectionTime(e.target.value)}
                className={`${inputClass} font-mono-num`}
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                เลือกเครื่องกำเนิดไฟฟ้า (เครื่องที่ 1–{generators.length}) *
              </label>
              <select
                value={generatorId}
                onChange={(e) => setGeneratorId(e.target.value)}
                className={inputClass}
              >
                {[...generators].sort(compareByUnitAndCode).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}: {g.brand} {g.powerRating} ({g.building}) — ถังบรรจุ{' '}
                    {g.tankCapacityLiters.toLocaleString()} ลิตร
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedGenerator && (
            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">
                  ชื่ออาคาร / สถานที่ตั้ง
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {selectedGenerator.building}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">ยี่ห้อเครื่อง</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {selectedGenerator.brand}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">
                  ขนาดเครื่องกำเนิดไฟฟ้า
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono-num">
                  {selectedGenerator.powerRating}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">
                  ความจุถังน้ำมัน (อัตโนมัติ)
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono-num">
                  {selectedGenerator.tankCapacityLiters.toLocaleString()} ลิตร
                </span>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              สถานะเครื่องกำเนิดไฟฟ้า *
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: 'ready', label: 'พร้อมใช้งาน' },
                  { value: 'not_ready', label: 'ไม่พร้อมใช้งาน' },
                  { value: 'maintenance', label: 'อยู่ระหว่างซ่อม' },
                ] as { value: MachineStatus; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setMachineStatus(opt.value)}
                  className={`py-2.5 px-3 text-sm font-medium rounded-lg border transition-colors ${
                    machineStatus === opt.value
                      ? 'btn-accent border-transparent'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* PART 2: ตรวจสอบปริมาณน้ำมันและอุปกรณ์ */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              ส่วนที่ 2: ตรวจสอบปริมาณน้ำมันและสภาพอุปกรณ์
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              กรอกปริมาณน้ำมันคงเหลือเป็นลิตร ระบบจะคำนวณเปอร์เซ็นต์และประเมินสถานะให้อัตโนมัติ
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                ปริมาณน้ำมันคงเหลือ (ลิตร) *
              </label>
              <input
                type="number"
                step="any"
                min={0}
                max={100000}
                required
                value={remainingInput}
                onChange={(e) => setRemainingInput(e.target.value)}
                placeholder="เช่น 1170"
                className="w-full px-3.5 py-3 text-lg font-semibold font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
              />
              {liveCalc.isInvalid && liveCalc.reason && (
                <p className="text-xs text-rose-700 dark:text-rose-400 mt-2 flex items-start gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{liveCalc.reason}</span>
                </p>
              )}
            </div>

            <div className={`border rounded-lg p-4 ${statusMeta.surfaceBg} ${statusMeta.borderColor}`}>
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>ผลการคำนวณอัตโนมัติ</span>
                <span className="font-mono-num">
                  ความจุ {selectedGenerator?.tankCapacityLiters.toLocaleString() || 0} ลิตร
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className={`text-2xl font-semibold font-mono-num ${statusMeta.textColor}`}>
                  {liveCalc.status === 'pending' ? '—' : `${liveCalc.rawPercent.toFixed(2)}%`}
                </span>
                <span className={`text-sm font-semibold ${statusMeta.textColor}`}>
                  {statusMeta.label}
                </span>
              </div>
              <div className="mt-3 h-2 bg-white/80 dark:bg-slate-900/60 rounded-full overflow-hidden border border-slate-200/60 dark:border-slate-700">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${statusMeta.barColor}`}
                  style={{ width: `${Math.min(100, Math.max(0, liveCalc.percent))}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {[
              {
                label: 'สภาพถังน้ำมัน',
                value: tankCondition,
                setter: (v: string) => setTankCondition(v as BinaryCondition),
                options: [
                  { value: 'normal', label: 'ปกติ', danger: false },
                  { value: 'abnormal', label: 'ผิดปกติ', danger: true },
                ],
              },
              {
                label: 'ตรวจสอบการรั่วซึม',
                value: leakCheck,
                setter: (v: string) => setLeakCheck(v as LeakStatus),
                options: [
                  { value: 'none', label: 'ไม่พบ', danger: false },
                  { value: 'found', label: 'พบ', danger: true },
                ],
              },
              {
                label: 'ตรวจสอบมาตรวัดน้ำมัน',
                value: gaugeCheck,
                setter: (v: string) => setGaugeCheck(v as BinaryCondition),
                options: [
                  { value: 'normal', label: 'ปกติ', danger: false },
                  { value: 'abnormal', label: 'ผิดปกติ', danger: true },
                ],
              },
              {
                label: 'ตรวจสอบท่อและข้อต่อ',
                value: pipeJointCheck,
                setter: (v: string) => setPipeJointCheck(v as BinaryCondition),
                options: [
                  { value: 'normal', label: 'ปกติ', danger: false },
                  { value: 'abnormal', label: 'ผิดปกติ', danger: true },
                ],
              },
              {
                label: 'น้ำหรือสิ่งปนเปื้อน',
                value: waterContamination,
                setter: (v: string) => setWaterContamination(v as WaterContaminationStatus),
                options: [
                  { value: 'none', label: 'ไม่พบ', danger: false },
                  { value: 'found', label: 'พบ', danger: true },
                  { value: 'not_checked', label: 'ไม่ได้ตรวจ', danger: false },
                ],
              },
              {
                label: 'ความสะอาดบริเวณถัง',
                value: areaCleanliness,
                setter: (v: string) => setAreaCleanliness(v as CleanlinessStatus),
                options: [
                  { value: 'normal', label: 'ปกติ', danger: false },
                  { value: 'needs_improvement', label: 'ต้องปรับปรุง', danger: true },
                ],
              },
            ].map((row) => (
              <div
                key={row.label}
                className="border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 flex items-center justify-between gap-3"
              >
                <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  {row.label}
                </span>
                <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg shrink-0">
                  {row.options.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => row.setter(o.value)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        row.value === o.value
                          ? o.danger
                            ? 'bg-red-600 text-white'
                            : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* PART 3: ตรวจเช็กระบบไฟฟ้า แบตเตอรี่ และเครื่องยนต์ */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              ส่วนที่ 3: ตรวจเช็กระบบไฟฟ้า แบตเตอรี่ และเครื่องยนต์
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              บันทึกค่าวัดจากหน้าจอตู้ควบคุม (กรอกเฉพาะค่าที่ตรวจวัดได้) และตรวจเช็กความพร้อมอุปกรณ์ 8 รายการหลัก
            </p>
          </div>

          {/* Test Run Status */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              การทดสอบเดินเครื่องกำเนิดไฟฟ้า (Test Run)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { value: 'not_tested', label: 'ตรวจสภาพปกติ (ไม่ได้เดินเครื่อง)' },
                  { value: 'no_load', label: 'ทดสอบเดินเครื่องเปล่า (No-Load)' },
                  { value: 'with_load', label: 'ทดสอบจ่ายโหลดจริง (With-Load)' },
                ] as { value: TestRunStatus; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTestRunStatus(opt.value)}
                  className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors ${
                    testRunStatus === opt.value
                      ? 'btn-accent border-transparent'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Measured Values Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                แรงดันไฟฟ้า (V AC)
              </label>
              <input
                type="number"
                step="any"
                min={0}
                max={1000}
                value={voltageOutputInput}
                onChange={(e) => setVoltageOutputInput(e.target.value)}
                placeholder="เช่น 380 หรือ 400 V"
                className={`${inputClass} font-mono-num`}
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                มาตรฐาน 3 เฟส 380–400 V / 1 เฟส 220–230 V
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                ความถี่ไฟฟ้า (Hz)
              </label>
              <input
                type="number"
                step="any"
                min={0}
                max={100}
                value={frequencyInput}
                onChange={(e) => setFrequencyInput(e.target.value)}
                placeholder="เช่น 50.0 Hz"
                className={`${inputClass} font-mono-num`}
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                มาตรฐานประเทศไทย 50 Hz (±0.5 Hz)
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                แรงดันแบตเตอรี่ (V DC)
              </label>
              <input
                type="number"
                step="any"
                min={0}
                max={60}
                value={batteryVoltageInput}
                onChange={(e) => setBatteryVoltageInput(e.target.value)}
                placeholder="เช่น 26.8 หรือ 13.4 V"
                className={`${inputClass} font-mono-num`}
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                ระบบ 24V: 25–28 V · ระบบ 12V: 12.5–14.2 V
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                ชั่วโมงการทำงานสะสม (ชม.)
              </label>
              <input
                type="number"
                step="any"
                min={0}
                max={500000}
                value={runningHoursInput}
                onChange={(e) => setRunningHoursInput(e.target.value)}
                placeholder="เลขมิเตอร์ชั่วโมงเครื่อง"
                className={`${inputClass} font-mono-num`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                อุณหภูมิน้ำหล่อเย็น (°C)
              </label>
              <input
                type="number"
                step="any"
                min={0}
                max={150}
                value={coolantTempInput}
                onChange={(e) => setCoolantTempInput(e.target.value)}
                placeholder="เช่น 78 °C"
                className={`${inputClass} font-mono-num`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                แรงดันน้ำมันเครื่อง (Bar)
              </label>
              <input
                type="number"
                step="any"
                min={0}
                max={20}
                value={oilPressureInput}
                onChange={(e) => setOilPressureInput(e.target.value)}
                placeholder="เช่น 4.5 Bar"
                className={`${inputClass} font-mono-num`}
              />
            </div>
          </div>

          {/* 8 Technical Equipment Checks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            {[
              {
                label: 'ระบบแรงดันไฟฟ้า / ตู้ควบคุม',
                value: voltageCheck,
                setter: (v: string) => setVoltageCheck(v as BinaryCondition),
              },
              {
                label: 'สภาพแบตเตอรี่ / ขั้วแบต / น้ำกลั่น',
                value: batteryCondition,
                setter: (v: string) => setBatteryCondition(v as BinaryCondition),
              },
              {
                label: 'เครื่องชาร์จแบตเตอรี่อัตโนมัติ (Charger)',
                value: batteryChargerCheck,
                setter: (v: string) => setBatteryChargerCheck(v as BinaryCondition),
              },
              {
                label: 'ระดับและสภาพน้ำมันเครื่อง',
                value: engineOilLevel,
                setter: (v: string) => setEngineOilLevel(v as BinaryCondition),
              },
              {
                label: 'ระดับน้ำหล่อเย็นและหม้อน้ำ',
                value: coolantLevel,
                setter: (v: string) => setCoolantLevel(v as BinaryCondition),
              },
              {
                label: 'สายพาน ท่อยาง และพัดลมระบายความร้อน',
                value: beltHoseCheck,
                setter: (v: string) => setBeltHoseCheck(v as BinaryCondition),
              },
              {
                label: 'โหมดพร้อมทำงานอัตโนมัติ (AUTO / ATS)',
                value: atsModeCheck,
                setter: (v: string) => setAtsModeCheck(v as BinaryCondition),
              },
              {
                label: 'กรองอากาศ ท่อไอเสีย และเสียงเครื่อง',
                value: airExhaustCheck,
                setter: (v: string) => setAirExhaustCheck(v as BinaryCondition),
              },
            ].map((row) => (
              <div
                key={row.label}
                className="border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 flex items-center justify-between gap-3"
              >
                <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  {row.label}
                </span>
                <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg shrink-0">
                  {(
                    [
                      { value: 'normal', label: 'ปกติ', danger: false },
                      { value: 'abnormal', label: 'ผิดปกติ', danger: true },
                    ] as const
                  ).map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => row.setter(o.value)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        row.value === o.value
                          ? o.danger
                            ? 'bg-red-600 text-white'
                            : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* PART 4: สรุปผลการตรวจสอบ */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              ส่วนที่ 4: สรุปผลการตรวจสอบและแนบหลักฐาน
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              บันทึกปัญหาที่พบ แนวทางแก้ไข และแนบภาพถ่ายหน้าจอตู้ควบคุมหรือมาตรวัดน้ำมันเป็นหลักฐาน
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                ผลการตรวจสอบโดยรวม
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 'normal', label: 'ปกติ' },
                    { value: 'abnormal', label: 'ผิดปกติ (ต้องติดตาม)' },
                  ] as { value: BinaryCondition; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setOverallResult(opt.value)}
                    className={`py-2.5 px-3 text-sm font-medium rounded-lg border transition-colors ${
                      overallResult === opt.value
                        ? opt.value === 'abnormal'
                          ? 'bg-red-700 text-white border-red-700'
                          : 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                ลิงก์รูปถ่ายหลักฐาน (Google Drive / รูปภาพ)
              </label>
              <input
                type="url"
                maxLength={FIELD_LIMITS.photoUrl}
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://drive.google.com/... (ถ้ามี)"
                className={inputClass}
              />
            </div>

            <div className="md:col-span-2 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  แนบภาพถ่ายหลักฐานจริง (เก็บในระบบและเรียกดูย้อนหลังได้ · สูงสุด{' '}
                  {FIELD_LIMITS.maxPhotosPerInspection} รูป)
                </label>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                  แนบแล้ว {attachedPhotos.length}/{FIELD_LIMITS.maxPhotosPerInspection} รูป
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label
                  className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    attachedPhotos.length >= FIELD_LIMITS.maxPhotosPerInspection || photoProcessing
                      ? 'opacity-50 pointer-events-none bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                      : 'btn-accent border-transparent cursor-pointer'
                  }`}
                >
                  {photoProcessing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                  ถ่ายรูปจากกล้อง
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={
                      attachedPhotos.length >= FIELD_LIMITS.maxPhotosPerInspection ||
                      photoProcessing
                    }
                    onChange={handlePhotoFilesSelected}
                    className="hidden"
                  />
                </label>

                <label
                  className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    attachedPhotos.length >= FIELD_LIMITS.maxPhotosPerInspection || photoProcessing
                      ? 'opacity-50 pointer-events-none bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                      : 'text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer'
                  }`}
                >
                  <ImagePlus className="w-4 h-4" />
                  เลือกจากคลังรูปภาพ / คอมพิวเตอร์
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={
                      attachedPhotos.length >= FIELD_LIMITS.maxPhotosPerInspection ||
                      photoProcessing
                    }
                    onChange={handlePhotoFilesSelected}
                    className="hidden"
                  />
                </label>

                {photoProcessing && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    กำลังย่อขนาดรูปภาพให้คมชัดและบันทึกได้รวดเร็ว...
                  </span>
                )}
              </div>

              {attachedPhotos.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  {attachedPhotos.map((photo, idx) => (
                    <div
                      key={photo.tempId}
                      className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-800/60"
                    >
                      <div className="relative aspect-[4/3] bg-slate-900">
                        <img
                          src={photo.dataUrl}
                          alt={photo.caption || `รูปภาพที่ ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(photo.tempId)}
                          className="absolute top-2 right-2 p-1.5 rounded-md bg-slate-950/75 text-white hover:bg-red-600 transition-colors"
                          aria-label="ลบรูปภาพนี้"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/75 text-[10px] text-white font-mono-num">
                          รูปที่ {idx + 1} · {photo.sizeKb} KB
                        </span>
                      </div>
                      <div className="p-2">
                        <input
                          type="text"
                          maxLength={FIELD_LIMITS.photoCaption}
                          value={photo.caption}
                          onChange={(e) => handleUpdatePhotoCaption(photo.tempId, e.target.value)}
                          placeholder="คำอธิบายรูป (เช่น หน้าจอไฟ, มาตรวัดน้ำมัน)"
                          className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:border-accent"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                รายละเอียดปัญหาที่พบ ({issueDetails.length}/{FIELD_LIMITS.issueDetails})
              </label>
              <textarea
                rows={3}
                maxLength={FIELD_LIMITS.issueDetails}
                value={issueDetails}
                onChange={(e) => setIssueDetails(e.target.value)}
                placeholder="ระบุอาการผิดปกติ จุดรั่วซึม หรือหมายเหตุเพิ่มเติม..."
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                การดำเนินการแก้ไข ({correctiveAction.length}/{FIELD_LIMITS.correctiveAction})
              </label>
              <textarea
                rows={3}
                maxLength={FIELD_LIMITS.correctiveAction}
                value={correctiveAction}
                onChange={(e) => setCorrectiveAction(e.target.value)}
                placeholder="เช่น แจ้งเติมน้ำมันรอบถัดไป / ปรับตั้งมาตรวัด / ประสานผู้รับเหมา..."
                className={inputClass}
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              ล้างข้อมูลฟอร์ม
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg btn-accent disabled:opacity-50 transition-colors"
              >
                {actionBusy ? (
                  'กำลังบันทึก...'
                ) : (
                  <>
                    <ClipboardCheck className="w-4 h-4" />
                    บันทึกผลการตรวจสอบ
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      </form>
    </div>
  );
};
