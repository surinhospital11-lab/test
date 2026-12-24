import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { INITIAL_SURIN_BUILDINGS } from '../data/buildings';
import { RolePermissions } from '../data/roles';
import { HOSPITAL_ID } from '../data/surinGenerators';
import {
  BuildingRecord,
  FIELD_LIMITS_BUILDING,
  makeFloorDepartmentKey,
  normalizeBuildingFloors,
  normalizeFloorDepartments,
  parseFloorDepartmentKey,
} from '../types/building';
import { clampNumber, sanitizeText } from '../types/generator';
import { compareByUnitAndCode } from '../utils/naturalSort';

export interface BuildingFormPayload {
  unitNumber: number;
  code: string;
  name: string;
  shortName: string;
  floors?: string[];
  floorDepartments?: string[];
  notes: string;
}

interface UseBuildingSystemParams {
  user: User | null;
  authReady: boolean;
  staffReady: boolean;
  isSuspended: boolean;
  permissions: RolePermissions;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function useBuildingSystem({
  user,
  authReady,
  staffReady,
  isSuspended,
  permissions,
  showToast,
}: UseBuildingSystemParams) {
  const [cloudBuildings, setCloudBuildings] = useState<BuildingRecord[]>([]);
  const [hasLoadedCloud, setHasLoadedCloud] = useState(false);
  const [localBuildings, setLocalBuildings] = useState<BuildingRecord[]>(
    INITIAL_SURIN_BUILDINGS
  );
  const [actionBusy, setActionBusy] = useState(false);

  const isCloudConnected = Boolean(user && staffReady && !isSuspended);

  useEffect(() => {
    if (!authReady || !user || !staffReady || isSuspended) {
      setCloudBuildings([]);
      setHasLoadedCloud(false);
      return;
    }

    const colPath = 'buildings';
    const buildingsQuery = query(
      collection(db, colPath),
      where('hospitalId', '==', HOSPITAL_ID),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      buildingsQuery,
      (snapshot) => {
        const rows = snapshot.docs
          .map((d) => d.data() as BuildingRecord)
          .sort(compareByUnitAndCode);
        setCloudBuildings(rows);
        setHasLoadedCloud(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, colPath);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [authReady, user, staffReady, isSuspended]);

  const needsCloudSeed =
    isCloudConnected && hasLoadedCloud && cloudBuildings.length === 0;

  const buildings = useMemo(() => {
    if (isCloudConnected && cloudBuildings.length > 0) {
      return [...cloudBuildings].sort(compareByUnitAndCode);
    }
    return [...localBuildings].sort(compareByUnitAndCode);
  }, [isCloudConnected, cloudBuildings, localBuildings]);

  const canManage = permissions.canManageEquipment || permissions.canManageUsers;

  const seedInitialBuildings = useCallback(async () => {
    if (!user || !staffReady || !permissions.canSeedDatabase) {
      showToast(
        'error',
        'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่นำเข้าทะเบียนอาคารตั้งต้นได้'
      );
      return false;
    }

    setActionBusy(true);
    try {
      const batch = writeBatch(db);
      for (const b of INITIAL_SURIN_BUILDINGS) {
        const floors = normalizeBuildingFloors(b.floors);
        const floorDepartments = normalizeFloorDepartments(
          b.floorDepartments,
          floors
        );
        batch.set(doc(db, 'buildings', b.id), {
          id: b.id,
          hospitalId: HOSPITAL_ID,
          unitNumber: Math.round(clampNumber(b.unitNumber, 1, 1000)),
          code: sanitizeText(b.code, FIELD_LIMITS_BUILDING.code),
          name: sanitizeText(b.name, FIELD_LIMITS_BUILDING.name),
          shortName: sanitizeText(b.shortName, FIELD_LIMITS_BUILDING.shortName),
          floors,
          floorDepartments,
          notes: sanitizeText(b.notes, FIELD_LIMITS_BUILDING.notes),
          updatedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast(
        'success',
        `นำเข้าทะเบียนอาคารตั้งต้น รพ.สุรินทร์ ${INITIAL_SURIN_BUILDINGS.length} อาคารเรียบร้อยแล้ว`
      );
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'buildings');
      return false;
    } finally {
      setActionBusy(false);
    }
  }, [user, staffReady, permissions.canSeedDatabase, showToast]);

  const addBuilding = useCallback(
    async (payload: BuildingFormPayload) => {
      if (!canManage) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่เพิ่มอาคารได้');
        return false;
      }

      const safeUnit = Math.round(clampNumber(payload.unitNumber, 1, 1000));
      const cleanCode = sanitizeText(
        payload.code || `BLD-${String(safeUnit).padStart(2, '0')}`,
        FIELD_LIMITS_BUILDING.code
      );
      const cleanName = sanitizeText(payload.name, FIELD_LIMITS_BUILDING.name);
      const cleanShortName = sanitizeText(
        payload.shortName || cleanName,
        FIELD_LIMITS_BUILDING.shortName
      );
      const cleanNotes = sanitizeText(
        payload.notes || '',
        FIELD_LIMITS_BUILDING.notes
      );

      if (!cleanCode || !cleanName) {
        showToast('error', 'กรุณาระบุรหัสอาคารและชื่ออาคาร');
        return false;
      }

      const floors = normalizeBuildingFloors(payload.floors || []);
      const floorDepartments = normalizeFloorDepartments(
        payload.floorDepartments || [],
        floors
      );
      const baseId = `bld-${String(safeUnit).padStart(2, '0')}`;
      const idExists = buildings.some((b) => b.id === baseId);
      const id = idExists
        ? `${baseId}-${Math.random().toString(36).slice(2, 6)}`
        : baseId;

      const record: BuildingRecord = {
        id,
        hospitalId: HOSPITAL_ID,
        unitNumber: safeUnit,
        code: cleanCode,
        name: cleanName,
        shortName: cleanShortName,
        floors,
        floorDepartments,
        notes: cleanNotes,
        updatedByUid: user?.uid || 'local-preview',
      };

      if (isCloudConnected && user) {
        setActionBusy(true);
        try {
          await setDoc(doc(db, 'buildings', id), {
            ...record,
            updatedByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          showToast('success', `เพิ่มอาคาร ${record.name} (${record.code}) เรียบร้อยแล้ว`);
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `buildings/${id}`);
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalBuildings((prev) => [...prev, record].sort(compareByUnitAndCode));
      showToast('success', `เพิ่มอาคาร ${record.name} ในโหมดตัวอย่างแล้ว`);
      return true;
    },
    [canManage, buildings, isCloudConnected, user, showToast]
  );

  const persistBuildingArrays = useCallback(
    async (
      target: BuildingRecord,
      nextFloors: string[],
      nextFloorDepartments: string[],
      successMessage: string
    ) => {
      if (!canManage) {
        showToast(
          'error',
          'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่แก้ไขทะเบียนอาคารได้'
        );
        return false;
      }

      const floors = normalizeBuildingFloors(nextFloors);
      const floorDepartments = normalizeFloorDepartments(
        nextFloorDepartments,
        floors
      );

      if (
        isCloudConnected &&
        user &&
        cloudBuildings.some((b) => b.id === target.id)
      ) {
        setActionBusy(true);
        try {
          await updateDoc(doc(db, 'buildings', target.id), {
            floors,
            floorDepartments,
            updatedByUid: user.uid,
            updatedAt: serverTimestamp(),
          });
          showToast('success', successMessage);
          return true;
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.UPDATE,
            `buildings/${target.id}`
          );
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalBuildings((prev) =>
        prev.map((b) =>
          b.id === target.id ? { ...b, floors, floorDepartments } : b
        )
      );
      showToast('success', successMessage);
      return true;
    },
    [canManage, isCloudConnected, user, cloudBuildings, showToast]
  );

  const updateBuilding = useCallback(
    async (buildingId: string, payload: BuildingFormPayload) => {
      if (!canManage) {
        showToast(
          'error',
          'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่แก้ไขทะเบียนอาคารได้'
        );
        return false;
      }

      const target = buildings.find((b) => b.id === buildingId);
      if (!target) return false;

      const safeUnit = Math.round(clampNumber(payload.unitNumber, 1, 1000));
      const cleanCode = sanitizeText(
        payload.code || target.code,
        FIELD_LIMITS_BUILDING.code
      );
      const cleanName = sanitizeText(
        payload.name || target.name,
        FIELD_LIMITS_BUILDING.name
      );
      const cleanShortName = sanitizeText(
        payload.shortName || cleanName,
        FIELD_LIMITS_BUILDING.shortName
      );
      const cleanNotes = sanitizeText(
        payload.notes ?? target.notes,
        FIELD_LIMITS_BUILDING.notes
      );

      if (!cleanCode || !cleanName) {
        showToast('error', 'กรุณาระบุรหัสอาคารและชื่ออาคาร');
        return false;
      }

      const nextFloors = payload.floors
        ? normalizeBuildingFloors(payload.floors)
        : target.floors;
      const sourceFloorDepts =
        payload.floorDepartments !== undefined
          ? payload.floorDepartments
          : target.floorDepartments;
      const nextFloorDepts = normalizeFloorDepartments(
        sourceFloorDepts,
        nextFloors
      );

      const updates = {
        unitNumber: safeUnit,
        code: cleanCode,
        name: cleanName,
        shortName: cleanShortName,
        floors: nextFloors,
        floorDepartments: nextFloorDepts,
        notes: cleanNotes,
      };

      if (
        isCloudConnected &&
        user &&
        cloudBuildings.some((b) => b.id === buildingId)
      ) {
        setActionBusy(true);
        try {
          await updateDoc(doc(db, 'buildings', buildingId), {
            ...updates,
            updatedByUid: user.uid,
            updatedAt: serverTimestamp(),
          });
          showToast('success', `อัปเดตข้อมูล ${updates.name} เรียบร้อยแล้ว`);
          return true;
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.UPDATE,
            `buildings/${buildingId}`
          );
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalBuildings((prev) =>
        prev
          .map((b) => (b.id === buildingId ? { ...b, ...updates } : b))
          .sort(compareByUnitAndCode)
      );
      showToast('success', `อัปเดตข้อมูล ${updates.name} ชั่วคราวแล้ว`);
      return true;
    },
    [canManage, buildings, isCloudConnected, user, cloudBuildings, showToast]
  );

  const deleteBuilding = useCallback(
    async (buildingId: string) => {
      if (!canManage) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ลบอาคารได้');
        return false;
      }

      const target = buildings.find((b) => b.id === buildingId);
      if (!target) return false;

      if (
        isCloudConnected &&
        user &&
        cloudBuildings.some((b) => b.id === buildingId)
      ) {
        setActionBusy(true);
        try {
          await deleteDoc(doc(db, 'buildings', buildingId));
          showToast('success', `ลบอาคาร ${target.name} ออกจากทะเบียนเรียบร้อยแล้ว`);
          return true;
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.DELETE,
            `buildings/${buildingId}`
          );
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalBuildings((prev) => prev.filter((b) => b.id !== buildingId));
      showToast('success', `ลบอาคาร ${target.name} ออกจากทะเบียนชั่วคราวแล้ว`);
      return true;
    },
    [canManage, buildings, isCloudConnected, user, cloudBuildings, showToast]
  );

  const addFloor = useCallback(
    async (buildingId: string, floorName: string) => {
      const target = buildings.find((b) => b.id === buildingId);
      if (!target) return false;

      const cleanFloor = sanitizeText(
        floorName.replace(/:::/g, '-'),
        FIELD_LIMITS_BUILDING.floorName
      );
      if (!cleanFloor) {
        showToast('error', 'กรุณาระบุชื่อชั้น');
        return false;
      }
      if (target.floors.includes(cleanFloor)) {
        showToast('info', `มี "${cleanFloor}" อยู่ใน${target.name} แล้ว`);
        return false;
      }
      if (target.floors.length >= FIELD_LIMITS_BUILDING.maxFloors) {
        showToast(
          'error',
          `เพิ่มชั้นได้สูงสุด ${FIELD_LIMITS_BUILDING.maxFloors} ชั้นต่ออาคาร`
        );
        return false;
      }

      return persistBuildingArrays(
        target,
        [...target.floors, cleanFloor],
        target.floorDepartments,
        `เพิ่ม "${cleanFloor}" ใน${target.name} เรียบร้อยแล้ว`
      );
    },
    [buildings, persistBuildingArrays, showToast]
  );

  const removeFloor = useCallback(
    async (buildingId: string, floorName: string) => {
      const target = buildings.find((b) => b.id === buildingId);
      if (!target) return false;

      const nextFloors = target.floors.filter((f) => f !== floorName);
      const nextFloorDepts = target.floorDepartments.filter((entry) => {
        const parsed = parseFloorDepartmentKey(entry);
        return parsed ? parsed.floor !== floorName : false;
      });

      return persistBuildingArrays(
        target,
        nextFloors,
        nextFloorDepts,
        `ลบ "${floorName}" ออกจาก${target.name} เรียบร้อยแล้ว`
      );
    },
    [buildings, persistBuildingArrays]
  );

  const addDepartment = useCallback(
    async (buildingId: string, floorName: string, departmentName: string) => {
      const target = buildings.find((b) => b.id === buildingId);
      if (!target) return false;

      const cleanDept = sanitizeText(
        departmentName.replace(/:::/g, '-'),
        FIELD_LIMITS_BUILDING.departmentName
      );
      if (!cleanDept) {
        showToast('error', 'กรุณาระบุชื่อแผนก');
        return false;
      }
      if (!target.floors.includes(floorName)) {
        showToast('error', 'ไม่พบชั้นที่เลือกในอาคารนี้');
        return false;
      }

      const key = makeFloorDepartmentKey(floorName, cleanDept);
      if (!key) return false;
      if (target.floorDepartments.includes(key)) {
        showToast('info', `มีแผนก "${cleanDept}" ใน${floorName} แล้ว`);
        return false;
      }
      if (
        target.floorDepartments.length >=
        FIELD_LIMITS_BUILDING.maxFloorDepartments
      ) {
        showToast(
          'error',
          `เพิ่มแผนกได้สูงสุด ${FIELD_LIMITS_BUILDING.maxFloorDepartments} รายการต่ออาคาร`
        );
        return false;
      }

      return persistBuildingArrays(
        target,
        target.floors,
        [...target.floorDepartments, key],
        `เพิ่มแผนก "${cleanDept}" ที่${floorName} (${target.shortName || target.name}) แล้ว`
      );
    },
    [buildings, persistBuildingArrays, showToast]
  );

  const removeDepartment = useCallback(
    async (buildingId: string, floorName: string, departmentName: string) => {
      const target = buildings.find((b) => b.id === buildingId);
      if (!target) return false;

      const key = makeFloorDepartmentKey(floorName, departmentName);
      const nextFloorDepts = target.floorDepartments.filter((e) => e !== key);

      return persistBuildingArrays(
        target,
        target.floors,
        nextFloorDepts,
        `ลบแผนก "${departmentName}" ออกจาก${floorName} เรียบร้อยแล้ว`
      );
    },
    [buildings, persistBuildingArrays]
  );

  const renameFloor = useCallback(
    async (buildingId: string, oldFloorName: string, newFloorName: string) => {
      const target = buildings.find((b) => b.id === buildingId);
      if (!target) return false;

      const cleanNewFloor = sanitizeText(
        newFloorName.replace(/:::/g, '-'),
        FIELD_LIMITS_BUILDING.floorName
      );
      if (!cleanNewFloor) {
        showToast('error', 'กรุณาระบุชื่อชั้น');
        return false;
      }
      if (cleanNewFloor === oldFloorName) {
        return true;
      }
      if (target.floors.includes(cleanNewFloor)) {
        showToast('info', `มี "${cleanNewFloor}" อยู่ใน${target.name} แล้ว`);
        return false;
      }

      const nextFloors = target.floors.map((f) =>
        f === oldFloorName ? cleanNewFloor : f
      );
      const nextFloorDepts = target.floorDepartments.map((entry) => {
        const parsed = parseFloorDepartmentKey(entry);
        if (parsed && parsed.floor === oldFloorName) {
          return makeFloorDepartmentKey(cleanNewFloor, parsed.department);
        }
        return entry;
      });

      return persistBuildingArrays(
        target,
        nextFloors,
        nextFloorDepts,
        `แก้ไขชื่อชั้น "${oldFloorName}" เป็น "${cleanNewFloor}" เรียบร้อยแล้ว`
      );
    },
    [buildings, persistBuildingArrays, showToast]
  );

  const renameDepartment = useCallback(
    async (
      buildingId: string,
      floorName: string,
      oldDepartmentName: string,
      newDepartmentName: string
    ) => {
      const target = buildings.find((b) => b.id === buildingId);
      if (!target) return false;

      const cleanNewDept = sanitizeText(
        newDepartmentName.replace(/:::/g, '-'),
        FIELD_LIMITS_BUILDING.departmentName
      );
      if (!cleanNewDept) {
        showToast('error', 'กรุณาระบุชื่อแผนก');
        return false;
      }
      if (cleanNewDept === oldDepartmentName) {
        return true;
      }

      const oldKey = makeFloorDepartmentKey(floorName, oldDepartmentName);
      const newKey = makeFloorDepartmentKey(floorName, cleanNewDept);
      if (!newKey) return false;
      if (target.floorDepartments.includes(newKey)) {
        showToast('info', `มีแผนก "${cleanNewDept}" ใน${floorName} แล้ว`);
        return false;
      }

      const nextFloorDepts = target.floorDepartments.map((entry) =>
        entry === oldKey ? newKey : entry
      );

      return persistBuildingArrays(
        target,
        target.floors,
        nextFloorDepts,
        `แก้ไขชื่อแผนก "${oldDepartmentName}" เป็น "${cleanNewDept}" เรียบร้อยแล้ว`
      );
    },
    [buildings, persistBuildingArrays, showToast]
  );

  return {
    buildings,
    needsCloudSeed,
    actionBusy,
    canManageBuildings: canManage,
    seedInitialBuildings,
    addBuilding,
    updateBuilding,
    deleteBuilding,
    addFloor,
    renameFloor,
    removeFloor,
    addDepartment,
    renameDepartment,
    removeDepartment,
  };
}
