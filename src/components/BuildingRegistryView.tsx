import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  CloudUpload,
  Flame,
  Fuel,
  Gauge,
  Layers,
  Network,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { BUILDING_FLOOR_PRESETS, DEPARTMENT_PRESETS } from '../data/buildings';
import { RolePermissions } from '../data/roles';
import { BuildingFormPayload } from '../hooks/useBuildingSystem';
import {
  BuildingRecord,
  countUniqueDepartments,
  FIELD_LIMITS_BUILDING,
  getDepartmentsForFloor,
  makeFloorDepartmentKey,
  normalizeBuildingFloors,
  normalizeFloorDepartments,
  parseFloorDepartmentKey,
} from '../types/building';
import { Extinguisher } from '../types/extinguisher';
import { FirePump } from '../types/firePump';
import { Generator } from '../types/generator';

interface BuildingRegistryViewProps {
  buildings: BuildingRecord[];
  generators: Generator[];
  extinguishers: Extinguisher[];
  firePumps: FirePump[];
  permissions: RolePermissions;
  needsCloudSeed: boolean;
  actionBusy: boolean;
  onSeedCloud: () => Promise<boolean>;
  onAddBuilding: (payload: BuildingFormPayload) => Promise<boolean>;
  onUpdateBuilding: (
    buildingId: string,
    payload: BuildingFormPayload
  ) => Promise<boolean>;
  onDeleteBuilding: (buildingId: string) => Promise<boolean>;
  onAddFloor: (buildingId: string, floorName: string) => Promise<boolean>;
  onRenameFloor: (
    buildingId: string,
    oldFloorName: string,
    newFloorName: string
  ) => Promise<boolean>;
  onRemoveFloor: (buildingId: string, floorName: string) => Promise<boolean>;
  onAddDepartment: (
    buildingId: string,
    floorName: string,
    departmentName: string
  ) => Promise<boolean>;
  onRenameDepartment: (
    buildingId: string,
    floorName: string,
    oldDepartmentName: string,
    newDepartmentName: string
  ) => Promise<boolean>;
  onRemoveDepartment: (
    buildingId: string,
    floorName: string,
    departmentName: string
  ) => Promise<boolean>;
}

function normalizeMatchText(text: string): string {
  return (text || '').trim().toLowerCase().replace(/\s+/g, '');
}

function matchesBuildingName(
  equipmentBuilding: string,
  building: Pick<BuildingRecord, 'name' | 'shortName'>
): boolean {
  const eq = normalizeMatchText(equipmentBuilding);
  if (!eq) return false;
  const bName = normalizeMatchText(building.name);
  const bShort = normalizeMatchText(building.shortName);
  if (bName && (eq === bName || eq.includes(bName) || bName.includes(eq))) {
    return true;
  }
  if (bShort && bShort.length >= 3 && (eq === bShort || eq.includes(bShort))) {
    return true;
  }
  return false;
}

export const BuildingRegistryView: React.FC<BuildingRegistryViewProps> = ({
  buildings,
  generators,
  extinguishers,
  firePumps,
  permissions,
  needsCloudSeed,
  actionBusy,
  onSeedCloud,
  onAddBuilding,
  onUpdateBuilding,
  onDeleteBuilding,
  onAddFloor,
  onRenameFloor,
  onRemoveFloor,
  onAddDepartment,
  onRenameDepartment,
  onRemoveDepartment,
}) => {
  const canManage = permissions.canManageEquipment || permissions.canManageUsers;

  const [searchText, setSearchText] = useState('');
  const [expandedIds, setExpandedIds] = useState<string[]>(() =>
    buildings[0] ? [buildings[0].id] : []
  );

  // Add / Edit Building Modal state
  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingBuilding, setEditingBuilding] = useState<BuildingRecord | null>(
    null
  );
  const [fUnitNumber, setFUnitNumber] = useState('1');
  const [fCode, setFCode] = useState('');
  const [fName, setFName] = useState('');
  const [fShortName, setFShortName] = useState('');
  const [fNotes, setFNotes] = useState('');
  const [fFloors, setFFloors] = useState<string[]>(['ชั้น 1', 'ชั้น 2']);
  const [fFloorDepts, setFFloorDepts] = useState<string[]>([]);
  const [modalNewFloor, setModalNewFloor] = useState('');
  const [modalNewDeptDrafts, setModalNewDeptDrafts] = useState<
    Record<string, string>
  >({});
  const [modalEditingFloor, setModalEditingFloor] = useState<{
    oldName: string;
    value: string;
  } | null>(null);
  const [modalEditingDept, setModalEditingDept] = useState<{
    floor: string;
    oldName: string;
    value: string;
  } | null>(null);
  const [modalInlineError, setModalInlineError] = useState('');

  // Inline delete confirmation state (no window.confirm)
  const [confirmDeleteBuildingId, setConfirmDeleteBuildingId] = useState<
    string | null
  >(null);
  const [confirmDeleteFloorKey, setConfirmDeleteFloorKey] = useState<
    string | null
  >(null);

  // Inline rename state on expanded building cards
  const [editingCardFloor, setEditingCardFloor] = useState<{
    buildingId: string;
    oldName: string;
    value: string;
  } | null>(null);
  const [editingCardDept, setEditingCardDept] = useState<{
    buildingId: string;
    floor: string;
    oldName: string;
    value: string;
  } | null>(null);

  // Inline draft inputs for adding floor / department per building card
  const [newFloorDrafts, setNewFloorDrafts] = useState<Record<string, string>>(
    {}
  );
  const [newDeptDrafts, setNewDeptDrafts] = useState<Record<string, string>>(
    {}
  );

  const summaryStats = useMemo(() => {
    let totalFloors = 0;
    const uniqueDepts = new Set<string>();
    let totalFloorDeptLinks = 0;
    for (const b of buildings) {
      totalFloors += (b.floors || []).length;
      for (const entry of b.floorDepartments || []) {
        const parsed = parseFloorDepartmentKey(entry);
        if (parsed) {
          uniqueDepts.add(parsed.department);
          totalFloorDeptLinks += 1;
        }
      }
    }
    return {
      buildingCount: buildings.length,
      floorCount: totalFloors,
      uniqueDepartmentCount: uniqueDepts.size,
      totalFloorDeptLinks,
    };
  }, [buildings]);

  const equipmentCountsMap = useMemo(() => {
    const map = new Map<
      string,
      { generators: number; extinguishers: number; firePumps: number }
    >();
    for (const b of buildings) {
      map.set(b.id, {
        generators: generators.filter((g) => matchesBuildingName(g.building, b))
          .length,
        extinguishers: extinguishers.filter((e) =>
          matchesBuildingName(e.building, b)
        ).length,
        firePumps: firePumps.filter((fp) => matchesBuildingName(fp.building, b))
          .length,
      });
    }
    return map;
  }, [buildings, generators, extinguishers, firePumps]);

  const filteredBuildings = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return buildings;
    return buildings.filter((b) => {
      if (
        b.code.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        (b.shortName || '').toLowerCase().includes(q) ||
        (b.notes || '').toLowerCase().includes(q)
      ) {
        return true;
      }
      if ((b.floors || []).some((fl) => fl.toLowerCase().includes(q))) {
        return true;
      }
      if (
        (b.floorDepartments || []).some((entry) =>
          entry.toLowerCase().includes(q)
        )
      ) {
        return true;
      }
      return false;
    });
  }, [buildings, searchText]);

  const isExpanded = (buildingId: string) =>
    searchText.trim().length > 0 || expandedIds.includes(buildingId);

  const toggleExpand = (buildingId: string) => {
    setExpandedIds((prev) =>
      prev.includes(buildingId)
        ? prev.filter((id) => id !== buildingId)
        : [...prev, buildingId]
    );
  };

  const handleExpandAll = () => {
    setExpandedIds(filteredBuildings.map((b) => b.id));
  };

  const handleCollapseAll = () => {
    setExpandedIds([]);
  };

  const resetModalSubState = () => {
    setModalNewFloor('');
    setModalNewDeptDrafts({});
    setModalEditingFloor(null);
    setModalEditingDept(null);
    setModalInlineError('');
  };

  const closeModal = () => {
    setModalMode(null);
    setEditingBuilding(null);
    resetModalSubState();
  };

  const openAddModal = () => {
    const maxUnit = buildings.reduce(
      (max, b) => Math.max(max, Number(b.unitNumber) || 0),
      0
    );
    const nextUnit = maxUnit + 1;
    setEditingBuilding(null);
    setFUnitNumber(String(nextUnit));
    setFCode(`BLD-${String(nextUnit).padStart(2, '0')}`);
    setFName('');
    setFShortName('');
    setFNotes('');
    setFFloors(['ชั้น 1', 'ชั้น 2']);
    setFFloorDepts([]);
    resetModalSubState();
    setModalMode('add');
  };

  const openEditModal = (b: BuildingRecord) => {
    setEditingBuilding(b);
    setFUnitNumber(String(b.unitNumber));
    setFCode(b.code);
    setFName(b.name);
    setFShortName(b.shortName || '');
    setFNotes(b.notes || '');
    setFFloors([...(b.floors || [])]);
    setFFloorDepts([...(b.floorDepartments || [])]);
    resetModalSubState();
    setModalMode('edit');
  };

  // --- Modal floor & department draft helpers ---
  const togglePresetFloorInModal = (floor: string) => {
    setModalInlineError('');
    if (fFloors.includes(floor)) {
      const nextFloors = fFloors.filter((f) => f !== floor);
      setFFloors(nextFloors);
      setFFloorDepts((prev) =>
        prev.filter((entry) => {
          const parsed = parseFloorDepartmentKey(entry);
          return parsed ? parsed.floor !== floor : false;
        })
      );
      if (modalEditingFloor?.oldName === floor) setModalEditingFloor(null);
      if (modalEditingDept?.floor === floor) setModalEditingDept(null);
    } else {
      if (fFloors.length >= FIELD_LIMITS_BUILDING.maxFloors) {
        setModalInlineError(
          `เพิ่มชั้นได้สูงสุด ${FIELD_LIMITS_BUILDING.maxFloors} ชั้นต่ออาคาร`
        );
        return;
      }
      setFFloors(normalizeBuildingFloors([...fFloors, floor]));
    }
  };

  const addCustomFloorInModal = () => {
    setModalInlineError('');
    const clean = modalNewFloor
      .trim()
      .replace(/:::/g, '-')
      .slice(0, FIELD_LIMITS_BUILDING.floorName);
    if (!clean) return;
    if (fFloors.includes(clean)) {
      setModalInlineError(`มี "${clean}" อยู่ในรายการชั้นแล้ว`);
      return;
    }
    if (fFloors.length >= FIELD_LIMITS_BUILDING.maxFloors) {
      setModalInlineError(
        `เพิ่มชั้นได้สูงสุด ${FIELD_LIMITS_BUILDING.maxFloors} ชั้นต่ออาคาร`
      );
      return;
    }
    setFFloors(normalizeBuildingFloors([...fFloors, clean]));
    setModalNewFloor('');
  };

  const removeFloorInModal = (floor: string) => {
    setModalInlineError('');
    setFFloors((prev) => prev.filter((f) => f !== floor));
    setFFloorDepts((prev) =>
      prev.filter((entry) => {
        const parsed = parseFloorDepartmentKey(entry);
        return parsed ? parsed.floor !== floor : false;
      })
    );
    if (modalEditingFloor?.oldName === floor) setModalEditingFloor(null);
    if (modalEditingDept?.floor === floor) setModalEditingDept(null);
  };

  const saveRenameFloorInModal = () => {
    if (!modalEditingFloor) return;
    setModalInlineError('');
    const clean = modalEditingFloor.value
      .trim()
      .replace(/:::/g, '-')
      .slice(0, FIELD_LIMITS_BUILDING.floorName);
    if (!clean) {
      setModalInlineError('กรุณาระบุชื่อชั้น');
      return;
    }
    if (clean !== modalEditingFloor.oldName && fFloors.includes(clean)) {
      setModalInlineError(`มี "${clean}" อยู่ในรายการชั้นแล้ว`);
      return;
    }
    const oldName = modalEditingFloor.oldName;
    const nextFloors = normalizeBuildingFloors(
      fFloors.map((f) => (f === oldName ? clean : f))
    );
    const nextDepts = normalizeFloorDepartments(
      fFloorDepts.map((entry) => {
        const parsed = parseFloorDepartmentKey(entry);
        if (parsed && parsed.floor === oldName) {
          return makeFloorDepartmentKey(clean, parsed.department);
        }
        return entry;
      }),
      nextFloors
    );
    setFFloors(nextFloors);
    setFFloorDepts(nextDepts);
    setModalEditingFloor(null);
  };

  const addDepartmentInModal = (floor: string) => {
    setModalInlineError('');
    const raw = modalNewDeptDrafts[floor] || '';
    const clean = raw
      .trim()
      .replace(/:::/g, '-')
      .slice(0, FIELD_LIMITS_BUILDING.departmentName);
    if (!clean) return;
    const key = makeFloorDepartmentKey(floor, clean);
    if (!key) return;
    if (fFloorDepts.includes(key)) {
      setModalInlineError(`มีแผนก "${clean}" ใน${floor} แล้ว`);
      return;
    }
    if (fFloorDepts.length >= FIELD_LIMITS_BUILDING.maxFloorDepartments) {
      setModalInlineError(
        `เพิ่มแผนกได้สูงสุด ${FIELD_LIMITS_BUILDING.maxFloorDepartments} รายการต่ออาคาร`
      );
      return;
    }
    setFFloorDepts(normalizeFloorDepartments([...fFloorDepts, key], fFloors));
    setModalNewDeptDrafts((prev) => ({ ...prev, [floor]: '' }));
  };

  const removeDepartmentInModal = (floor: string, dept: string) => {
    setModalInlineError('');
    const key = makeFloorDepartmentKey(floor, dept);
    setFFloorDepts((prev) => prev.filter((e) => e !== key));
    if (modalEditingDept?.floor === floor && modalEditingDept.oldName === dept) {
      setModalEditingDept(null);
    }
  };

  const saveRenameDepartmentInModal = () => {
    if (!modalEditingDept) return;
    setModalInlineError('');
    const clean = modalEditingDept.value
      .trim()
      .replace(/:::/g, '-')
      .slice(0, FIELD_LIMITS_BUILDING.departmentName);
    if (!clean) {
      setModalInlineError('กรุณาระบุชื่อแผนก');
      return;
    }
    const oldKey = makeFloorDepartmentKey(
      modalEditingDept.floor,
      modalEditingDept.oldName
    );
    const newKey = makeFloorDepartmentKey(modalEditingDept.floor, clean);
    if (!newKey) return;
    if (clean !== modalEditingDept.oldName && fFloorDepts.includes(newKey)) {
      setModalInlineError(
        `มีแผนก "${clean}" ใน${modalEditingDept.floor} แล้ว`
      );
      return;
    }
    setFFloorDepts(
      normalizeFloorDepartments(
        fFloorDepts.map((e) => (e === oldKey ? newKey : e)),
        fFloors
      )
    );
    setModalEditingDept(null);
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    let draftFloors = [...fFloors];
    let draftFloorDepts = [...fFloorDepts];

    if (modalEditingFloor) {
      const cleanFloor = modalEditingFloor.value
        .trim()
        .replace(/:::/g, '-')
        .slice(0, FIELD_LIMITS_BUILDING.floorName);
      if (
        cleanFloor &&
        (cleanFloor === modalEditingFloor.oldName ||
          !draftFloors.includes(cleanFloor))
      ) {
        const oldName = modalEditingFloor.oldName;
        draftFloors = draftFloors.map((f) => (f === oldName ? cleanFloor : f));
        draftFloorDepts = draftFloorDepts.map((entry) => {
          const parsed = parseFloorDepartmentKey(entry);
          if (parsed && parsed.floor === oldName) {
            return makeFloorDepartmentKey(cleanFloor, parsed.department);
          }
          return entry;
        });
      }
    }

    if (modalEditingDept) {
      const cleanDept = modalEditingDept.value
        .trim()
        .replace(/:::/g, '-')
        .slice(0, FIELD_LIMITS_BUILDING.departmentName);
      const targetFloor =
        modalEditingFloor && modalEditingFloor.oldName === modalEditingDept.floor
          ? modalEditingFloor.value
              .trim()
              .replace(/:::/g, '-')
              .slice(0, FIELD_LIMITS_BUILDING.floorName) ||
            modalEditingDept.floor
          : modalEditingDept.floor;
      const oldKey = makeFloorDepartmentKey(
        targetFloor,
        modalEditingDept.oldName
      );
      const newKey = makeFloorDepartmentKey(targetFloor, cleanDept);
      if (
        cleanDept &&
        newKey &&
        (cleanDept === modalEditingDept.oldName ||
          !draftFloorDepts.includes(newKey))
      ) {
        draftFloorDepts = draftFloorDepts.map((entry) =>
          entry === oldKey ? newKey : entry
        );
      }
    }

    const normalizedFloors = normalizeBuildingFloors(draftFloors);
    const normalizedFloorDepts = normalizeFloorDepartments(
      draftFloorDepts,
      normalizedFloors
    );
    const payload: BuildingFormPayload = {
      unitNumber: Number(fUnitNumber) || 1,
      code: fCode.trim(),
      name: fName.trim(),
      shortName: fShortName.trim() || fName.trim(),
      notes: fNotes.trim(),
      floors: normalizedFloors,
      floorDepartments: normalizedFloorDepts,
    };

    const ok =
      modalMode === 'edit' && editingBuilding
        ? await onUpdateBuilding(editingBuilding.id, payload)
        : await onAddBuilding(payload);

    if (ok) {
      closeModal();
    }
  };

  // --- Card inline handlers ---
  const handleAddFloorSubmit = async (buildingId: string) => {
    const val = (newFloorDrafts[buildingId] || '').trim();
    if (!val) return;
    const ok = await onAddFloor(buildingId, val);
    if (ok) {
      setNewFloorDrafts((prev) => ({ ...prev, [buildingId]: '' }));
    }
  };

  const handleSaveCardFloorRename = async () => {
    if (!editingCardFloor) return;
    const trimmed = editingCardFloor.value.trim();
    if (!trimmed) return;
    const ok = await onRenameFloor(
      editingCardFloor.buildingId,
      editingCardFloor.oldName,
      trimmed
    );
    if (ok) {
      setEditingCardFloor(null);
    }
  };

  const handleAddDeptSubmit = async (buildingId: string, floorName: string) => {
    const draftKey = `${buildingId}:::${floorName}`;
    const val = (newDeptDrafts[draftKey] || '').trim();
    if (!val) return;
    const ok = await onAddDepartment(buildingId, floorName, val);
    if (ok) {
      setNewDeptDrafts((prev) => ({ ...prev, [draftKey]: '' }));
    }
  };

  const handleSaveCardDeptRename = async () => {
    if (!editingCardDept) return;
    const trimmed = editingCardDept.value.trim();
    if (!trimmed) return;
    const ok = await onRenameDepartment(
      editingCardDept.buildingId,
      editingCardDept.floor,
      editingCardDept.oldName,
      trimmed
    );
    if (ok) {
      setEditingCardDept(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            ทะเบียนอาคาร ชั้น และแผนก
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            ข้อมูลหลักโครงสร้างอาคารของโรงพยาบาลสุรินทร์ สำหรับเชื่อมโยงกับแผนกและงานตรวจเช็กระบบวิศวกรรม
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            disabled={actionBusy}
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg btn-accent transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            เพิ่มอาคาร
          </button>
        )}
      </div>

      {/* Cloud Seed Banner (Admin only) */}
      {needsCloudSeed && permissions.canSeedDatabase && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              ยังไม่มีทะเบียนอาคารในฐานข้อมูลกลาง
            </div>
            <p className="text-xs text-amber-800 dark:text-amber-300">
              กดนำเข้าเพื่อบันทึกข้อมูลอาคารตั้งต้นโรงพยาบาลสุรินทร์ 10 อาคาร พร้อมรายการชั้นและแผนกหลักลงระบบทันที
            </p>
          </div>
          <button
            type="button"
            disabled={actionBusy}
            onClick={() => void onSeedCloud()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <CloudUpload className="w-4 h-4" />
            นำเข้าอาคารตั้งต้น (10 อาคาร)
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-accent flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              จำนวนอาคารทั้งหมด
            </div>
            <div className="text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
              {summaryStats.buildingCount}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                อาคาร
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-accent flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              จำนวนชั้นรวม
            </div>
            <div className="text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
              {summaryStats.floorCount}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                ชั้น
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-accent flex items-center justify-center shrink-0">
            <Network className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              จำนวนแผนก / หน่วยงาน
            </div>
            <div className="text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
              {summaryStats.uniqueDepartmentCount}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                แผนก ({summaryStats.totalFloorDeptLinks} จุด)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Search & Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="ค้นหารหัสอาคาร ชื่ออาคาร ชื่อชั้น หรือแผนก..."
            className="w-full pl-9 pr-9 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/30"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText('')}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2"
              aria-label="ล้างคำค้นหา"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExpandAll}
            className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            ขยายทั้งหมด
          </button>
          <button
            type="button"
            onClick={handleCollapseAll}
            className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            ย่อทั้งหมด
          </button>
        </div>
      </div>

      {/* Building Cards List */}
      {filteredBuildings.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
          <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
            ไม่พบข้อมูลอาคารที่ตรงกับคำค้นหา
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ลองค้นหาด้วยชื่ออาคาร รหัส หรือชื่อแผนกอื่น
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredBuildings.map((building) => {
            const expanded = isExpanded(building.id);
            const deptCount = countUniqueDepartments(building);
            const eq = equipmentCountsMap.get(building.id) || {
              generators: 0,
              extinguishers: 0,
              firePumps: 0,
            };
            const deletingThisBuilding = confirmDeleteBuildingId === building.id;
            const totalFloorEntries = (building.floors || []).length;

            return (
              <div
                key={building.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                {/* Card Header */}
                <div className="p-4 flex flex-col lg:flex-row lg:items-center gap-3">
                  <button
                    type="button"
                    onClick={() => toggleExpand(building.id)}
                    className="flex items-start sm:items-center gap-3 flex-1 min-w-0 text-left"
                  >
                    <div className="mt-0.5 sm:mt-0 text-slate-400 dark:text-slate-500 shrink-0">
                      {expanded ? (
                        <ChevronDown className="w-5 h-5" />
                      ) : (
                        <ChevronRight className="w-5 h-5" />
                      )}
                    </div>
                    <div className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-semibold font-mono-num text-slate-700 dark:text-slate-200 shrink-0">
                      {building.code}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                          {building.name}
                        </span>
                        {building.shortName &&
                          building.shortName !== building.name && (
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              ({building.shortName})
                            </span>
                          )}
                      </div>
                      {building.notes && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                          {building.notes}
                        </p>
                      )}
                    </div>
                  </button>

                  {/* Stats & Admin Actions */}
                  <div className="flex flex-wrap items-center gap-2 lg:justify-end pl-8 lg:pl-0 shrink-0">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 font-mono-num">
                      <Layers className="w-3.5 h-3.5 text-slate-400" />
                      {totalFloorEntries} ชั้น
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 font-mono-num">
                      <Network className="w-3.5 h-3.5 text-slate-400" />
                      {deptCount} แผนก
                    </span>

                    {(eq.generators > 0 ||
                      eq.extinguishers > 0 ||
                      eq.firePumps > 0) && (
                      <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 pl-1">
                        {eq.generators > 0 && (
                          <span
                            className="inline-flex items-center gap-0.5 font-mono-num"
                            title="เครื่องกำเนิดไฟฟ้า"
                          >
                            <Fuel className="w-3 h-3" />
                            {eq.generators}
                          </span>
                        )}
                        {eq.extinguishers > 0 && (
                          <span
                            className="inline-flex items-center gap-0.5 font-mono-num"
                            title="เครื่องดับเพลิง"
                          >
                            <Flame className="w-3 h-3" />
                            {eq.extinguishers}
                          </span>
                        )}
                        {eq.firePumps > 0 && (
                          <span
                            className="inline-flex items-center gap-0.5 font-mono-num"
                            title="Fire Pump"
                          >
                            <Gauge className="w-3 h-3" />
                            {eq.firePumps}
                          </span>
                        )}
                      </div>
                    )}

                    {canManage && (
                      <div className="flex items-center gap-1 pl-1">
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => openEditModal(building)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors disabled:opacity-50"
                          title="แก้ไขข้อมูลอาคาร ชั้น และแผนก"
                          aria-label={`แก้ไข ${building.name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() =>
                            setConfirmDeleteBuildingId(
                              deletingThisBuilding ? null : building.id
                            )
                          }
                          className="p-1.5 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md transition-colors disabled:opacity-50"
                          title="ลบอาคาร"
                          aria-label={`ลบ ${building.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Inline Delete Building Confirmation */}
                {canManage && deletingThisBuilding && (
                  <div className="px-4 py-3 bg-red-50 dark:bg-red-950/30 border-t border-red-200 dark:border-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs text-red-800 dark:text-red-200">
                      ยืนยันลบอาคาร <strong>{building.name}</strong> พร้อมชั้น ({totalFloorEntries}) และแผนกภายในทั้งหมดออกจากทะเบียน?
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteBuildingId(null)}
                        className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={async () => {
                          const ok = await onDeleteBuilding(building.id);
                          if (ok) setConfirmDeleteBuildingId(null);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-md disabled:opacity-50"
                      >
                        ยืนยันลบอาคาร
                      </button>
                    </div>
                  </div>
                )}

                {/* Expanded Floors & Departments */}
                {expanded && (
                  <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-4 space-y-3">
                    {building.floors.length === 0 ? (
                      <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
                        ยังไม่มีข้อมูลชั้นในอาคารนี้
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {building.floors.map((floor) => {
                          const departments = getDepartmentsForFloor(
                            building,
                            floor
                          );
                          const floorKey = `${building.id}:::${floor}`;
                          const confirmingFloorDelete =
                            confirmDeleteFloorKey === floorKey;
                          const deptDraft = newDeptDrafts[floorKey] || '';
                          const isRenamingThisFloor =
                            editingCardFloor?.buildingId === building.id &&
                            editingCardFloor.oldName === floor;

                          return (
                            <div
                              key={floorKey}
                              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                {isRenamingThisFloor ? (
                                  <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                                    <input
                                      type="text"
                                      list="surin-floor-presets"
                                      autoFocus
                                      value={editingCardFloor.value}
                                      onChange={(e) =>
                                        setEditingCardFloor({
                                          ...editingCardFloor,
                                          value: e.target.value,
                                        })
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          void handleSaveCardFloorRename();
                                        } else if (e.key === 'Escape') {
                                          setEditingCardFloor(null);
                                        }
                                      }}
                                      maxLength={FIELD_LIMITS_BUILDING.floorName}
                                      className="flex-1 min-w-0 max-w-xs px-2.5 py-1 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400/30"
                                    />
                                    <button
                                      type="button"
                                      disabled={
                                        actionBusy ||
                                        !editingCardFloor.value.trim()
                                      }
                                      onClick={() =>
                                        void handleSaveCardFloorRename()
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded btn-accent disabled:opacity-50"
                                    >
                                      <Check className="w-3 h-3" />
                                      บันทึก
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingCardFloor(null)}
                                      className="px-2 py-1 text-[11px] border border-slate-200 dark:border-slate-700 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                                    >
                                      ยกเลิก
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                      {floor}
                                    </span>
                                    <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                                      {departments.length} แผนก
                                    </span>
                                  </div>
                                )}

                                {canManage && !isRenamingThisFloor && (
                                  <div className="flex items-center gap-1.5">
                                    {confirmingFloorDelete ? (
                                      <>
                                        <span className="text-[11px] text-red-700 dark:text-red-300">
                                          ลบชั้นนี้?
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setConfirmDeleteFloorKey(null)
                                          }
                                          className="px-2 py-0.5 text-[11px] border border-slate-200 dark:border-slate-700 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                                        >
                                          ยกเลิก
                                        </button>
                                        <button
                                          type="button"
                                          disabled={actionBusy}
                                          onClick={async () => {
                                            const ok = await onRemoveFloor(
                                              building.id,
                                              floor
                                            );
                                            if (ok) {
                                              setConfirmDeleteFloorKey(null);
                                            }
                                          }}
                                          className="px-2 py-0.5 text-[11px] font-medium bg-red-600 hover:bg-red-700 text-white rounded disabled:opacity-50"
                                        >
                                          ลบ
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          disabled={actionBusy}
                                          onClick={() => {
                                            setConfirmDeleteFloorKey(null);
                                            setEditingCardFloor({
                                              buildingId: building.id,
                                              oldName: floor,
                                              value: floor,
                                            });
                                          }}
                                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors disabled:opacity-50"
                                        >
                                          <Pencil className="w-3 h-3" />
                                          แก้ไขชั้น
                                        </button>
                                        <button
                                          type="button"
                                          disabled={actionBusy}
                                          onClick={() =>
                                            setConfirmDeleteFloorKey(floorKey)
                                          }
                                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded transition-colors disabled:opacity-50"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                          ลบชั้น
                                        </button>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Department chips */}
                              <div className="flex flex-wrap gap-1.5">
                                {departments.length === 0 ? (
                                  <span className="text-xs text-slate-400 dark:text-slate-500 italic">
                                    ยังไม่ได้ระบุแผนกในชั้นนี้
                                  </span>
                                ) : (
                                  departments.map((dept) => {
                                    const isRenamingThisDept =
                                      editingCardDept?.buildingId ===
                                        building.id &&
                                      editingCardDept.floor === floor &&
                                      editingCardDept.oldName === dept;

                                    if (isRenamingThisDept) {
                                      return (
                                        <div
                                          key={dept}
                                          className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-md border border-slate-300 dark:border-slate-600"
                                        >
                                          <input
                                            type="text"
                                            list="surin-department-presets"
                                            autoFocus
                                            value={editingCardDept.value}
                                            onChange={(e) =>
                                              setEditingCardDept({
                                                ...editingCardDept,
                                                value: e.target.value,
                                              })
                                            }
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') {
                                                e.preventDefault();
                                                void handleSaveCardDeptRename();
                                              } else if (e.key === 'Escape') {
                                                setEditingCardDept(null);
                                              }
                                            }}
                                            maxLength={
                                              FIELD_LIMITS_BUILDING.departmentName
                                            }
                                            className="w-44 px-2 py-0.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none"
                                          />
                                          <button
                                            type="button"
                                            disabled={
                                              actionBusy ||
                                              !editingCardDept.value.trim()
                                            }
                                            onClick={() =>
                                              void handleSaveCardDeptRename()
                                            }
                                            className="p-1 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/40 rounded disabled:opacity-50"
                                            title="บันทึกชื่อแผนก"
                                          >
                                            <Check className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setEditingCardDept(null)
                                            }
                                            className="p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
                                            title="ยกเลิก"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      );
                                    }

                                    return (
                                      <span
                                        key={dept}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-md"
                                      >
                                        <span>{dept}</span>
                                        {canManage && (
                                          <span className="inline-flex items-center gap-0.5 ml-0.5">
                                            <button
                                              type="button"
                                              disabled={actionBusy}
                                              onClick={() =>
                                                setEditingCardDept({
                                                  buildingId: building.id,
                                                  floor,
                                                  oldName: dept,
                                                  value: dept,
                                                })
                                              }
                                              className="text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors disabled:opacity-50"
                                              title={`แก้ไขแผนก ${dept}`}
                                              aria-label={`แก้ไขแผนก ${dept}`}
                                            >
                                              <Pencil className="w-3 h-3" />
                                            </button>
                                            <button
                                              type="button"
                                              disabled={actionBusy}
                                              onClick={() =>
                                                void onRemoveDepartment(
                                                  building.id,
                                                  floor,
                                                  dept
                                                )
                                              }
                                              className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors disabled:opacity-50"
                                              title={`ลบแผนก ${dept}`}
                                              aria-label={`ลบแผนก ${dept}`}
                                            >
                                              <X className="w-3 h-3" />
                                            </button>
                                          </span>
                                        )}
                                      </span>
                                    );
                                  })
                                )}
                              </div>

                              {/* Admin inline Add Department */}
                              {canManage && (
                                <div className="flex items-center gap-2 pt-1">
                                  <input
                                    type="text"
                                    list="surin-department-presets"
                                    value={deptDraft}
                                    onChange={(e) =>
                                      setNewDeptDrafts((prev) => ({
                                        ...prev,
                                        [floorKey]: e.target.value,
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        void handleAddDeptSubmit(
                                          building.id,
                                          floor
                                        );
                                      }
                                    }}
                                    maxLength={
                                      FIELD_LIMITS_BUILDING.departmentName
                                    }
                                    placeholder="เพิ่มแผนก / หน่วยงานในชั้นนี้..."
                                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/30"
                                  />
                                  <button
                                    type="button"
                                    disabled={actionBusy || !deptDraft.trim()}
                                    onClick={() =>
                                      void handleAddDeptSubmit(
                                        building.id,
                                        floor
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                                  >
                                    <Plus className="w-3 h-3" />
                                    เพิ่มแผนก
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Admin inline Add Floor */}
                    {canManage && (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                        <input
                          type="text"
                          list="surin-floor-presets"
                          value={newFloorDrafts[building.id] || ''}
                          onChange={(e) =>
                            setNewFloorDrafts((prev) => ({
                              ...prev,
                              [building.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleAddFloorSubmit(building.id);
                            }
                          }}
                          maxLength={FIELD_LIMITS_BUILDING.floorName}
                          placeholder="เพิ่มชั้นใหม่ เช่น ชั้น 6, ชั้นใต้ดิน, ชั้นดาดฟ้า..."
                          className="flex-1 min-w-0 px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/30"
                        />
                        <button
                          type="button"
                          disabled={
                            actionBusy ||
                            !(newFloorDrafts[building.id] || '').trim()
                          }
                          onClick={() => void handleAddFloorSubmit(building.id)}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg btn-accent transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          เพิ่มชั้นในอาคารนี้
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Shared Datalists for Preset Suggestions */}
      <datalist id="surin-floor-presets">
        {BUILDING_FLOOR_PRESETS.map((fl) => (
          <option key={fl} value={fl} />
        ))}
      </datalist>
      <datalist id="surin-department-presets">
        {DEPARTMENT_PRESETS.map((dept) => (
          <option key={dept} value={dept} />
        ))}
      </datalist>

      {/* Add / Edit Building Modal (with full Floor & Department editor) */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/50" onClick={closeModal} />
          <div className="relative z-10 w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {modalMode === 'edit' ? 'แก้ไขข้อมูลอาคาร ชั้น และแผนก' : 'เพิ่มอาคารใหม่'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitModal}
              className="flex-1 flex flex-col min-h-0"
            >
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {/* Basic Building Info */}
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        ลำดับอาคาร
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        required
                        value={fUnitNumber}
                        onChange={(e) => setFUnitNumber(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400/30"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        รหัสอาคาร
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={FIELD_LIMITS_BUILDING.code}
                        value={fCode}
                        onChange={(e) => setFCode(e.target.value)}
                        placeholder="เช่น BLD-11"
                        className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400/30"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      ชื่ออาคาร
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS_BUILDING.name}
                      value={fName}
                      onChange={(e) => setFName(e.target.value)}
                      placeholder="เช่น อาคารเฉลิมพระเกียรติ"
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400/30"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      ชื่อย่อ (ไม่บังคับ)
                    </label>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS_BUILDING.shortName}
                      value={fShortName}
                      onChange={(e) => setFShortName(e.target.value)}
                      placeholder="เช่น อ.เฉลิมพระเกียรติ"
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400/30"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      หมายเหตุ (ไม่บังคับ)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={FIELD_LIMITS_BUILDING.notes}
                      value={fNotes}
                      onChange={(e) => setFNotes(e.target.value)}
                      placeholder="รายละเอียดการใช้งานหรือระบบวิศวกรรมที่เชื่อมโยง"
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400/30"
                    />
                  </div>
                </div>

                {/* Floors & Departments Editor Section */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        จัดการชั้นและแผนกในอาคาร
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        เพิ่ม ลบ หรือแก้ไขชื่อชั้นและแผนกได้ทันที จากนั้นกด &ldquo;{modalMode === 'edit' ? 'บันทึกการแก้ไข' : 'เพิ่มอาคาร'}&rdquo; ด้านล่าง
                      </p>
                    </div>
                    <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400 shrink-0">
                      {fFloors.length} ชั้น
                    </span>
                  </div>

                  {modalInlineError && (
                    <div className="px-3 py-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg">
                      {modalInlineError}
                    </div>
                  )}

                  {/* Quick Floor Preset Toggle Chips */}
                  <div>
                    <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      เลือกชั้นมาตรฐาน (คลิกเพื่อเพิ่ม/นำออก)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {BUILDING_FLOOR_PRESETS.map((fl) => {
                        const active = fFloors.includes(fl);
                        return (
                          <button
                            key={fl}
                            type="button"
                            onClick={() => togglePresetFloorInModal(fl)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                              active
                                ? 'btn-accent border-transparent'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            {fl}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Add Custom Floor */}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      list="surin-floor-presets"
                      value={modalNewFloor}
                      onChange={(e) => setModalNewFloor(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomFloorInModal();
                        }
                      }}
                      maxLength={FIELD_LIMITS_BUILDING.floorName}
                      placeholder="เพิ่มชื่อชั้นเอง เช่น ชั้นใต้ดิน, ชั้น 11..."
                      className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/30"
                    />
                    <button
                      type="button"
                      disabled={!modalNewFloor.trim()}
                      onClick={addCustomFloorInModal}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      เพิ่มชั้น
                    </button>
                  </div>

                  {/* Floor Rows & Departments */}
                  <div className="space-y-2.5">
                    {fFloors.length === 0 ? (
                      <div className="text-xs text-slate-400 dark:text-slate-500 py-3 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
                        ยังไม่ได้เลือกชั้นในอาคารนี้
                      </div>
                    ) : (
                      fFloors.map((floor) => {
                        const depts = getDepartmentsForFloor(
                          { floorDepartments: fFloorDepts },
                          floor
                        );
                        const isRenamingFloor =
                          modalEditingFloor?.oldName === floor;
                        const deptInputVal = modalNewDeptDrafts[floor] || '';

                        return (
                          <div
                            key={floor}
                            className="bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-lg p-3 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {isRenamingFloor ? (
                                <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                                  <input
                                    type="text"
                                    list="surin-floor-presets"
                                    autoFocus
                                    value={modalEditingFloor.value}
                                    onChange={(e) =>
                                      setModalEditingFloor({
                                        ...modalEditingFloor,
                                        value: e.target.value,
                                      })
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        saveRenameFloorInModal();
                                      } else if (e.key === 'Escape') {
                                        setModalEditingFloor(null);
                                      }
                                    }}
                                    maxLength={FIELD_LIMITS_BUILDING.floorName}
                                    className="flex-1 min-w-0 max-w-[200px] px-2 py-1 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
                                  />
                                  <button
                                    type="button"
                                    onClick={saveRenameFloorInModal}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded btn-accent"
                                  >
                                    <Check className="w-3 h-3" />
                                    ตกลง
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setModalEditingFloor(null)}
                                    className="px-2 py-1 text-[11px] border border-slate-200 dark:border-slate-600 rounded text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900"
                                  >
                                    ยกเลิก
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                    {floor}
                                  </span>
                                  <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                                    {depts.length} แผนก
                                  </span>
                                </div>
                              )}

                              {!isRenamingFloor && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setModalEditingFloor({
                                        oldName: floor,
                                        value: floor,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded transition-colors"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    แก้ไข
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeFloorInModal(floor)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded transition-colors"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    ลบ
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Departments in this floor */}
                            <div className="flex flex-wrap gap-1.5">
                              {depts.length === 0 ? (
                                <span className="text-[11px] text-slate-400 dark:text-slate-500 italic">
                                  ยังไม่มีแผนกในชั้นนี้
                                </span>
                              ) : (
                                depts.map((dept) => {
                                  const isEditingThisDept =
                                    modalEditingDept?.floor === floor &&
                                    modalEditingDept.oldName === dept;

                                  if (isEditingThisDept) {
                                    return (
                                      <div
                                        key={dept}
                                        className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded border border-slate-300 dark:border-slate-600"
                                      >
                                        <input
                                          type="text"
                                          list="surin-department-presets"
                                          autoFocus
                                          value={modalEditingDept.value}
                                          onChange={(e) =>
                                            setModalEditingDept({
                                              ...modalEditingDept,
                                              value: e.target.value,
                                            })
                                          }
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              e.preventDefault();
                                              saveRenameDepartmentInModal();
                                            } else if (e.key === 'Escape') {
                                              setModalEditingDept(null);
                                            }
                                          }}
                                          maxLength={
                                            FIELD_LIMITS_BUILDING.departmentName
                                          }
                                          className="w-40 px-2 py-0.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none"
                                        />
                                        <button
                                          type="button"
                                          onClick={saveRenameDepartmentInModal}
                                          className="p-0.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded"
                                          title="ตกลง"
                                        >
                                          <Check className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setModalEditingDept(null)
                                          }
                                          className="p-0.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                                          title="ยกเลิก"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    );
                                  }

                                  return (
                                    <span
                                      key={dept}
                                      className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-md"
                                    >
                                      <span>{dept}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setModalEditingDept({
                                            floor,
                                            oldName: dept,
                                            value: dept,
                                          })
                                        }
                                        className="text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                                        title={`แก้ไขแผนก ${dept}`}
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          removeDepartmentInModal(floor, dept)
                                        }
                                        className="text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                                        title={`ลบแผนก ${dept}`}
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </span>
                                  );
                                })
                              )}
                            </div>

                            {/* Inline Add Department inside Modal */}
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <input
                                type="text"
                                list="surin-department-presets"
                                value={deptInputVal}
                                onChange={(e) =>
                                  setModalNewDeptDrafts((prev) => ({
                                    ...prev,
                                    [floor]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addDepartmentInModal(floor);
                                  }
                                }}
                                maxLength={FIELD_LIMITS_BUILDING.departmentName}
                                placeholder={`เพิ่มแผนกใน${floor}...`}
                                className="flex-1 min-w-0 px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={!deptInputVal.trim()}
                                onClick={() => addDepartmentInModal(floor)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50"
                              >
                                <Plus className="w-3 h-3" />
                                เพิ่มแผนก
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Sticky Footer Buttons */}
              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={actionBusy || !fName.trim() || !fCode.trim()}
                  className="px-4 py-2 text-xs font-semibold rounded-lg btn-accent transition-colors disabled:opacity-50"
                >
                  {modalMode === 'edit' ? 'บันทึกการแก้ไข' : 'เพิ่มอาคาร'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
