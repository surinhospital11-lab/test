import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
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
import {
  INITIAL_FIRE_PUMP_INSPECTIONS,
  INITIAL_SURIN_FIRE_PUMPS,
} from '../data/firePumps';
import { RolePermissions } from '../data/roles';
import { HOSPITAL_ID } from '../data/surinGenerators';
import {
  FIELD_LIMITS_FIRE_PUMP,
  FirePump,
  FirePumpCheckResult,
  FirePumpInspectionFrequency,
  FirePumpInspectionRecord,
  FirePumpStatus,
  FirePumpTestRunType,
  FirePumpType,
} from '../types/firePump';
import { clampNumber, sanitizeText } from '../types/generator';
import { compareByUnitAndCode } from '../utils/naturalSort';

export interface NewFirePumpPayload {
  unitNumber: number;
  code: string;
  name: string;
  pumpType: FirePumpType;
  building: string;
  flowCapacity: string;
  brand: string;
  serialNumber: string;
  status: FirePumpStatus;
  notes: string;
}

export interface NewFirePumpInspectionPayload {
  pumpId: string;
  inspectorName: string;
  inspectionDate: string;
  inspectionTime: string;
  inspectionFrequency: FirePumpInspectionFrequency;
  testRunType: FirePumpTestRunType;
  systemPressurePsi: number | null;
  dieselFuelPercent: number | null;
  batteryVoltageV: number | null;
  runningHours: number | null;
  controllerAutoCheck: FirePumpCheckResult;
  suctionDischargeValvesCheck: FirePumpCheckResult;
  pressureGaugeReliefCheck: FirePumpCheckResult;
  packingLeakSealCheck: FirePumpCheckResult;
  dieselFuelBatteryCheck: FirePumpCheckResult;
  pumpHouseVentilationCheck: FirePumpCheckResult;
  testRunResultCheck: FirePumpCheckResult;
  pumpStatus: FirePumpStatus;
  overallResult: FirePumpCheckResult;
  issueDetails: string;
  correctiveAction: string;
}

interface UseFirePumpSystemParams {
  user: User | null;
  authReady: boolean;
  staffReady: boolean;
  isSuspended: boolean;
  canAccess: boolean;
  staffDisplayName: string;
  permissions: RolePermissions;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function useFirePumpSystem({
  user,
  authReady,
  staffReady,
  isSuspended,
  canAccess,
  staffDisplayName,
  permissions,
  showToast,
}: UseFirePumpSystemParams) {
  const [cloudPumps, setCloudPumps] = useState<FirePump[]>([]);
  const [cloudInspections, setCloudInspections] = useState<
    FirePumpInspectionRecord[]
  >([]);
  const [hasLoadedCloud, setHasLoadedCloud] = useState(false);

  const [localPumps, setLocalPumps] = useState<FirePump[]>(
    INITIAL_SURIN_FIRE_PUMPS
  );
  const [localInspections, setLocalInspections] = useState<
    FirePumpInspectionRecord[]
  >(INITIAL_FIRE_PUMP_INSPECTIONS);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    if (!authReady || !user || !staffReady || isSuspended || !canAccess) {
      setCloudPumps([]);
      setCloudInspections([]);
      setHasLoadedCloud(false);
      return;
    }

    const pumpsPath = 'firePumps';
    const pumpsQuery = query(
      collection(db, pumpsPath),
      where('hospitalId', '==', HOSPITAL_ID),
      limit(200)
    );
    const unsubPumps = onSnapshot(
      pumpsQuery,
      (snapshot) => {
        const rows = snapshot.docs
          .map((d) => d.data() as FirePump)
          .sort(compareByUnitAndCode);
        setCloudPumps(rows);
        setHasLoadedCloud(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, pumpsPath);
      }
    );

    const inspPath = 'firePumpInspections';
    const inspQuery = query(
      collection(db, inspPath),
      where('hospitalId', '==', HOSPITAL_ID),
      limit(400)
    );
    const unsubInsp = onSnapshot(
      inspQuery,
      (snapshot) => {
        const rows = snapshot.docs
          .map((d) => d.data() as FirePumpInspectionRecord)
          .sort((a, b) =>
            `${b.inspectionDate} ${b.inspectionTime}`.localeCompare(
              `${a.inspectionDate} ${a.inspectionTime}`
            )
          );
        setCloudInspections(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, inspPath);
      }
    );

    return () => {
      unsubPumps();
      unsubInsp();
    };
  }, [authReady, user, staffReady, isSuspended, canAccess]);

  const isCloudConnected = Boolean(user && staffReady && !isSuspended && canAccess);
  const needsCloudSeed =
    isCloudConnected && hasLoadedCloud && cloudPumps.length === 0;

  const firePumps = useMemo(() => {
    if (isCloudConnected && cloudPumps.length > 0) {
      return [...cloudPumps].sort(compareByUnitAndCode);
    }
    return [...localPumps].sort(compareByUnitAndCode);
  }, [isCloudConnected, cloudPumps, localPumps]);

  const inspections = useMemo(() => {
    if (isCloudConnected && cloudPumps.length > 0) {
      return cloudInspections;
    }
    return localInspections;
  }, [isCloudConnected, cloudPumps.length, cloudInspections, localInspections]);

  const seedInitialFirePumps = useCallback(async () => {
    if (!user || !staffReady || !permissions.canSeedDatabase) {
      showToast(
        'error',
        'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่นำเข้าทะเบียน Fire Pump ตั้งต้นได้'
      );
      return false;
    }
    setActionBusy(true);
    try {
      const batch = writeBatch(db);
      for (const fp of INITIAL_SURIN_FIRE_PUMPS) {
        batch.set(doc(db, 'firePumps', fp.id), {
          ...fp,
          updatedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const rec of INITIAL_FIRE_PUMP_INSPECTIONS) {
        batch.set(doc(db, 'firePumpInspections', rec.id), {
          ...rec,
          inspectorUid: user.uid,
          acknowledgedStatus: 'pending',
          acknowledgedBy: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast(
        'success',
        `นำเข้าทะเบียน Fire Pump ตั้งต้น ${INITIAL_SURIN_FIRE_PUMPS.length} เครื่องลงฐานข้อมูลแล้ว`
      );
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'firePumps');
      return false;
    } finally {
      setActionBusy(false);
    }
  }, [user, staffReady, permissions.canSeedDatabase, showToast]);

  const addFirePump = useCallback(
    async (payload: NewFirePumpPayload) => {
      if (!permissions.canManageEquipment) {
        showToast(
          'error',
          'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่เพิ่ม Fire Pump ได้'
        );
        return false;
      }

      const safeUnit = Math.round(clampNumber(payload.unitNumber, 1, 1000));
      const cleanCode = sanitizeText(
        payload.code || `FP-${String(safeUnit).padStart(2, '0')}`,
        FIELD_LIMITS_FIRE_PUMP.code
      );
      const cleanName = sanitizeText(
        payload.name,
        FIELD_LIMITS_FIRE_PUMP.name
      );
      const cleanBuilding = sanitizeText(
        payload.building,
        FIELD_LIMITS_FIRE_PUMP.building
      );
      if (!cleanName || !cleanBuilding) {
        showToast('error', 'กรุณาระบุชื่อเครื่อง Fire Pump และอาคารที่ติดตั้ง');
        return false;
      }

      const baseId = `fp-${String(safeUnit).padStart(2, '0')}`;
      const idExists = firePumps.some((p) => p.id === baseId);
      const id = idExists
        ? `${baseId}-${Math.random().toString(36).slice(2, 6)}`
        : baseId;

      const newPump: FirePump = {
        id,
        hospitalId: HOSPITAL_ID,
        unitNumber: safeUnit,
        code: cleanCode,
        name: cleanName,
        pumpType: payload.pumpType,
        building: cleanBuilding,
        flowCapacity: sanitizeText(
          payload.flowCapacity || '750 GPM @ 110 PSI',
          FIELD_LIMITS_FIRE_PUMP.flowCapacity
        ),
        brand: sanitizeText(
          payload.brand || 'ไม่ระบุ',
          FIELD_LIMITS_FIRE_PUMP.brand
        ),
        serialNumber: sanitizeText(
          payload.serialNumber || '',
          FIELD_LIMITS_FIRE_PUMP.serialNumber
        ),
        status: payload.status,
        lastCheckedAt: '-',
        lastInspectorName: sanitizeText(
          staffDisplayName,
          FIELD_LIMITS_FIRE_PUMP.inspectorName
        ),
        lastResult: 'pending',
        notes: sanitizeText(payload.notes, FIELD_LIMITS_FIRE_PUMP.notes),
        updatedByUid: user?.uid || 'local-preview',
      };

      if (isCloudConnected && user) {
        setActionBusy(true);
        try {
          await setDoc(doc(db, 'firePumps', id), {
            ...newPump,
            updatedByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          showToast(
            'success',
            `เพิ่มเครื่อง ${newPump.code} (${newPump.name}) เรียบร้อยแล้ว`
          );
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `firePumps/${id}`);
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalPumps((prev) =>
        [...prev, newPump].sort((a, b) => a.unitNumber - b.unitNumber)
      );
      showToast('success', `เพิ่มเครื่อง ${newPump.code} ในโหมดตัวอย่างแล้ว`);
      return true;
    },
    [
      permissions.canManageEquipment,
      firePumps,
      staffDisplayName,
      user,
      isCloudConnected,
      showToast,
    ]
  );

  const updateFirePump = useCallback(
    async (pumpId: string, payload: NewFirePumpPayload) => {
      if (!permissions.canManageEquipment) {
        showToast(
          'error',
          'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่แก้ไขทะเบียน Fire Pump ได้'
        );
        return false;
      }

      const target = firePumps.find((p) => p.id === pumpId);
      if (!target) return false;

      const safeUnit = Math.round(clampNumber(payload.unitNumber, 1, 1000));
      const cleanUpdates = {
        unitNumber: safeUnit,
        code: sanitizeText(
          payload.code || target.code,
          FIELD_LIMITS_FIRE_PUMP.code
        ),
        name: sanitizeText(
          payload.name || target.name,
          FIELD_LIMITS_FIRE_PUMP.name
        ),
        pumpType: payload.pumpType,
        building: sanitizeText(
          payload.building || target.building,
          FIELD_LIMITS_FIRE_PUMP.building
        ),
        flowCapacity: sanitizeText(
          payload.flowCapacity || target.flowCapacity,
          FIELD_LIMITS_FIRE_PUMP.flowCapacity
        ),
        brand: sanitizeText(payload.brand, FIELD_LIMITS_FIRE_PUMP.brand),
        serialNumber: sanitizeText(
          payload.serialNumber,
          FIELD_LIMITS_FIRE_PUMP.serialNumber
        ),
        status: payload.status,
        notes: sanitizeText(payload.notes, FIELD_LIMITS_FIRE_PUMP.notes),
      };

      if (
        isCloudConnected &&
        user &&
        cloudPumps.some((p) => p.id === pumpId)
      ) {
        setActionBusy(true);
        try {
          await updateDoc(doc(db, 'firePumps', pumpId), {
            ...cleanUpdates,
            updatedByUid: user.uid,
            updatedAt: serverTimestamp(),
          });
          showToast(
            'success',
            `อัปเดตข้อมูล ${cleanUpdates.code} เรียบร้อยแล้ว`
          );
          return true;
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.UPDATE,
            `firePumps/${pumpId}`
          );
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalPumps((prev) =>
        prev
          .map((p) => (p.id === pumpId ? { ...p, ...cleanUpdates } : p))
          .sort((a, b) => a.unitNumber - b.unitNumber)
      );
      showToast('success', `อัปเดตข้อมูล ${cleanUpdates.code} ชั่วคราวแล้ว`);
      return true;
    },
    [
      permissions.canManageEquipment,
      firePumps,
      isCloudConnected,
      user,
      cloudPumps,
      showToast,
    ]
  );

  const deleteFirePump = useCallback(
    async (pumpId: string, deleteRelatedHistory = false) => {
      if (!permissions.canManageEquipment) {
        showToast(
          'error',
          'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ลบ Fire Pump ได้'
        );
        return false;
      }

      const target = firePumps.find((p) => p.id === pumpId);
      if (!target) return false;

      if (
        isCloudConnected &&
        user &&
        cloudPumps.some((p) => p.id === pumpId)
      ) {
        setActionBusy(true);
        try {
          if (deleteRelatedHistory) {
            const inspSnap = await getDocs(
              query(
                collection(db, 'firePumpInspections'),
                where('hospitalId', '==', HOSPITAL_ID),
                limit(400)
              )
            );
            const matchingIds = inspSnap.docs
              .filter(
                (d) => (d.data() as FirePumpInspectionRecord).pumpId === pumpId
              )
              .map((d) => d.id);

            const CHUNK = 150;
            for (let i = 0; i < matchingIds.length; i += CHUNK) {
              const batch = writeBatch(db);
              for (const rid of matchingIds.slice(i, i + CHUNK)) {
                batch.delete(doc(db, 'firePumpInspections', rid));
              }
              await batch.commit();
            }
          }

          await deleteDoc(doc(db, 'firePumps', pumpId));
          showToast(
            'success',
            deleteRelatedHistory
              ? `ลบ Fire Pump ${target.code} และประวัติการตรวจทั้งหมดเรียบร้อยแล้ว`
              : `ลบ Fire Pump ${target.code} ออกจากทะเบียนเรียบร้อยแล้ว`
          );
          return true;
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.DELETE,
            `firePumps/${pumpId}`
          );
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalPumps((prev) => prev.filter((p) => p.id !== pumpId));
      if (deleteRelatedHistory) {
        setLocalInspections((prev) =>
          prev.filter((r) => r.pumpId !== pumpId)
        );
      }
      showToast('success', `ลบ ${target.code} ออกจากทะเบียนชั่วคราวแล้ว`);
      return true;
    },
    [
      permissions.canManageEquipment,
      firePumps,
      isCloudConnected,
      user,
      cloudPumps,
      showToast,
    ]
  );

  const submitFirePumpInspection = useCallback(
    async (payload: NewFirePumpInspectionPayload) => {
      if (!permissions.canInspect) {
        showToast('error', 'บัญชีของคุณไม่มีสิทธิ์บันทึกการตรวจเช็ก Fire Pump');
        return false;
      }

      const target = firePumps.find((p) => p.id === payload.pumpId);
      if (!target) {
        showToast('error', 'ไม่พบข้อมูล Fire Pump ที่เลือก');
        return false;
      }

      const id = `fp-insp-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}`;
      const checkedDisplay = `${Number(
        payload.inspectionDate.slice(8, 10)
      )}/${Number(
        payload.inspectionDate.slice(5, 7)
      )}/${payload.inspectionDate.slice(0, 4)}, ${payload.inspectionTime}:00`;

      const recordBase: FirePumpInspectionRecord = {
        id,
        hospitalId: HOSPITAL_ID,
        pumpId: target.id,
        pumpCode: sanitizeText(target.code, FIELD_LIMITS_FIRE_PUMP.code),
        pumpName: sanitizeText(target.name, FIELD_LIMITS_FIRE_PUMP.name),
        pumpType: target.pumpType,
        building: sanitizeText(
          target.building,
          FIELD_LIMITS_FIRE_PUMP.building
        ),
        inspectorName: sanitizeText(
          payload.inspectorName || staffDisplayName,
          FIELD_LIMITS_FIRE_PUMP.inspectorName
        ),
        inspectorUid: user?.uid || 'local-preview',
        inspectionDate: payload.inspectionDate,
        inspectionTime: payload.inspectionTime,
        inspectionFrequency: payload.inspectionFrequency,
        testRunType: payload.testRunType,
        systemPressurePsi:
          payload.systemPressurePsi !== null &&
          Number.isFinite(payload.systemPressurePsi)
            ? clampNumber(payload.systemPressurePsi, 0, 1000)
            : null,
        dieselFuelPercent:
          payload.dieselFuelPercent !== null &&
          Number.isFinite(payload.dieselFuelPercent)
            ? clampNumber(payload.dieselFuelPercent, 0, 100)
            : null,
        batteryVoltageV:
          payload.batteryVoltageV !== null &&
          Number.isFinite(payload.batteryVoltageV)
            ? clampNumber(payload.batteryVoltageV, 0, 60)
            : null,
        runningHours:
          payload.runningHours !== null && Number.isFinite(payload.runningHours)
            ? clampNumber(payload.runningHours, 0, 500000)
            : null,
        controllerAutoCheck: payload.controllerAutoCheck,
        suctionDischargeValvesCheck: payload.suctionDischargeValvesCheck,
        pressureGaugeReliefCheck: payload.pressureGaugeReliefCheck,
        packingLeakSealCheck: payload.packingLeakSealCheck,
        dieselFuelBatteryCheck: payload.dieselFuelBatteryCheck,
        pumpHouseVentilationCheck: payload.pumpHouseVentilationCheck,
        testRunResultCheck: payload.testRunResultCheck,
        pumpStatus: payload.pumpStatus,
        overallResult: payload.overallResult,
        issueDetails: sanitizeText(
          payload.issueDetails,
          FIELD_LIMITS_FIRE_PUMP.issueDetails
        ),
        correctiveAction: sanitizeText(
          payload.correctiveAction,
          FIELD_LIMITS_FIRE_PUMP.correctiveAction
        ),
        acknowledgedBy: '',
        acknowledgedStatus: 'pending',
      };

      if (isCloudConnected && cloudPumps.length > 0 && user) {
        setActionBusy(true);
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'firePumpInspections', id), {
            ...recordBase,
            inspectorUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'firePumps', target.id), {
            status: payload.pumpStatus,
            lastCheckedAt: sanitizeText(
              checkedDisplay,
              FIELD_LIMITS_FIRE_PUMP.lastCheckedAt
            ),
            lastInspectorName: recordBase.inspectorName,
            lastResult: payload.overallResult,
            notes: sanitizeText(
              payload.issueDetails ||
                (recordBase.systemPressurePsi !== null
                  ? `แรงดันเมน ${recordBase.systemPressurePsi} PSI · ตรวจเช็กปกติ`
                  : target.notes || 'ตรวจเช็กปกติตามรอบ'),
              FIELD_LIMITS_FIRE_PUMP.notes
            ),
            updatedByUid: user.uid,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          showToast(
            'success',
            `บันทึกผลตรวจ Fire Pump ${target.code} (${target.name}) แล้ว`
          );
          return true;
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.WRITE,
            `firePumpInspections/${id}`
          );
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalInspections((prev) => [recordBase, ...prev]);
      setLocalPumps((prev) =>
        prev.map((p) =>
          p.id === target.id
            ? {
                ...p,
                status: payload.pumpStatus,
                lastCheckedAt: checkedDisplay,
                lastInspectorName: recordBase.inspectorName,
                lastResult: payload.overallResult,
                notes: recordBase.issueDetails || p.notes,
              }
            : p
        )
      );
      showToast('success', `บันทึกผลตรวจ ${target.code} ในโหมดตัวอย่างแล้ว`);
      return true;
    },
    [
      permissions.canInspect,
      firePumps,
      staffDisplayName,
      user,
      isCloudConnected,
      cloudPumps.length,
      showToast,
    ]
  );

  const acknowledgeFirePumpInspection = useCallback(
    async (inspectionId: string, supervisorName: string) => {
      if (!permissions.canAcknowledge) {
        showToast(
          'error',
          'เฉพาะหัวหน้างานหรือผู้ดูแลระบบเท่านั้นที่ลงชื่อรับทราบผลได้'
        );
        return false;
      }

      const safeName = sanitizeText(
        supervisorName ||
          staffDisplayName ||
          'หัวหน้ากลุ่มงานโครงสร้างพื้นฐานฯ',
        FIELD_LIMITS_FIRE_PUMP.acknowledgedBy
      );

      if (isCloudConnected && cloudPumps.length > 0 && user) {
        setActionBusy(true);
        try {
          await updateDoc(doc(db, 'firePumpInspections', inspectionId), {
            acknowledgedBy: safeName,
            acknowledgedStatus: 'acknowledged',
            updatedAt: serverTimestamp(),
          });
          showToast('success', 'ลงชื่อรับทราบผลตรวจ Fire Pump แล้ว');
          return true;
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.UPDATE,
            `firePumpInspections/${inspectionId}`
          );
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalInspections((prev) =>
        prev.map((r) =>
          r.id === inspectionId
            ? { ...r, acknowledgedBy: safeName, acknowledgedStatus: 'acknowledged' }
            : r
        )
      );
      showToast('success', 'บันทึกการรับทราบผลชั่วคราวแล้ว');
      return true;
    },
    [
      permissions.canAcknowledge,
      staffDisplayName,
      isCloudConnected,
      cloudPumps.length,
      user,
      showToast,
    ]
  );

  const deleteFirePumpInspection = useCallback(
    async (inspectionId: string) => {
      if (!permissions.canDeleteInspections) {
        showToast(
          'error',
          'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ลบรายการตรวจเช็กได้'
        );
        return false;
      }

      if (
        isCloudConnected &&
        user &&
        cloudInspections.some((r) => r.id === inspectionId)
      ) {
        setActionBusy(true);
        try {
          await deleteDoc(doc(db, 'firePumpInspections', inspectionId));
          showToast('success', 'ลบรายการตรวจเช็ก Fire Pump เรียบร้อยแล้ว');
          return true;
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.DELETE,
            `firePumpInspections/${inspectionId}`
          );
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalInspections((prev) => prev.filter((r) => r.id !== inspectionId));
      showToast('success', 'ลบรายการตรวจเช็ก Fire Pump ในโหมดตัวอย่างแล้ว');
      return true;
    },
    [
      permissions.canDeleteInspections,
      isCloudConnected,
      user,
      cloudInspections,
      showToast,
    ]
  );

  return {
    firePumps,
    inspections,
    needsCloudSeed,
    actionBusy,
    seedInitialFirePumps,
    addFirePump,
    updateFirePump,
    deleteFirePump,
    submitFirePumpInspection,
    acknowledgeFirePumpInspection,
    deleteFirePumpInspection,
  };
}
