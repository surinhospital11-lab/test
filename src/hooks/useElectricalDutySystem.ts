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
import {
  buildStarterElectricalShifts,
  INITIAL_ELECTRICAL_SHIFT_REPORTS,
  INITIAL_ELECTRICAL_SHIFTS,
} from '../data/electricalDuty';
import { RolePermissions } from '../data/roles';
import { HOSPITAL_ID } from '../data/surinGenerators';
import {
  DutyShiftType,
  ElectricalCheckResult,
  ElectricalShiftEntry,
  ElectricalShiftReport,
  FIELD_LIMITS_ELECTRICAL,
  ShiftReportStatus,
} from '../types/electricalDuty';
import { DATE_PATTERN, sanitizeText, TIME_PATTERN } from '../types/generator';

export interface UpsertElectricalShiftPayload {
  shiftDate: string;
  shiftType: DutyShiftType;
  technicianName: string;
  technicianPhone: string;
  utilityTechName: string;
  utilityTechPhone: string;
  zoneResponsibility: string;
  notes: string;
}

export interface NewElectricalShiftReportPayload {
  reportDate: string;
  reportTime: string;
  shiftType: DutyShiftType;
  technicianName: string;
  contactInfo: string;
  utilityTechName: string;
  utilityTechPhone: string;
  mainPowerCheck: ElectricalCheckResult;
  backupPowerCheck: ElectricalCheckResult;
  lightingCheck: ElectricalCheckResult;
  utilitySystemCheck: ElectricalCheckResult;
  voltageReading: string;
  workSummary: string;
  handoverNote: string;
  nextShiftReceiver: string;
  shiftStatus: ShiftReportStatus;
}

interface UseElectricalDutySystemParams {
  user: User | null;
  authReady: boolean;
  staffReady: boolean;
  isSuspended: boolean;
  canAccess: boolean;
  staffDisplayName: string;
  permissions: RolePermissions;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function useElectricalDutySystem({
  user,
  authReady,
  staffReady,
  isSuspended,
  canAccess,
  staffDisplayName,
  permissions,
  showToast,
}: UseElectricalDutySystemParams) {
  const [cloudShifts, setCloudShifts] = useState<ElectricalShiftEntry[]>([]);
  const [cloudReports, setCloudReports] = useState<ElectricalShiftReport[]>([]);
  const [hasLoadedCloud, setHasLoadedCloud] = useState(false);

  const [localShifts, setLocalShifts] = useState<ElectricalShiftEntry[]>(
    INITIAL_ELECTRICAL_SHIFTS
  );
  const [localReports, setLocalReports] = useState<ElectricalShiftReport[]>(
    INITIAL_ELECTRICAL_SHIFT_REPORTS
  );
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    if (!authReady || !user || !staffReady || isSuspended || !canAccess) {
      setCloudShifts([]);
      setCloudReports([]);
      setHasLoadedCloud(false);
      return;
    }

    const shiftsPath = 'electricalShifts';
    const shiftsQuery = query(
      collection(db, shiftsPath),
      where('hospitalId', '==', HOSPITAL_ID),
      limit(300)
    );
    const unsubShifts = onSnapshot(
      shiftsQuery,
      (snapshot) => {
        const rows = snapshot.docs
          .map((d) => d.data() as ElectricalShiftEntry)
          .sort((a, b) => a.shiftDate.localeCompare(b.shiftDate));
        setCloudShifts(rows);
        setHasLoadedCloud(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, shiftsPath);
      }
    );

    const reportsPath = 'electricalShiftReports';
    const reportsQuery = query(
      collection(db, reportsPath),
      where('hospitalId', '==', HOSPITAL_ID),
      limit(300)
    );
    const unsubReports = onSnapshot(
      reportsQuery,
      (snapshot) => {
        const rows = snapshot.docs
          .map((d) => d.data() as ElectricalShiftReport)
          .sort((a, b) =>
            `${b.reportDate} ${b.reportTime}`.localeCompare(
              `${a.reportDate} ${a.reportTime}`
            )
          );
        setCloudReports(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, reportsPath);
      }
    );

    return () => {
      unsubShifts();
      unsubReports();
    };
  }, [authReady, user, staffReady, isSuspended, canAccess]);

  const isCloudConnected = Boolean(user && staffReady && !isSuspended && canAccess);
  const hasCloudData = cloudShifts.length > 0 || cloudReports.length > 0;
  const needsCloudSeed = isCloudConnected && hasLoadedCloud && !hasCloudData;

  const shifts = useMemo(() => {
    if (isCloudConnected && hasCloudData) {
      return cloudShifts;
    }
    return localShifts;
  }, [isCloudConnected, hasCloudData, cloudShifts, localShifts]);

  const reports = useMemo(() => {
    if (isCloudConnected && hasCloudData) {
      return cloudReports;
    }
    return localReports;
  }, [isCloudConnected, hasCloudData, cloudReports, localReports]);

  const seedStarterRoster = useCallback(async () => {
    if (!user || !staffReady || !permissions.canEditSettings) {
      showToast('error', 'เฉพาะหัวหน้างานหรือผู้ดูแลระบบเท่านั้นที่นำเข้าตารางเวรตั้งต้นได้');
      return false;
    }
    setActionBusy(true);
    try {
      const starterShifts = buildStarterElectricalShifts(new Date());
      const batch = writeBatch(db);
      for (const s of starterShifts) {
        batch.set(doc(db, 'electricalShifts', s.id), {
          ...s,
          updatedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const r of INITIAL_ELECTRICAL_SHIFT_REPORTS) {
        batch.set(doc(db, 'electricalShiftReports', r.id), {
          ...r,
          technicianUid: user.uid,
          acknowledgedStatus: 'pending',
          acknowledgedBy: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('success', `สร้างตารางเวรช่างไฟฟ้าตั้งต้น ${starterShifts.length} กะ ลงฐานข้อมูลแล้ว`);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'electricalShifts');
      return false;
    } finally {
      setActionBusy(false);
    }
  }, [user, staffReady, permissions.canEditSettings, showToast]);

  const upsertShiftEntry = useCallback(
    async (payload: UpsertElectricalShiftPayload) => {
      if (!permissions.canEditSettings) {
        showToast('error', 'เฉพาะหัวหน้างานหรือผู้ดูแลระบบเท่านั้นที่แก้ไขตารางเวรได้');
        return false;
      }

      if (!DATE_PATTERN.test(payload.shiftDate)) {
        showToast('error', 'รูปแบบวันที่ไม่ถูกต้อง');
        return false;
      }

      const cleanTech = sanitizeText(
        payload.technicianName,
        FIELD_LIMITS_ELECTRICAL.technicianName
      );
      if (!cleanTech) {
        showToast('error', 'กรุณาระบุชื่อช่างเวรไฟฟ้า');
        return false;
      }

      const cleanUtilityTech = sanitizeText(
        payload.utilityTechName,
        FIELD_LIMITS_ELECTRICAL.technicianName
      );

      const shiftId = `shift-${payload.shiftDate}-${payload.shiftType}`;
      const entryData: ElectricalShiftEntry = {
        id: shiftId,
        hospitalId: HOSPITAL_ID,
        shiftDate: payload.shiftDate,
        shiftType: payload.shiftType,
        technicianName: cleanTech,
        technicianPhone: sanitizeText(payload.technicianPhone, FIELD_LIMITS_ELECTRICAL.phone),
        utilityTechName: cleanUtilityTech,
        utilityTechPhone: sanitizeText(payload.utilityTechPhone, FIELD_LIMITS_ELECTRICAL.phone),
        zoneResponsibility: sanitizeText(
          payload.zoneResponsibility ||
            'ไฟฟ้าหลัก ตู้ MDB ไฟสำรอง และสาธารณูปโภค (ประปา/แอร์/ออกซิเจน)',
          FIELD_LIMITS_ELECTRICAL.zoneResponsibility
        ),
        notes: sanitizeText(payload.notes, FIELD_LIMITS_ELECTRICAL.notes),
        updatedByUid: user?.uid || 'local-preview',
      };

      if (isCloudConnected && user) {
        setActionBusy(true);
        try {
          const existsInCloud = cloudShifts.some((s) => s.id === shiftId);
          if (existsInCloud) {
            await updateDoc(doc(db, 'electricalShifts', shiftId), {
              shiftDate: entryData.shiftDate,
              shiftType: entryData.shiftType,
              technicianName: entryData.technicianName,
              technicianPhone: entryData.technicianPhone,
              utilityTechName: entryData.utilityTechName || '',
              utilityTechPhone: entryData.utilityTechPhone || '',
              zoneResponsibility: entryData.zoneResponsibility,
              notes: entryData.notes,
              updatedByUid: user.uid,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(doc(db, 'electricalShifts', shiftId), {
              ...entryData,
              updatedByUid: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          showToast(
            'success',
            cleanUtilityTech
              ? `บันทึกเวรวันที่ ${payload.shiftDate} (${cleanTech} / ${cleanUtilityTech}) แล้ว`
              : `บันทึกตารางเวรวันที่ ${payload.shiftDate} (${cleanTech}) แล้ว`
          );
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `electricalShifts/${shiftId}`);
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalShifts((prev) => {
        const filtered = prev.filter((s) => s.id !== shiftId);
        return [...filtered, entryData].sort((a, b) =>
          a.shiftDate.localeCompare(b.shiftDate)
        );
      });
      showToast('success', `บันทึกตารางเวรวันที่ ${payload.shiftDate} ในโหมดตัวอย่างแล้ว`);
      return true;
    },
    [permissions.canEditSettings, user, isCloudConnected, cloudShifts, showToast]
  );

  const deleteShiftEntry = useCallback(
    async (shiftId: string) => {
      if (!permissions.canEditSettings) {
        showToast('error', 'เฉพาะหัวหน้างานหรือผู้ดูแลระบบเท่านั้นที่ลบเวรจากตารางได้');
        return false;
      }

      if (isCloudConnected && user && cloudShifts.some((s) => s.id === shiftId)) {
        setActionBusy(true);
        try {
          await deleteDoc(doc(db, 'electricalShifts', shiftId));
          showToast('success', 'ลบรายการเวรจากตารางเรียบร้อยแล้ว');
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `electricalShifts/${shiftId}`);
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalShifts((prev) => prev.filter((s) => s.id !== shiftId));
      showToast('success', 'ลบรายการเวรในโหมดตัวอย่างแล้ว');
      return true;
    },
    [permissions.canEditSettings, isCloudConnected, user, cloudShifts, showToast]
  );

  const submitShiftReport = useCallback(
    async (payload: NewElectricalShiftReportPayload) => {
      if (!permissions.canInspect) {
        showToast('error', 'บัญชีของคุณไม่มีสิทธิ์บันทึกรายงานช่างเวรไฟฟ้า');
        return false;
      }

      const cleanWork = sanitizeText(
        payload.workSummary,
        FIELD_LIMITS_ELECTRICAL.workSummary
      );
      if (!cleanWork) {
        showToast('error', 'กรุณาระบุสรุปการปฏิบัติงานหรือเหตุการณ์ในเวร');
        return false;
      }

      const id = `eshift-rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const reportDoc: ElectricalShiftReport = {
        id,
        hospitalId: HOSPITAL_ID,
        reportDate: DATE_PATTERN.test(payload.reportDate)
          ? payload.reportDate
          : new Date().toISOString().slice(0, 10),
        reportTime: TIME_PATTERN.test(payload.reportTime)
          ? payload.reportTime
          : '08:00',
        shiftType: payload.shiftType,
        technicianName: sanitizeText(
          payload.technicianName || staffDisplayName,
          FIELD_LIMITS_ELECTRICAL.technicianName
        ),
        technicianUid: user?.uid || 'local-preview',
        contactInfo: sanitizeText(
          payload.contactInfo,
          FIELD_LIMITS_ELECTRICAL.contactInfo
        ),
        utilityTechName: sanitizeText(
          payload.utilityTechName,
          FIELD_LIMITS_ELECTRICAL.technicianName
        ),
        utilityTechPhone: sanitizeText(
          payload.utilityTechPhone,
          FIELD_LIMITS_ELECTRICAL.contactInfo
        ),
        mainPowerCheck: payload.mainPowerCheck,
        backupPowerCheck: payload.backupPowerCheck,
        lightingCheck: payload.lightingCheck,
        utilitySystemCheck: payload.utilitySystemCheck,
        voltageReading: sanitizeText(
          payload.voltageReading,
          FIELD_LIMITS_ELECTRICAL.voltageReading
        ),
        workSummary: cleanWork,
        handoverNote: sanitizeText(
          payload.handoverNote,
          FIELD_LIMITS_ELECTRICAL.handoverNote
        ),
        nextShiftReceiver: sanitizeText(
          payload.nextShiftReceiver,
          FIELD_LIMITS_ELECTRICAL.technicianName
        ),
        shiftStatus: payload.shiftStatus,
        acknowledgedBy: '',
        acknowledgedStatus: 'pending',
      };

      if (isCloudConnected && user) {
        setActionBusy(true);
        try {
          await setDoc(doc(db, 'electricalShiftReports', id), {
            ...reportDoc,
            technicianUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          showToast('success', `บันทึกรายงานช่างเวรไฟฟ้า (${reportDoc.reportDate}) เรียบร้อยแล้ว`);
          return true;
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.CREATE,
            `electricalShiftReports/${id}`
          );
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalReports((prev) => [reportDoc, ...prev]);
      showToast('success', 'บันทึกรายงานช่างเวรไฟฟ้าในโหมดตัวอย่างแล้ว');
      return true;
    },
    [permissions.canInspect, staffDisplayName, user, isCloudConnected, showToast]
  );

  const acknowledgeShiftReport = useCallback(
    async (reportId: string, supervisorName: string) => {
      if (!permissions.canAcknowledge) {
        showToast('error', 'เฉพาะหัวหน้างานหรือผู้ดูแลระบบเท่านั้นที่ลงชื่อรับทราบรายงานเวรได้');
        return false;
      }

      const safeName = sanitizeText(
        supervisorName || staffDisplayName || 'หัวหน้ากลุ่มงานโครงสร้างพื้นฐานฯ',
        FIELD_LIMITS_ELECTRICAL.acknowledgedBy
      );

      if (isCloudConnected && user && cloudReports.some((r) => r.id === reportId)) {
        setActionBusy(true);
        try {
          await updateDoc(doc(db, 'electricalShiftReports', reportId), {
            acknowledgedBy: safeName,
            acknowledgedStatus: 'acknowledged',
            updatedAt: serverTimestamp(),
          });
          showToast('success', 'ลงชื่อรับทราบรายงานช่างเวรไฟฟ้าเรียบร้อยแล้ว');
          return true;
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.UPDATE,
            `electricalShiftReports/${reportId}`
          );
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? { ...r, acknowledgedBy: safeName, acknowledgedStatus: 'acknowledged' }
            : r
        )
      );
      showToast('success', 'บันทึกการรับทราบผลชั่วคราวแล้ว');
      return true;
    },
    [permissions.canAcknowledge, staffDisplayName, isCloudConnected, user, cloudReports, showToast]
  );

  const deleteShiftReport = useCallback(
    async (reportId: string) => {
      if (!permissions.canDeleteInspections) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ลบรายงานเวรได้');
        return false;
      }

      if (isCloudConnected && user && cloudReports.some((r) => r.id === reportId)) {
        setActionBusy(true);
        try {
          await deleteDoc(doc(db, 'electricalShiftReports', reportId));
          showToast('success', 'ลบรายงานช่างเวรไฟฟ้าเรียบร้อยแล้ว');
          return true;
        } catch (error) {
          handleFirestoreError(
            error,
            OperationType.DELETE,
            `electricalShiftReports/${reportId}`
          );
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalReports((prev) => prev.filter((r) => r.id !== reportId));
      showToast('success', 'ลบรายงานช่างเวรไฟฟ้าในโหมดตัวอย่างแล้ว');
      return true;
    },
    [permissions.canDeleteInspections, isCloudConnected, user, cloudReports, showToast]
  );

  return {
    shifts,
    reports,
    needsCloudSeed,
    actionBusy,
    seedStarterRoster,
    upsertShiftEntry,
    deleteShiftEntry,
    submitShiftReport,
    acknowledgeShiftReport,
    deleteShiftReport,
  };
}
