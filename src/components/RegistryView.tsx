import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Droplets,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  calculateFuelMetrics,
  formatThaiDateTimeNow,
  FUEL_STATUS_META,
  GENERATOR_BRAND_PRESETS,
  MACHINE_STATUS_LABELS,
} from '../data/surinGenerators';
import { RolePermissions } from '../data/roles';
import {
  GeneratorSpecUpdate,
  NewGeneratorPayload,
  NewRefillPayload,
} from '../hooks/useFuelSystem';
import { FIELD_LIMITS, Generator, MachineStatus } from '../types/generator';
import { compareByUnitAndCode } from '../utils/naturalSort';

interface RegistryViewProps {
  generators: Generator[];
  permissions: RolePermissions;
  defaultStaffName: string;
  initialEditGeneratorId?: string | null;
  initialRefillGeneratorId?: string | null;
  actionBusy: boolean;
  onClearInitialModals: () => void;
  onAddGenerator: (payload: NewGeneratorPayload) => Promise<boolean>;
  onDeleteGenerator: (generatorId: string, deleteRelatedHistory: boolean) => Promise<boolean>;
  onUpdateSpec: (generatorId: string, updates: GeneratorSpecUpdate) => Promise<boolean>;
  onRecordRefill: (payload: NewRefillPayload) => Promise<boolean>;
  onStartInspection: (generatorId: string) => void;
}

export const RegistryView: React.FC<RegistryViewProps> = ({
  generators,
  permissions,
  defaultStaffName,
  initialEditGeneratorId,
  initialRefillGeneratorId,
  actionBusy,
  onClearInitialModals,
  onAddGenerator,
  onDeleteGenerator,
  onUpdateSpec,
  onRecordRefill,
  onStartInspection,
}) => {
  const [editingGen, setEditingGen] = useState<Generator | null>(null);
  const [refillGen, setRefillGen] = useState<Generator | null>(null);
  const [addingGen, setAddingGen] = useState(false);
  const [deletingGen, setDeletingGen] = useState<Generator | null>(null);
  const [deleteHistoryToo, setDeleteHistoryToo] = useState(false);

  // Add generator form states
  const [addUnitNumber, setAddUnitNumber] = useState('11');
  const [addName, setAddName] = useState('เครื่องที่ 11');
  const [addBuilding, setAddBuilding] = useState('');
  const [addPowerRating, setAddPowerRating] = useState('500 kVA');
  const [addBrandOption, setAddBrandOption] = useState(GENERATOR_BRAND_PRESETS[0] || 'Caterpillar');
  const [addCustomBrand, setAddCustomBrand] = useState('');
  const [addTankCapacity, setAddTankCapacity] = useState('1000');
  const [addCurrentFuel, setAddCurrentFuel] = useState('800');
  const [addMachineStatus, setAddMachineStatus] = useState<MachineStatus>('ready');
  const [addNotes, setAddNotes] = useState('');

  // Edit spec form states
  const [building, setBuilding] = useState('');
  const [powerRating, setPowerRating] = useState('');
  const [brandOption, setBrandOption] = useState('');
  const [customBrand, setCustomBrand] = useState('');
  const [tankCapacity, setTankCapacity] = useState('');
  const [currentFuel, setCurrentFuel] = useState('');
  const [machineStatus, setMachineStatus] = useState<MachineStatus>('ready');
  const [sufficientThreshold, setSufficientThreshold] = useState('75');
  const [watchThreshold, setWatchThreshold] = useState('50');
  const [refillThreshold, setRefillThreshold] = useState('25');
  const [notes, setNotes] = useState('');

  // Refill form states
  const [refillDate, setRefillDate] = useState(formatThaiDateTimeNow().date);
  const [litersAdded, setLitersAdded] = useState('');
  const [recordedByName, setRecordedByName] = useState(defaultStaffName);
  const [refillNotes, setRefillNotes] = useState('');

  const openAddModal = () => {
    const nextUnit =
      generators.reduce((max, g) => Math.max(max, g.unitNumber), 0) + 1;
    setAddUnitNumber(String(Math.min(100, nextUnit)));
    setAddName(`เครื่องที่ ${nextUnit}`);
    setAddBuilding('');
    setAddPowerRating('500 kVA');
    setAddBrandOption(GENERATOR_BRAND_PRESETS[0] || 'Caterpillar');
    setAddCustomBrand('');
    setAddTankCapacity('1000');
    setAddCurrentFuel('800');
    setAddMachineStatus('ready');
    setAddNotes('');
    setAddingGen(true);
  };

  const openEditModal = (gen: Generator) => {
    setEditingGen(gen);
    setBuilding(gen.building);
    setPowerRating(gen.powerRating);
    if (GENERATOR_BRAND_PRESETS.includes(gen.brand)) {
      setBrandOption(gen.brand);
      setCustomBrand('');
    } else {
      setBrandOption('__custom__');
      setCustomBrand(gen.brand || '');
    }
    setTankCapacity(String(gen.tankCapacityLiters));
    setCurrentFuel(String(gen.currentFuelLiters));
    setMachineStatus(gen.machineStatus);
    setSufficientThreshold(String(gen.sufficientThreshold || 75));
    setWatchThreshold(String(gen.watchThreshold || 50));
    setRefillThreshold(String(gen.refillThreshold || 25));
    setNotes(gen.notes || '');
  };

  const openRefillModal = (gen: Generator) => {
    setRefillGen(gen);
    setRefillDate(formatThaiDateTimeNow().date);
    const suggested = Math.max(0, gen.tankCapacityLiters - gen.currentFuelLiters);
    setLitersAdded(suggested > 0 ? String(suggested) : '100');
    setRecordedByName(defaultStaffName);
    setRefillNotes('');
  };

  useEffect(() => {
    if (initialEditGeneratorId) {
      if (permissions.canEditSpecs) {
        const found = generators.find((g) => g.id === initialEditGeneratorId);
        if (found) openEditModal(found);
      }
      onClearInitialModals();
    }
  }, [initialEditGeneratorId, generators, permissions.canEditSpecs, onClearInitialModals]);

  useEffect(() => {
    if (initialRefillGeneratorId) {
      if (permissions.canRefill) {
        const found = generators.find((g) => g.id === initialRefillGeneratorId);
        if (found) openRefillModal(found);
      }
      onClearInitialModals();
    }
  }, [initialRefillGeneratorId, generators, permissions.canRefill, onClearInitialModals]);

  const editPreview = calculateFuelMetrics(
    Number(tankCapacity) || 0,
    Number(currentFuel) || 0,
    {
      sufficient: Number(sufficientThreshold) || 75,
      watch: Number(watchThreshold) || 50,
      refill: Number(refillThreshold) || 25,
    }
  );

  const handleSaveSpec = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGen) return;
    const finalBrand =
      brandOption === '__custom__' ? customBrand.trim() || 'ยังไม่ระบุยี่ห้อ' : brandOption;
    const ok = await onUpdateSpec(editingGen.id, {
      building,
      powerRating,
      brand: finalBrand,
      tankCapacityLiters: Number(tankCapacity),
      currentFuelLiters: Number(currentFuel),
      machineStatus,
      sufficientThreshold: Number(sufficientThreshold),
      watchThreshold: Number(watchThreshold),
      refillThreshold: Number(refillThreshold),
      notes,
    });
    if (ok) {
      setEditingGen(null);
    }
  };

  const handleSaveRefill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refillGen) return;
    const added = Number(litersAdded);
    if (!Number.isFinite(added) || added <= 0) return;
    const ok = await onRecordRefill({
      generatorId: refillGen.id,
      refillDate,
      litersAdded: added,
      recordedByName: recordedByName || defaultStaffName,
      notes: refillNotes,
    });
    if (ok) {
      setRefillGen(null);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalBrand =
      addBrandOption === '__custom__' ? addCustomBrand.trim() || 'ยังไม่ระบุยี่ห้อ' : addBrandOption;
    const ok = await onAddGenerator({
      unitNumber: Number(addUnitNumber) || 1,
      name: addName.trim() || `เครื่องที่ ${addUnitNumber}`,
      building: addBuilding.trim(),
      powerRating: addPowerRating.trim() || 'ไม่ระบุ kVA',
      brand: finalBrand,
      tankCapacityLiters: Number(addTankCapacity) || 1000,
      currentFuelLiters: Number(addCurrentFuel) || 0,
      machineStatus: addMachineStatus,
      sufficientThreshold: 75,
      watchThreshold: 50,
      refillThreshold: 25,
      notes: addNotes.trim(),
    });
    if (ok) {
      setAddingGen(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingGen) return;
    const ok = await onDeleteGenerator(deletingGen.id, deleteHistoryToo);
    if (ok) {
      setDeletingGen(null);
      setDeleteHistoryToo(false);
    }
  };

  const totalCapacity = generators.reduce((acc, g) => acc + g.tankCapacityLiters, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            ทะเบียนทรัพย์สินแยกคอลัมน์ยี่ห้อ ความจุถัง และชื่ออาคารอย่างเป็นระบบ
          </p>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
            ทะเบียนเครื่องกำเนิดไฟฟ้าสำรอง ({generators.length} เครื่อง)
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs text-slate-600 dark:text-slate-400 font-mono-num">
            ความจุถังน้ำมันสำรองรวมทั้งหมด {totalCapacity.toLocaleString()} ลิตร
          </div>
          {permissions.canManageEquipment && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มเครื่องกำเนิดไฟฟ้า
            </button>
          )}
        </div>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4 whitespace-nowrap">ลำดับ</th>
                <th className="py-3 px-4 whitespace-nowrap">ชื่ออาคาร / สถานที่ตั้ง</th>
                <th className="py-3 px-4 whitespace-nowrap">เครื่องกำเนิดไฟฟ้า</th>
                <th className="py-3 px-4 whitespace-nowrap">ยี่ห้อเครื่อง</th>
                <th className="py-3 px-4 whitespace-nowrap">ขนาดเครื่อง</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">ความจุถัง (ลิตร)</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">คงเหลือ (ลิตร)</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">คงเหลือ (%)</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {[...generators].sort(compareByUnitAndCode).map((gen) => {
                const meta = FUEL_STATUS_META[gen.fuelStatus];
                const isInvalid = gen.fuelStatus === 'invalid_data';
                return (
                  <tr
                    key={gen.id}
                    className={`transition-colors ${
                      isInvalid
                        ? 'bg-rose-50/60 dark:bg-rose-950/30 hover:bg-rose-50 dark:hover:bg-rose-950/45'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <td className="py-3.5 px-4 font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {String(gen.unitNumber).padStart(2, '0')}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {gen.building}
                      </div>
                      {gen.notes && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                          {gen.notes}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {gen.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {MACHINE_STATUS_LABELS[gen.machineStatus]}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {gen.brand}
                    </td>
                    <td className="py-3.5 px-4 font-mono-num text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {gen.powerRating}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {gen.tankCapacityLiters.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {gen.currentFuelLiters.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num whitespace-nowrap">
                      <span className={`font-semibold ${meta.textColor}`}>
                        {gen.fuelPercent.toFixed(gen.fuelPercent % 1 === 0 ? 0 : 2)}%
                      </span>
                      <div className={`text-xs ${meta.textColor}`}>{meta.shortLabel}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {permissions.canRefill ||
                      permissions.canEditSpecs ||
                      permissions.canInspect ||
                      permissions.canManageEquipment ? (
                        <div className="inline-flex items-center gap-3">
                          {permissions.canRefill && (
                            <button
                              type="button"
                              onClick={() => openRefillModal(gen)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                            >
                              <Droplets className="w-3.5 h-3.5" />
                              เติมน้ำมัน
                            </button>
                          )}
                          {permissions.canEditSpecs && (
                            <button
                              type="button"
                              onClick={() => openEditModal(gen)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              แก้ไข
                            </button>
                          )}
                          {permissions.canInspect && (
                            <button
                              type="button"
                              onClick={() => onStartInspection(gen.id)}
                              className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:underline"
                            >
                              ตรวจเช็ก
                            </button>
                          )}
                          {permissions.canManageEquipment && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteHistoryToo(false);
                                setDeletingGen(gen);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 dark:text-rose-400 hover:underline"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              ลบ
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500">ดูอย่างเดียว</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Generator Spec Modal */}
      {editingGen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  แก้ไขทะเบียนและสเปก — {editingGen.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ปรับปรุงยี่ห้อเครื่อง ชื่ออาคาร ความจุถังจริง ปริมาณน้ำมัน หรือเกณฑ์ขั้นต่ำเฉพาะเครื่อง
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingGen(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!permissions.canEditSpecs && (
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg p-3 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  การแก้ไขสเปกความจุถัง ยี่ห้อ และชื่ออาคารบนฐานข้อมูลต้องใช้สิทธิ์ผู้ดูแลระบบ (Admin)
                </span>
              </div>
            )}

            <form onSubmit={handleSaveSpec} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ชื่ออาคาร / สถานที่ตั้ง *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.building}
                    value={building}
                    onChange={(e) => setBuilding(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ยี่ห้อเครื่องกำเนิดไฟฟ้า *
                  </label>
                  <select
                    value={brandOption}
                    onChange={(e) => setBrandOption(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  >
                    {GENERATOR_BRAND_PRESETS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                    <option value="__custom__">ระบุยี่ห้ออื่น (พิมพ์เอง)...</option>
                  </select>
                  {brandOption === '__custom__' && (
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.brand}
                      value={customBrand}
                      onChange={(e) => setCustomBrand(e.target.value)}
                      placeholder="พิมพ์ชื่อยี่ห้อ เช่น Baudouin, Doosan, Kubota"
                      className="mt-2 w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ขนาดเครื่อง (kVA / kW) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.powerRating}
                    value={powerRating}
                    onChange={(e) => setPowerRating(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    สถานะเครื่อง
                  </label>
                  <select
                    value={machineStatus}
                    onChange={(e) => setMachineStatus(e.target.value as MachineStatus)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  >
                    <option value="ready">พร้อมใช้งาน</option>
                    <option value="not_ready">ไม่พร้อมใช้งาน</option>
                    <option value="maintenance">อยู่ระหว่างซ่อม</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ความจุถังน้ำมัน (ลิตร) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={100000}
                    step="any"
                    value={tankCapacity}
                    onChange={(e) => setTankCapacity(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ปริมาณน้ำมันคงเหลือปัจจุบัน (ลิตร) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100000}
                    step="any"
                    value={currentFuel}
                    onChange={(e) => setCurrentFuel(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 text-xs flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">เปอร์เซ็นต์หลังแก้ไข:</span>
                <span className={`font-semibold font-mono-num ${FUEL_STATUS_META[editPreview.status].textColor}`}>
                  {editPreview.rawPercent.toFixed(2)}% ({FUEL_STATUS_META[editPreview.status].label})
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    เกณฑ์เพียงพอ (%)
                  </label>
                  <input
                    type="number"
                    min={20}
                    max={100}
                    value={sufficientThreshold}
                    onChange={(e) => setSufficientThreshold(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    เกณฑ์เฝ้าระวัง (%)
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
                    เกณฑ์เร่งด่วน (&lt;%)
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  หมายเหตุเครื่องกำเนิดไฟฟ้า
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.notes}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingGen(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={actionBusy || !permissions.canEditSpecs}
                  className="px-4 py-2 text-sm font-medium rounded-lg btn-accent disabled:opacity-50"
                >
                  {actionBusy ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Refill Fuel Modal */}
      {refillGen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  บันทึกการเติมน้ำมัน — {refillGen.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {refillGen.building} · {refillGen.brand}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRefillGen(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRefill} className="space-y-4">
              <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">น้ำมันก่อนเติม:</span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                    {refillGen.currentFuelLiters.toLocaleString()} /{' '}
                    {refillGen.tankCapacityLiters.toLocaleString()} ลิตร
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">น้ำมันหลังเติม (คาดการณ์):</span>
                  <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                    {(refillGen.currentFuelLiters + (Number(litersAdded) || 0)).toLocaleString()} ลิตร
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  วันที่เติมน้ำมัน *
                </label>
                <input
                  type="date"
                  required
                  value={refillDate}
                  onChange={(e) => setRefillDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ปริมาณน้ำมันที่เติมเพิ่ม (ลิตร) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={50000}
                  step="any"
                  value={litersAdded}
                  onChange={(e) => setLitersAdded(e.target.value)}
                  className="w-full px-3 py-2 text-base font-semibold font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ผู้บันทึกการเติมน้ำมัน *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.inspectorName}
                  value={recordedByName}
                  onChange={(e) => setRecordedByName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  หมายเหตุ / เลขที่ใบส่งน้ำมัน
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.notes}
                  value={refillNotes}
                  onChange={(e) => setRefillNotes(e.target.value)}
                  placeholder="เช่น เติมดีเซล B7 รอบประจำเดือน"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setRefillGen(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                >
                  {actionBusy ? 'กำลังบันทึก...' : 'ยืนยันการเติมน้ำมัน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Generator Modal */}
      {addingGen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  เพิ่มเครื่องกำเนิดไฟฟ้าสำรองใหม่
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ระบุหมายเลขเครื่อง อาคารที่ติดตั้ง ยี่ห้อ ขนาด kVA และความจุถังน้ำมัน
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddingGen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ลำดับเครื่อง (1–100) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={100}
                    value={addUnitNumber}
                    onChange={(e) => {
                      setAddUnitNumber(e.target.value);
                      if (!addName || addName.startsWith('เครื่องที่ ')) {
                        setAddName(`เครื่องที่ ${e.target.value}`);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ชื่อเรียกเครื่อง *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.name}
                    value={addName}
                    onChange={(e) => setAddName(e.target.value)}
                    placeholder="เช่น เครื่องที่ 11"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ชื่ออาคาร / สถานที่ติดตั้ง *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.building}
                    value={addBuilding}
                    onChange={(e) => setAddBuilding(e.target.value)}
                    placeholder="เช่น อาคารผู้ป่วยนอกหลังใหม่"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ยี่ห้อเครื่องกำเนิดไฟฟ้า *
                  </label>
                  <select
                    value={addBrandOption}
                    onChange={(e) => setAddBrandOption(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    {GENERATOR_BRAND_PRESETS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                    <option value="__custom__">ระบุยี่ห้ออื่น (พิมพ์เอง)...</option>
                  </select>
                  {addBrandOption === '__custom__' && (
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.brand}
                      value={addCustomBrand}
                      onChange={(e) => setAddCustomBrand(e.target.value)}
                      placeholder="พิมพ์ชื่อยี่ห้อเครื่อง"
                      className="mt-2 w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ขนาดเครื่อง (kVA / kW) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.powerRating}
                    value={addPowerRating}
                    onChange={(e) => setAddPowerRating(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    สถานะเครื่องเริ่มต้น
                  </label>
                  <select
                    value={addMachineStatus}
                    onChange={(e) => setAddMachineStatus(e.target.value as MachineStatus)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="ready">พร้อมใช้งาน</option>
                    <option value="not_ready">ไม่พร้อมใช้งาน</option>
                    <option value="maintenance">อยู่ระหว่างซ่อม</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ความจุถังน้ำมัน (ลิตร) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={100000}
                    step="any"
                    value={addTankCapacity}
                    onChange={(e) => setAddTankCapacity(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ปริมาณน้ำมันตั้งต้น (ลิตร) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100000}
                    step="any"
                    value={addCurrentFuel}
                    onChange={(e) => setAddCurrentFuel(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  หมายเหตุ
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.notes}
                  value={addNotes}
                  onChange={(e) => setAddNotes(e.target.value)}
                  placeholder="รายละเอียดเพิ่มเติม เช่น จุดติดตั้งหรือระบบ ATS"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setAddingGen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="px-4 py-2 text-sm font-medium rounded-lg btn-accent disabled:opacity-50"
                >
                  {actionBusy ? 'กำลังบันทึก...' : 'เพิ่มเครื่องลงทะเบียน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Generator Confirmation Modal */}
      {deletingGen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  ยืนยันการลบเครื่องกำเนิดไฟฟ้า
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  ต้องการลบ <span className="font-semibold text-slate-900 dark:text-slate-100">{deletingGen.name}</span> ({deletingGen.building}) ออกจากทะเบียนเครื่องใช่หรือไม่?
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteHistoryToo}
                onChange={(e) => setDeleteHistoryToo(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>ลบประวัติการตรวจเช็กและประวัติการเติมน้ำมันทั้งหมดที่เชื่อมกับเครื่องนี้ด้วย</span>
            </label>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingGen(null)}
                disabled={actionBusy}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={actionBusy}
                className="px-4 py-2 text-sm font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50"
              >
                {actionBusy ? 'กำลังลบ...' : 'ยืนยันลบเครื่อง'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
