import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  INITIAL_EXTINGUISHER_INSPECTIONS,
  INITIAL_SURIN_EXTINGUISHERS,
} from '../data/extinguishers';
import { RolePermissions } from '../data/roles';
import { formatThaiDateTimeNow, HOSPITAL_ID } from '../data/surinGenerators';
import {
  Extinguisher,
  ExtinguisherCheckResult,
  ExtinguisherInspectionRecord,
  ExtinguisherStatus,
  ExtinguisherType,
  FIELD_LIMITS_EXTINGUISHER,
} from '../types/extinguisher';
import { clampNumber, DATE_PATTERN, sanitizeText, StaffRole } from '../types/generator';
import { canUserInspectExtinguisher } from '../utils/extinguisherZones';
import {
  compareByUnitAndCode,
  extractDepartmentLabel,
  extractFloorLabel,
} from '../utils/naturalSort';

export interface NewExtinguisherPayload {
  unitNumber: number;
  code: string;
  building: string;
  floor: string;
  department: string;
  floorZone: string;
  extinguisherType: ExtinguisherType;
  capacityLabel: string;
  brand: string;
  serialNumber: string;
  expiryDate: string;
  status: ExtinguisherStatus;
  notes: string;
}

export interface NewExtinguisherInspectionPayload {
  extinguisherId: string;
  inspectorName: string;
  inspectionDate: string;
  inspectionTime: string;
  pressureGaugeCheck: ExtinguisherCheckResult;
  safetyPinSealCheck: ExtinguisherCheckResult;
  hoseNozzleCheck: ExtinguisherCheckResult;
  cylinderBodyCheck: ExtinguisherCheckResult;
  mountAndSignCheck: ExtinguisherCheckResult;
  accessibilityCheck: ExtinguisherCheckResult;
  extinguisherStatus: ExtinguisherStatus;
  overallResult: ExtinguisherCheckResult;
  issueDetails: string;
  correctiveAction: string;
}

interface UseExtinguisherSystemParams {
  user: User | null;
  authReady: boolean;
  staffReady: boolean;
  isSuspended: boolean;
  canAccess: boolean;
  staffDisplayName: string;
  currentRole: StaffRole;
  assignedExtinguisherZones?: string[];
  permissions: RolePermissions;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function useExtinguisherSystem({
  user,
  authReady,
  staffReady,
  isSuspended,
  canAccess,
  staffDisplayName,
  currentRole,
  assignedExtinguisherZones,
  permissions,
  showToast,
}: UseExtinguisherSystemParams) {
  const [cloudExtinguishers, setCloudExtinguishers] = useState<Extinguisher[]>([]);
  const [cloudInspections, setCloudInspections] = useState<ExtinguisherInspectionRecord[]>([]);
  const [hasLoadedCloud, setHasLoadedCloud] = useState(false);

  const [localExtinguishers, setLocalExtinguishers] = useState<Extinguisher[]>(
    INITIAL_SURIN_EXTINGUISHERS
  );
  const [localInspections, setLocalInspections] = useState<ExtinguisherInspectionRecord[]>(
    INITIAL_EXTINGUISHER_INSPECTIONS
  );
  const [actionBusy, setActionBusy] = useState(false);
  const hasBackfilledFloorsRef = useRef(false);

  useEffect(() => {
    if (!authReady || !user || !staffReady || isSuspended || !canAccess) {
      setCloudExtinguishers([]);
      setCloudInspections([]);
      setHasLoadedCloud(false);
      return;
    }

    const extPath = 'extinguishers';
    const extQuery = query(
      collection(db, extPath),
      where('hospitalId', '==', HOSPITAL_ID),
      limit(200)
    );
    const unsubExt = onSnapshot(
      extQuery,
      (snapshot) => {
        const rows = snapshot.docs
          .map((d) => d.data() as Extinguisher)
          .sort(compareByUnitAndCode);
        setCloudExtinguishers(rows);
        setHasLoadedCloud(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, extPath);
      }
    );

    const inspPath = 'extinguisherInspections';
    const inspQuery = query(
      collection(db, inspPath),
      where('hospitalId', '==', HOSPITAL_ID),
      limit(400)
    );
    const unsubInsp = onSnapshot(
      inspQuery,
      (snapshot) => {
        const rows = snapshot.docs
          .map((d) => d.data() as ExtinguisherInspectionRecord)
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
      unsubExt();
      unsubInsp();
    };
  }, [authReady, user, staffReady, isSuspended, canAccess]);

  const isCloudConnected = Boolean(user && staffReady && !isSuspended && canAccess);
  const needsCloudSeed = isCloudConnected && hasLoadedCloud && cloudExtinguishers.length === 0;

  // Admin auto-backfill explicit floor/department metadata on legacy cloud extinguishers so server rules can match building+floor precisely
  useEffect(() => {
    if (
      !isCloudConnected ||
      !user ||
      !permissions.canManageEquipment ||
      !hasLoadedCloud ||
      cloudExtinguishers.length === 0 ||
      hasBackfilledFloorsRef.current
    ) {
      return;
    }

    const needUpdate = cloudExtinguishers.filter(
      (ext) => !ext.floor || !ext.floor.trim() || !ext.department || !ext.department.trim()
    );
    if (needUpdate.length === 0) {
      hasBackfilledFloorsRef.current = true;
      return;
    }

    hasBackfilledFloorsRef.current = true;
    const batch = writeBatch(db);
    for (const ext of needUpdate.slice(0, 150)) {
      batch.update(doc(db, 'extinguishers', ext.id), {
        floor: sanitizeText(
          extractFloorLabel(ext.floor, ext.floorZone),
          FIELD_LIMITS_EXTINGUISHER.floor
        ),
        department: sanitizeText(
          extractDepartmentLabel(ext.department, ext.floorZone, ext.building),
          FIELD_LIMITS_EXTINGUISHER.department
        ),
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
    }
    void batch.commit().catch(() => {
      hasBackfilledFloorsRef.current = false;
    });
  }, [isCloudConnected, user, permissions.canManageEquipment, hasLoadedCloud, cloudExtinguishers]);

  const extinguishers = useMemo(() => {
    if (isCloudConnected && cloudExtinguishers.length > 0) {
      return [...cloudExtinguishers].sort(compareByUnitAndCode);
    }
    return [...localExtinguishers].sort(compareByUnitAndCode);
  }, [isCloudConnected, cloudExtinguishers, localExtinguishers]);

  const inspections = useMemo(() => {
    if (isCloudConnected && cloudExtinguishers.length > 0) {
      return cloudInspections;
    }
    return localInspections;
  }, [isCloudConnected, cloudExtinguishers.length, cloudInspections, localInspections]);

  const seedInitialExtinguishers = useCallback(async () => {
    if (!user || !staffReady || !permissions.canSeedDatabase) {
      showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่นำเข้าทะเบียนถังดับเพลิงตั้งต้นได้');
      return false;
    }
    setActionBusy(true);
    try {
      const batch = writeBatch(db);
      for (const ext of INITIAL_SURIN_EXTINGUISHERS) {
        batch.set(doc(db, 'extinguishers', ext.id), {
          ...ext,
          updatedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const rec of INITIAL_EXTINGUISHER_INSPECTIONS) {
        batch.set(doc(db, 'extinguisherInspections', rec.id), {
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
        `นำเข้าทะเบียนถังดับเพลิงตั้งต้น ${INITIAL_SURIN_EXTINGUISHERS.length} ถังลงฐานข้อมูลแล้ว`
      );
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'extinguishers');
      return false;
    } finally {
      setActionBusy(false);
    }
  }, [user, staffReady, permissions.canSeedDatabase, showToast]);

  const addExtinguisher = useCallback(
    async (payload: NewExtinguisherPayload) => {
      if (!permissions.canManageEquipment) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่เพิ่มถังดับเพลิงได้');
        return false;
      }

      const safeUnit = Math.round(clampNumber(payload.unitNumber, 1, 10000));
      const cleanCode = sanitizeText(
        payload.code || `FE-${String(safeUnit).padStart(3, '0')}`,
        FIELD_LIMITS_EXTINGUISHER.code
      );
      const cleanBuilding = sanitizeText(payload.building, FIELD_LIMITS_EXTINGUISHER.building);
      if (!cleanBuilding) {
        showToast('error', 'กรุณาระบุชื่ออาคารหรือจุดติดตั้ง');
        return false;
      }

      const baseId = `ext-${String(safeUnit).padStart(2, '0')}`;
      const idExists = extinguishers.some((e) => e.id === baseId);
      const id = idExists
        ? `${baseId}-${Math.random().toString(36).slice(2, 6)}`
        : baseId;

      const safeExpiry =
        payload.expiryDate && DATE_PATTERN.test(payload.expiryDate.trim())
          ? payload.expiryDate.trim()
          : '';

      const cleanFloor = sanitizeText(payload.floor, FIELD_LIMITS_EXTINGUISHER.floor);
      const cleanDepartment = sanitizeText(
        payload.department,
        FIELD_LIMITS_EXTINGUISHER.department
      );
      const cleanFloorZone = sanitizeText(
        payload.floorZone || [cleanFloor, cleanDepartment].filter(Boolean).join(' '),
        FIELD_LIMITS_EXTINGUISHER.floorZone
      );

      const newItem: Extinguisher = {
        id,
        hospitalId: HOSPITAL_ID,
        unitNumber: safeUnit,
        code: cleanCode,
        building: cleanBuilding,
        floor: cleanFloor,
        department: cleanDepartment,
        floorZone: cleanFloorZone,
        extinguisherType: payload.extinguisherType,
        capacityLabel: sanitizeText(
          payload.capacityLabel || '15 ปอนด์',
          FIELD_LIMITS_EXTINGUISHER.capacityLabel
        ),
        brand: sanitizeText(payload.brand || 'ไม่ระบุ', FIELD_LIMITS_EXTINGUISHER.brand),
        serialNumber: sanitizeText(
          payload.serialNumber || '',
          FIELD_LIMITS_EXTINGUISHER.serialNumber
        ),
        expiryDate: safeExpiry,
        status: payload.status,
        lastCheckedAt: '-',
        lastInspectorName: sanitizeText(staffDisplayName, FIELD_LIMITS_EXTINGUISHER.inspectorName),
        lastResult: 'pending',
        notes: sanitizeText(payload.notes, FIELD_LIMITS_EXTINGUISHER.notes),
        updatedByUid: user?.uid || 'local-preview',
      };

      if (isCloudConnected && user) {
        setActionBusy(true);
        try {
          await setDoc(doc(db, 'extinguishers', id), {
            ...newItem,
            updatedByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          showToast('success', `เพิ่มถังดับเพลิง ${newItem.code} (${newItem.building}) เรียบร้อยแล้ว`);
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `extinguishers/${id}`);
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalExtinguishers((prev) => [...prev, newItem].sort(compareByUnitAndCode));
      showToast('success', `เพิ่มถังดับเพลิง ${newItem.code} ในโหมดตัวอย่างแล้ว`);
      return true;
    },
    [permissions.canManageEquipment, extinguishers, staffDisplayName, user, isCloudConnected, showToast]
  );

  const updateExtinguisher = useCallback(
    async (extinguisherId: string, payload: NewExtinguisherPayload) => {
      if (!permissions.canManageEquipment) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่แก้ไขทะเบียนถังดับเพลิงได้');
        return false;
      }

      const target = extinguishers.find((e) => e.id === extinguisherId);
      if (!target) return false;

      const safeUnit = Math.round(clampNumber(payload.unitNumber, 1, 10000));
      const safeExpiry =
        payload.expiryDate && DATE_PATTERN.test(payload.expiryDate.trim())
          ? payload.expiryDate.trim()
          : '';

      const cleanFloor = sanitizeText(payload.floor, FIELD_LIMITS_EXTINGUISHER.floor);
      const cleanDepartment = sanitizeText(
        payload.department,
        FIELD_LIMITS_EXTINGUISHER.department
      );
      const cleanFloorZone = sanitizeText(
        payload.floorZone || [cleanFloor, cleanDepartment].filter(Boolean).join(' '),
        FIELD_LIMITS_EXTINGUISHER.floorZone
      );

      const cleanUpdates = {
        unitNumber: safeUnit,
        code: sanitizeText(payload.code || target.code, FIELD_LIMITS_EXTINGUISHER.code),
        building: sanitizeText(payload.building || target.building, FIELD_LIMITS_EXTINGUISHER.building),
        floor: cleanFloor,
        department: cleanDepartment,
        floorZone: cleanFloorZone,
        extinguisherType: payload.extinguisherType,
        capacityLabel: sanitizeText(
          payload.capacityLabel || target.capacityLabel,
          FIELD_LIMITS_EXTINGUISHER.capacityLabel
        ),
        brand: sanitizeText(payload.brand, FIELD_LIMITS_EXTINGUISHER.brand),
        serialNumber: sanitizeText(payload.serialNumber, FIELD_LIMITS_EXTINGUISHER.serialNumber),
        expiryDate: safeExpiry,
        status: payload.status,
        notes: sanitizeText(payload.notes, FIELD_LIMITS_EXTINGUISHER.notes),
      };

      if (isCloudConnected && user && cloudExtinguishers.some((e) => e.id === extinguisherId)) {
        setActionBusy(true);
        try {
          await updateDoc(doc(db, 'extinguishers', extinguisherId), {
            ...cleanUpdates,
            updatedByUid: user.uid,
            updatedAt: serverTimestamp(),
          });
          showToast('success', `อัปเดตข้อมูล ${cleanUpdates.code} เรียบร้อยแล้ว`);
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `extinguishers/${extinguisherId}`);
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalExtinguishers((prev) =>
        prev
          .map((e) => (e.id === extinguisherId ? { ...e, ...cleanUpdates } : e))
          .sort(compareByUnitAndCode)
      );
      showToast('success', `อัปเดตข้อมูล ${cleanUpdates.code} ชั่วคราวแล้ว`);
      return true;
    },
    [permissions.canManageEquipment, extinguishers, isCloudConnected, user, cloudExtinguishers, showToast]
  );

  const deleteExtinguisher = useCallback(
    async (extinguisherId: string, deleteRelatedHistory = false) => {
      if (!permissions.canManageEquipment) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ลบถังดับเพลิงได้');
        return false;
      }

      const target = extinguishers.find((e) => e.id === extinguisherId);
      if (!target) return false;

      if (isCloudConnected && user && cloudExtinguishers.some((e) => e.id === extinguisherId)) {
        setActionBusy(true);
        try {
          if (deleteRelatedHistory) {
            const inspSnap = await getDocs(
              query(
                collection(db, 'extinguisherInspections'),
                where('hospitalId', '==', HOSPITAL_ID),
                limit(400)
              )
            );
            const matchingIds = inspSnap.docs
              .filter((d) => (d.data() as ExtinguisherInspectionRecord).extinguisherId === extinguisherId)
              .map((d) => d.id);

            const CHUNK = 150;
            for (let i = 0; i < matchingIds.length; i += CHUNK) {
              const batch = writeBatch(db);
              for (const rid of matchingIds.slice(i, i + CHUNK)) {
                batch.delete(doc(db, 'extinguisherInspections', rid));
              }
              await batch.commit();
            }
          }

          await deleteDoc(doc(db, 'extinguishers', extinguisherId));
          showToast(
            'success',
            deleteRelatedHistory
              ? `ลบถังดับเพลิง ${target.code} และประวัติการตรวจทั้งหมดเรียบร้อยแล้ว`
              : `ลบถังดับเพลิง ${target.code} ออกจากทะเบียนเรียบร้อยแล้ว`
          );
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `extinguishers/${extinguisherId}`);
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalExtinguishers((prev) => prev.filter((e) => e.id !== extinguisherId));
      if (deleteRelatedHistory) {
        setLocalInspections((prev) => prev.filter((r) => r.extinguisherId !== extinguisherId));
      }
      showToast('success', `ลบถังดับเพลิง ${target.code} ออกจากทะเบียนชั่วคราวแล้ว`);
      return true;
    },
    [permissions.canManageEquipment, extinguishers, isCloudConnected, user, cloudExtinguishers, showToast]
  );

  const submitExtinguisherInspection = useCallback(
    async (payload: NewExtinguisherInspectionPayload) => {
      if (!permissions.canInspect) {
        showToast('error', 'บัญชีของคุณไม่มีสิทธิ์บันทึกการตรวจเช็กถังดับเพลิง');
        return false;
      }

      const target = extinguishers.find((e) => e.id === payload.extinguisherId);
      if (!target) {
        showToast('error', 'ไม่พบข้อมูลถังดับเพลิงที่เลือก');
        return false;
      }

      if (!canUserInspectExtinguisher(target, currentRole, assignedExtinguisherZones)) {
        const floorText = extractFloorLabel(target.floor, target.floorZone);
        showToast(
          'error',
          `คุณไม่มีสิทธิ์ตรวจเช็กถังดับเพลิง ${target.code} (${target.building} · ${floorText}) กรุณาติดต่อ Admin เพื่อกำหนดสิทธิ์อาคารและชั้น`
        );
        return false;
      }

      const id = `ext-insp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const checkedDisplay = `${Number(payload.inspectionDate.slice(8, 10))}/${Number(
        payload.inspectionDate.slice(5, 7)
      )}/${payload.inspectionDate.slice(0, 4)}, ${payload.inspectionTime}:00`;

      const recordBase: ExtinguisherInspectionRecord = {
        id,
        hospitalId: HOSPITAL_ID,
        extinguisherId: target.id,
        extinguisherCode: sanitizeText(target.code, FIELD_LIMITS_EXTINGUISHER.code),
        building: sanitizeText(target.building, FIELD_LIMITS_EXTINGUISHER.building),
        floor: sanitizeText(
          target.floor || extractFloorLabel(target.floor, target.floorZone),
          FIELD_LIMITS_EXTINGUISHER.floor
        ),
        department: sanitizeText(
          target.department || extractDepartmentLabel(target.department, target.floorZone, target.building),
          FIELD_LIMITS_EXTINGUISHER.department
        ),
        floorZone: sanitizeText(target.floorZone, FIELD_LIMITS_EXTINGUISHER.floorZone),
        extinguisherType: target.extinguisherType,
        capacityLabel: sanitizeText(target.capacityLabel, FIELD_LIMITS_EXTINGUISHER.capacityLabel),
        inspectorName: sanitizeText(
          payload.inspectorName || staffDisplayName,
          FIELD_LIMITS_EXTINGUISHER.inspectorName
        ),
        inspectorUid: user?.uid || 'local-preview',
        inspectionDate: payload.inspectionDate,
        inspectionTime: payload.inspectionTime,
        pressureGaugeCheck: payload.pressureGaugeCheck,
        safetyPinSealCheck: payload.safetyPinSealCheck,
        hoseNozzleCheck: payload.hoseNozzleCheck,
        cylinderBodyCheck: payload.cylinderBodyCheck,
        mountAndSignCheck: payload.mountAndSignCheck,
        accessibilityCheck: payload.accessibilityCheck,
        extinguisherStatus: payload.extinguisherStatus,
        overallResult: payload.overallResult,
        issueDetails: sanitizeText(payload.issueDetails, FIELD_LIMITS_EXTINGUISHER.issueDetails),
        correctiveAction: sanitizeText(
          payload.correctiveAction,
          FIELD_LIMITS_EXTINGUISHER.correctiveAction
        ),
        acknowledgedBy: '',
        acknowledgedStatus: 'pending',
      };

      if (isCloudConnected && cloudExtinguishers.length > 0 && user) {
        setActionBusy(true);
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'extinguisherInspections', id), {
            ...recordBase,
            inspectorUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'extinguishers', target.id), {
            status: payload.extinguisherStatus,
            lastCheckedAt: sanitizeText(checkedDisplay, FIELD_LIMITS_EXTINGUISHER.lastCheckedAt),
            lastInspectorName: recordBase.inspectorName,
            lastResult: payload.overallResult,
            notes: sanitizeText(
              payload.issueDetails || target.notes || 'ตรวจเช็กปกติตามรอบ',
              FIELD_LIMITS_EXTINGUISHER.notes
            ),
            updatedByUid: user.uid,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          showToast('success', `บันทึกผลตรวจถังดับเพลิง ${target.code} (${target.building}) แล้ว`);
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `extinguisherInspections/${id}`);
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalInspections((prev) => [recordBase, ...prev]);
      setLocalExtinguishers((prev) =>
        prev.map((e) =>
          e.id === target.id
            ? {
                ...e,
                status: payload.extinguisherStatus,
                lastCheckedAt: checkedDisplay,
                lastInspectorName: recordBase.inspectorName,
                lastResult: payload.overallResult,
                notes: recordBase.issueDetails || e.notes,
              }
            : e
        )
      );
      showToast('success', `บันทึกผลตรวจถังดับเพลิง ${target.code} ในโหมดตัวอย่างแล้ว`);
      return true;
    },
    [
      permissions.canInspect,
      extinguishers,
      currentRole,
      assignedExtinguisherZones,
      staffDisplayName,
      user,
      isCloudConnected,
      cloudExtinguishers.length,
      showToast,
    ]
  );

  const acknowledgeExtinguisherInspection = useCallback(
    async (inspectionId: string, supervisorName: string) => {
      if (!permissions.canAcknowledge) {
        showToast('error', 'เฉพาะหัวหน้างานหรือผู้ดูแลระบบเท่านั้นที่ลงชื่อรับทราบผลได้');
        return false;
      }
      const safeName = sanitizeText(
        supervisorName || staffDisplayName || 'หัวหน้ากลุ่มงานโครงสร้างพื้นฐานฯ',
        FIELD_LIMITS_EXTINGUISHER.acknowledgedBy
      );

      if (isCloudConnected && cloudExtinguishers.length > 0 && user) {
        setActionBusy(true);
        try {
          await updateDoc(doc(db, 'extinguisherInspections', inspectionId), {
            acknowledgedBy: safeName,
            acknowledgedStatus: 'acknowledged',
            updatedAt: serverTimestamp(),
          });
          showToast('success', 'ลงชื่อรับทราบผลตรวจถังดับเพลิงแล้ว');
          return true;
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.UPDATE,
            `extinguisherInspections/${inspectionId}`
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
    [permissions.canAcknowledge, staffDisplayName, isCloudConnected, cloudExtinguishers.length, user, showToast]
  );

  const deleteExtinguisherInspection = useCallback(
    async (inspectionId: string) => {
      if (!permissions.canDeleteInspections) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ลบรายการตรวจเช็กได้');
        return false;
      }

      if (isCloudConnected && user) {
        setActionBusy(true);
        try {
          await deleteDoc(doc(db, 'extinguisherInspections', inspectionId));
          showToast('success', 'ลบรายการตรวจเช็กถังดับเพลิงเรียบร้อยแล้ว');
          return true;
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.DELETE,
            `extinguisherInspections/${inspectionId}`
          );
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalInspections((prev) => prev.filter((r) => r.id !== inspectionId));
      showToast('success', 'ลบรายการตรวจเช็กถังดับเพลิงในโหมดตัวอย่างแล้ว');
      return true;
    },
    [permissions.canDeleteInspections, isCloudConnected, user, showToast]
  );

  const lastCheckedDefaults = useMemo(() => formatThaiDateTimeNow(), []);

  return {
    extinguishers,
    inspections,
    needsCloudSeed,
    actionBusy,
    lastCheckedDefaults,
    seedInitialExtinguishers,
    addExtinguisher,
    updateExtinguisher,
    deleteExtinguisher,
    submitExtinguisherInspection,
    acknowledgeExtinguisherInspection,
    deleteExtinguisherInspection,
  };
}
