import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Printer,
  Save,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  FUEL_STATUS_META,
  GOOGLE_SHEETS_FORMULAS,
} from '../data/surinGenerators';
import {
  Generator,
  HospitalSchedule,
  HospitalSettings,
  InspectionRecord,
  RefillLog,
  ThemeMode,
} from '../types/generator';

interface ReportsAndSheetsViewProps {
  generators: Generator[];
  inspections: InspectionRecord[];
  refills: RefillLog[];
  settings: HospitalSettings;
  theme: ThemeMode;
  canEditSettings: boolean;
  actionBusy: boolean;
  onSaveSettings: (next: Omit<HospitalSettings, 'updatedByUid' | 'updatedAt'>) => Promise<boolean>;
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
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

export const ReportsAndSheetsView: React.FC<ReportsAndSheetsViewProps> = ({
  generators,
  inspections,
  refills,
  settings,
  theme,
  canEditSettings,
  actionBusy,
  onSaveSettings,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<HospitalSchedule>(settings.inspectionSchedule);
  const [sufficientThreshold, setSufficientThreshold] = useState(String(settings.sufficientThreshold));
  const [watchThreshold, setWatchThreshold] = useState(String(settings.watchThreshold));
  const [refillThreshold, setRefillThreshold] = useState(String(settings.refillThreshold));
  const [alertLineEnabled, setAlertLineEnabled] = useState(settings.alertLineEnabled);
  const [alertEmailEnabled, setAlertEmailEnabled] = useState(settings.alertEmailEnabled);
  const [alertRecipientNote, setAlertRecipientNote] = useState(settings.alertRecipientNote);

  const isDark = theme === 'dark';

  const chartData = useMemo(() => {
    return generators.map((g) => ({
      shortName: `เครื่อง ${g.unitNumber}`,
      fullName: `${g.name} · ${g.brand} (${g.building})`,
      building: g.building,
      percent: g.fuelStatus === 'invalid_data' ? 100 : Math.min(100, g.fuelPercent),
      rawPercent: g.fuelPercent,
      remaining: g.currentFuelLiters,
      capacity: g.tankCapacityLiters,
      status: g.fuelStatus,
    }));
  }, [generators]);

  const getBarFill = (status: Generator['fuelStatus']) => {
    switch (status) {
      case 'sufficient':
        return '#16A34A';
      case 'watch':
        return '#D97706';
      case 'refill':
        return '#EA580C';
      case 'urgent':
        return '#DC2626';
      case 'invalid_data':
        return '#BE123C';
      default:
        return '#94A3B8';
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleExportGeneratorsCsv = () => {
    const headers = [
      'หมายเลขเครื่อง',
      'ชื่ออาคาร / สถานที่ตั้ง',
      'ยี่ห้อเครื่อง',
      'ขนาดเครื่อง',
      'ความจุถัง (ลิตร)',
      'น้ำมันคงเหลือ (ลิตร)',
      'เปอร์เซ็นต์คงเหลือ (%)',
      'วันและเวลาตรวจสอบ',
      'สถานะน้ำมัน',
    ];
    const rows = generators.map((g) => [
      g.name,
      g.building,
      g.brand,
      g.powerRating,
      g.tankCapacityLiters,
      g.currentFuelLiters,
      g.fuelPercent,
      g.lastCheckedAt,
      FUEL_STATUS_META[g.fuelStatus].label,
    ]);
    downloadCsv('ทะเบียนเครื่องกำเนิดไฟฟ้า_รพ_สุรินทร์.csv', headers, rows);
  };

  const handleExportInspectionsCsv = () => {
    const formatCheck = (val?: 'normal' | 'abnormal') =>
      val === 'normal' ? 'ปกติ' : val === 'abnormal' ? 'ผิดปกติ' : '';
    const formatTestRun = (val?: InspectionRecord['testRunStatus']) =>
      val === 'not_tested'
        ? 'ตรวจสภาพปกติ'
        : val === 'no_load'
        ? 'เดินเครื่องเปล่า (No-Load)'
        : val === 'with_load'
        ? 'จ่ายโหลดจริง (With-Load)'
        : '';

    const headers = [
      'วันที่ตรวจสอบ',
      'เวลา',
      'เครื่องกำเนิดไฟฟ้า',
      'ชื่ออาคาร / สถานที่ตั้ง',
      'ยี่ห้อเครื่อง',
      'ขนาดเครื่อง',
      'ความจุถัง (ลิตร)',
      'น้ำมันคงเหลือ (ลิตร)',
      'เปอร์เซ็นต์ (%)',
      'สถานะน้ำมัน',
      'การทดสอบเดินเครื่อง',
      'แรงดันไฟฟ้า (V)',
      'ความถี่ไฟฟ้า (Hz)',
      'แรงดันแบตเตอรี่ (V DC)',
      'ชั่วโมงทำงานสะสม (ชม.)',
      'อุณหภูมิน้ำหล่อเย็น (°C)',
      'แรงดันน้ำมันเครื่อง (Bar)',
      'ระบบไฟฟ้า/ตู้ควบคุม',
      'สภาพแบตเตอรี่',
      'เครื่องชาร์จแบตเตอรี่',
      'ระดับน้ำมันเครื่อง',
      'ระดับน้ำหล่อเย็น',
      'สายพานและท่อยาง',
      'โหมด AUTO / ตู้ ATS',
      'กรองอากาศและท่อไอเสีย',
      'ผลการตรวจโดยรวม',
      'ผู้ตรวจสอบ',
      'รายละเอียดปัญหา',
      'การดำเนินการแก้ไข',
      'ผู้รับทราบผล',
    ];
    const rows = inspections.map((i) => [
      i.inspectionDate,
      i.inspectionTime,
      i.generatorName,
      i.building,
      i.brand || '',
      i.powerRating,
      i.tankCapacityLiters,
      i.remainingFuelLiters,
      i.fuelPercent,
      FUEL_STATUS_META[i.fuelStatus].label,
      formatTestRun(i.testRunStatus),
      i.voltageOutputV ?? '',
      i.frequencyHz ?? '',
      i.batteryVoltageV ?? '',
      i.runningHours ?? '',
      i.coolantTempC ?? '',
      i.oilPressureBar ?? '',
      formatCheck(i.voltageCheck),
      formatCheck(i.batteryCondition),
      formatCheck(i.batteryChargerCheck),
      formatCheck(i.engineOilLevel),
      formatCheck(i.coolantLevel),
      formatCheck(i.beltHoseCheck),
      formatCheck(i.atsModeCheck),
      formatCheck(i.airExhaustCheck),
      i.overallResult === 'normal' ? 'ปกติ' : 'ผิดปกติ',
      i.inspectorName,
      i.issueDetails,
      i.correctiveAction,
      i.acknowledgedBy || 'รอรับทราบ',
    ]);
    downloadCsv('ประวัติการตรวจเช็กเครื่องกำเนิดไฟฟ้า_รพ_สุรินทร์.csv', headers, rows);
  };

  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings) return;
    await onSaveSettings({
      hospitalId: settings.hospitalId,
      hospitalName: settings.hospitalName,
      departmentName: settings.departmentName,
      inspectionSchedule: schedule,
      sufficientThreshold: Number(sufficientThreshold) || 75,
      watchThreshold: Number(watchThreshold) || 50,
      refillThreshold: Number(refillThreshold) || 25,
      alertLineEnabled,
      alertEmailEnabled,
      alertRecipientNote,
    });
  };

  const totalRefilledLiters = refills.reduce((acc, r) => acc + r.litersAdded, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            รายงานผู้บริหาร ส่งออกไฟล์ Google Sheets และตั้งค่ารอบตรวจเช็กของโรงพยาบาล
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
            รายงานผู้บริหารและการเชื่อมต่อ Google Sheets
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleExportGeneratorsCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            ส่งออกทะเบียน CSV (Sheets)
          </button>
          <button
            type="button"
            onClick={handleExportInspectionsCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            ส่งออกประวัติตรวจ CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์รายงานผู้บริหาร
          </button>
        </div>
      </div>

      {/* Executive Bar Chart */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              กราฟเปรียบเทียบระดับน้ำมันคงเหลือ (%) ทั้ง 10 เครื่อง
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              เส้นประแสดงเกณฑ์เพียงพอ ({settings.sufficientThreshold}%) และเกณฑ์เฝ้าระวัง ({settings.watchThreshold}%) — เครื่องที่ 8 แสดงสถานะข้อมูลผิดปกติ (266.67%) จนกว่าจะแก้ไข
            </p>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isDark ? '#1E293B' : '#E2E8F0'}
                vertical={false}
              />
              <XAxis
                dataKey="shortName"
                tick={{ fontSize: 12, fill: isDark ? '#94A3B8' : '#475569' }}
                axisLine={{ stroke: isDark ? '#334155' : '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                unit="%"
                tick={{ fontSize: 12, fill: isDark ? '#94A3B8' : '#475569' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: isDark ? 'rgba(148,163,184,0.1)' : '#F1F5F9' }}
                contentStyle={{
                  backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                  borderColor: isDark ? '#334155' : '#E2E8F0',
                  borderRadius: '8px',
                  color: isDark ? '#F1F5F9' : '#0F172A',
                  fontSize: '12px',
                }}
                formatter={(_value, _name, item) => {
                  const payload = item?.payload as {
                    rawPercent: number;
                    remaining: number;
                    capacity: number;
                    status: Generator['fuelStatus'];
                  };
                  return [
                    `${payload.rawPercent.toFixed(2)}% (${payload.remaining.toLocaleString()} / ${payload.capacity.toLocaleString()} ลิตร · ${FUEL_STATUS_META[payload.status].label})`,
                    'ระดับน้ำมัน',
                  ];
                }}
                labelFormatter={(_label, items) => {
                  const p = items?.[0]?.payload as { fullName?: string } | undefined;
                  return p?.fullName || '';
                }}
              />
              <ReferenceLine
                y={settings.sufficientThreshold}
                stroke="#16A34A"
                strokeDasharray="4 4"
              />
              <ReferenceLine
                y={settings.watchThreshold}
                stroke="#D97706"
                strokeDasharray="4 4"
              />
              <Bar dataKey="percent" radius={[6, 6, 0, 0]} maxBarSize={42}>
                {chartData.map((entry) => (
                  <Cell key={entry.shortName} fill={getBarFill(entry.status)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Refill History Summary */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              ประวัติการเติมน้ำมันเชื้อเพลิง
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              สรุปปริมาณน้ำมันที่เติมเพิ่มสำหรับรายงานผู้บริหารและวางแผนงบประมาณรายเดือน
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 font-mono-num">
            เติมสะสม {totalRefilledLiters.toLocaleString()} ลิตร ({refills.length} ครั้ง)
          </span>
        </div>

        {refills.length === 0 ? (
          <div className="py-8 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
            ยังไม่มีประวัติการเติมน้ำมันเพิ่มเติม (สามารถบันทึกการเติมน้ำมันได้จากหน้าทะเบียนเครื่อง)
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4">วันที่เติม</th>
                  <th className="py-2.5 px-4">เครื่อง / อาคาร</th>
                  <th className="py-2.5 px-4 text-right">ก่อนเติม (ลิตร)</th>
                  <th className="py-2.5 px-4 text-right">เติมเพิ่ม (ลิตร)</th>
                  <th className="py-2.5 px-4 text-right">หลังเติม (ลิตร)</th>
                  <th className="py-2.5 px-4">ผู้บันทึก / หมายเหตุ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {refills.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-mono-num text-xs text-slate-600 dark:text-slate-400">
                      {r.refillDate}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {r.generatorName}
                      </span>
                      <span className="text-slate-400"> · </span>
                      <span className="text-slate-600 dark:text-slate-300">{r.building}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-600 dark:text-slate-400">
                      {r.beforeLiters.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                      +{r.litersAdded.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                      {r.afterLiters.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                      {r.recordedByName}
                      {r.notes ? ` · ${r.notes}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Settings & Google Sheets Formula Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 no-print">
        {/* Hospital Cadence & Alert Settings */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              ตั้งค่ารอบการตรวจเช็กและเกณฑ์แจ้งเตือน
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              กำหนดความถี่ในการตรวจเช็กของเจ้าหน้าที่และเกณฑ์ขั้นต่ำที่โรงพยาบาลอนุมัติ
            </p>
          </div>

          {!canEditSettings && (
            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
              เฉพาะหัวหน้างาน (Supervisor) หรือผู้ดูแลระบบ (Admin) เท่านั้นที่แก้ไขรอบการตรวจเช็กและเกณฑ์แจ้งเตือนได้
            </div>
          )}

          <form onSubmit={handleSettingsSubmit} className="space-y-4">
            <fieldset disabled={!canEditSettings} className="space-y-4 disabled:opacity-75">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  รอบการตรวจเช็กมาตรฐานของกลุ่มงาน
                </label>
                <div className="space-y-2">
                  {(
                    [
                      { value: 'daily', label: 'ทุกวัน (Daily Inspection)' },
                      { value: 'weekly', label: 'สัปดาห์ละ 1 ครั้ง (Weekly Inspection)' },
                      {
                        value: 'daily_with_weekly_summary',
                        label: 'ทุกวัน และสรุปรายสัปดาห์เสนอผู้บริหาร (แนะนำ)',
                      },
                    ] as { value: HospitalSchedule; label: string }[]
                  ).map((opt) => (
                    <label
                      key={opt.value}
                      className={`flex items-center gap-3 p-3 border rounded-lg text-sm ${
                        canEditSettings ? 'cursor-pointer' : 'cursor-not-allowed'
                      } ${
                        schedule === opt.value
                          ? 'border-accent bg-accent-soft text-slate-900 dark:text-slate-100 font-medium'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <input
                        type="radio"
                        name="schedule"
                        checked={schedule === opt.value}
                        onChange={() => setSchedule(opt.value)}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    เพียงพอ ≥ (%)
                  </label>
                  <input
                    type="number"
                    min={20}
                    max={99}
                    value={sufficientThreshold}
                    onChange={(e) => setSufficientThreshold(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    เฝ้าระวัง ≥ (%)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={90}
                    value={watchThreshold}
                    onChange={(e) => setWatchThreshold(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    เร่งด่วน &lt; (%)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={80}
                    value={refillThreshold}
                    onChange={(e) => setRefillThreshold(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ช่องทางการแจ้งเตือนเมื่อน้ำมันต่ำกว่าเกณฑ์
                </label>
                <div className="flex flex-wrap gap-4 text-sm text-slate-700 dark:text-slate-300">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alertLineEnabled}
                      onChange={(e) => setAlertLineEnabled(e.target.checked)}
                    />
                    <span>แจ้งเตือนผ่าน LINE กลุ่มงาน</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alertEmailEnabled}
                      onChange={(e) => setAlertEmailEnabled(e.target.checked)}
                    />
                    <span>แจ้งเตือนผ่านอีเมลผู้บริหาร</span>
                  </label>
                </div>
                <input
                  type="text"
                  maxLength={200}
                  value={alertRecipientNote}
                  onChange={(e) => setAlertRecipientNote(e.target.value)}
                  placeholder="ผู้รับแจ้งเตือน เช่น หัวหน้ากลุ่มงานฯ และทีมช่างเวร"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg mt-1"
                />
              </div>

              {canEditSettings && (
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg btn-accent disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {actionBusy ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่าระบบ'}
                </button>
              )}
            </fieldset>
          </form>
        </section>

        {/* Google Sheets Formula & Column Structure */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              สูตรคำนวณอัตโนมัติสำหรับ Google Sheets
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              คัดลอกสูตรด้านล่างไปใช้คู่กับไฟล์ CSV ที่ส่งออกจากระบบได้ทันที (แยกคอลัมน์ชื่ออาคาร ยี่ห้อ และความจุถังเรียบร้อย)
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  สูตรคำนวณเปอร์เซ็นต์น้ำมัน (เซลล์ G2 — ตั้งรูปแบบ %)
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('pct', GOOGLE_SHEETS_FORMULAS.percentFormula)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                >
                  {copiedKey === 'pct' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'pct' ? 'คัดลอกแล้ว' : 'คัดลอกสูตร'}
                </button>
              </div>
              <pre className="p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono text-slate-800 dark:text-slate-200 overflow-x-auto">
                {GOOGLE_SHEETS_FORMULAS.percentFormula}
              </pre>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  สูตรประเมินสถานะอัตโนมัติ (เซลล์ I2)
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('status', GOOGLE_SHEETS_FORMULAS.statusFormula)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                >
                  {copiedKey === 'status' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'status' ? 'คัดลอกแล้ว' : 'คัดลอกสูตร'}
                </button>
              </div>
              <pre className="p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-all">
                {GOOGLE_SHEETS_FORMULAS.statusFormula}
              </pre>
            </div>

            <div className="pt-1">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                โครงสร้างคอลัมน์มาตรฐาน (A–I)
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {GOOGLE_SHEETS_FORMULAS.columns.map((c) => (
                  <div key={c.col} className="flex items-baseline gap-2">
                    <span className="font-mono-num font-semibold text-accent w-4">{c.col}</span>
                    <span className="text-slate-700 dark:text-slate-300 truncate">{c.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
