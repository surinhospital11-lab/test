import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  calculateFuelMetrics,
  DEFAULT_HOSPITAL_SETTINGS,
  formatThaiDateTimeNow,
  HOSPITAL_ID,
  INITIAL_SURIN_GENERATORS,
} from '../data/surinGenerators';
import { HISTORICAL_INSPECTIONS } from '../data/historicalInspections';
import {
  ALL_MODULES,
  canUserAccessModule,
  emailToInviteId,
  getEffectiveAllowedModules,
  getRolePermissions,
  normalizeAllowedModules,
  normalizeAuthIdentifier,
} from '../data/roles';
import {
  AccountStatus,
  AppModuleId,
  clampNumber,
  FIELD_LIMITS,
  Generator,
  getSafeHttpUrl,
  HospitalSettings,
  InspectionPhoto,
  InspectionRecord,
  PendingInspectionPhoto,
  RefillLog,
  RoleInvite,
  sanitizeText,
  StaffProfile,
  StaffRole,
} from '../types/generator';
import { compareByUnitAndCode } from '../utils/naturalSort';
import { normalizeExtinguisherZones } from '../utils/extinguisherZones';

export interface NewInspectionPayload {
  generatorId: string;
  inspectorName: string;
  inspectionDate: string;
  inspectionTime: string;
  inspectionFrequency: InspectionRecord['inspectionFrequency'];
  machineStatus: InspectionRecord['machineStatus'];
  remainingFuelLiters: number;
  tankCondition: InspectionRecord['tankCondition'];
  leakCheck: InspectionRecord['leakCheck'];
  gaugeCheck: InspectionRecord['gaugeCheck'];
  pipeJointCheck: InspectionRecord['pipeJointCheck'];
  waterContamination: InspectionRecord['waterContamination'];
  areaCleanliness: InspectionRecord['areaCleanliness'];
  voltageOutputV: number | null;
  frequencyHz: number | null;
  batteryVoltageV: number | null;
  runningHours: number | null;
  coolantTempC: number | null;
  oilPressureBar: number | null;
  voltageCheck: NonNullable<InspectionRecord['voltageCheck']>;
  batteryCondition: NonNullable<InspectionRecord['batteryCondition']>;
  batteryChargerCheck: NonNullable<InspectionRecord['batteryChargerCheck']>;
  engineOilLevel: NonNullable<InspectionRecord['engineOilLevel']>;
  coolantLevel: NonNullable<InspectionRecord['coolantLevel']>;
  beltHoseCheck: NonNullable<InspectionRecord['beltHoseCheck']>;
  atsModeCheck: NonNullable<InspectionRecord['atsModeCheck']>;
  airExhaustCheck: NonNullable<InspectionRecord['airExhaustCheck']>;
  testRunStatus: NonNullable<InspectionRecord['testRunStatus']>;
  overallResult: InspectionRecord['overallResult'];
  issueDetails: string;
  correctiveAction: string;
  photoEvidenceNote: string;
  photoUrl: string;
  photos?: PendingInspectionPhoto[];
}

export interface NewRefillPayload {
  generatorId: string;
  refillDate: string;
  litersAdded: number;
  recordedByName: string;
  notes: string;
}

export interface GeneratorSpecUpdate {
  building: string;
  powerRating: string;
  brand: string;
  tankCapacityLiters: number;
  currentFuelLiters: number;
  machineStatus: Generator['machineStatus'];
  sufficientThreshold: number;
  watchThreshold: number;
  refillThreshold: number;
  notes: string;
}

export interface NewGeneratorPayload {
  unitNumber: number;
  name: string;
  building: string;
  powerRating: string;
  brand: string;
  tankCapacityLiters: number;
  currentFuelLiters: number;
  machineStatus: Generator['machineStatus'];
  sufficientThreshold: number;
  watchThreshold: number;
  refillThreshold: number;
  notes: string;
}

export function useFuelSystem() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [staffReady, setStaffReady] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [staffRetrySeq, setStaffRetrySeq] = useState(0);

  const [cloudGenerators, setCloudGenerators] = useState<Generator[]>([]);
  const [cloudInspections, setCloudInspections] = useState<InspectionRecord[]>([]);
  const [cloudRefills, setCloudRefills] = useState<RefillLog[]>([]);
  const [cloudSettings, setCloudSettings] = useState<HospitalSettings | null>(null);
  const [staffList, setStaffList] = useState<StaffProfile[]>([]);
  const [roleInvites, setRoleInvites] = useState<RoleInvite[]>([]);
  const [staffDirectoryError, setStaffDirectoryError] = useState<string | null>(null);
  const [refreshingStaff, setRefreshingStaff] = useState(false);

  const [localGenerators, setLocalGenerators] = useState<Generator[]>(INITIAL_SURIN_GENERATORS);
  const [localInspections, setLocalInspections] = useState<InspectionRecord[]>(HISTORICAL_INSPECTIONS);
  const [localRefills, setLocalRefills] = useState<RefillLog[]>([]);
  const [localSettings, setLocalSettings] = useState<HospitalSettings>(DEFAULT_HOSPITAL_SETTINGS);

  const [loadingCloud, setLoadingCloud] = useState(false);
  const [hasLoadedCloudGenerators, setHasLoadedCloudGenerators] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [signInBusy, setSignInBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    id: number;
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const toastSeqRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const [photoCache, setPhotoCache] = useState<Record<string, InspectionPhoto>>({});
  const photoCacheRef = useRef<Record<string, InspectionPhoto>>({});

  const pendingRegistrationRef = useRef<{ displayName: string; department: string } | null>(null);

  const clearToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    toastSeqRef.current += 1;
    const id = toastSeqRef.current;
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id, type, message });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setStaffProfile(null);
        setStaffReady(false);
        setStaffError(null);
        pendingRegistrationRef.current = null;
        setCloudGenerators([]);
        setCloudInspections([]);
        setCloudRefills([]);
        setCloudSettings(null);
        setStaffList([]);
        setRoleInvites([]);
        setPhotoCache({});
        photoCacheRef.current = {};
        setHasLoadedCloudGenerators(false);
      }
    });
    return unsubscribe;
  }, []);

  const retryStaffBootstrap = useCallback(() => {
    setStaffError(null);
    setStaffReady(false);
    setStaffRetrySeq((prev) => prev + 1);
  }, []);

  // Ensure signed-in user has a staff profile (respecting pre-assigned roleInvites) and subscribe live to role/status changes
  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;
    let unsubSelf: (() => void) | null = null;

    const bootstrapStaffProfile = async () => {
      const staffPath = `staff/${user.uid}`;
      setStaffError(null);
      try {
        const staffRef = doc(db, 'staff', user.uid);
        const snap = await getDoc(staffRef);
        if (!active) return;

        if (!snap.exists()) {
          const isBootstrappedAdmin =
            user.emailVerified && user.email === BOOTSTRAPPED_ADMIN_EMAIL;

          const pendingReg = pendingRegistrationRef.current;

          let assignedRole: StaffRole = isBootstrappedAdmin ? 'admin' : 'viewer';
          let assignedStatus: AccountStatus = isBootstrappedAdmin ? 'active' : 'suspended';
          let assignedZones: string[] = [];
          let assignedModules: AppModuleId[] | undefined = isBootstrappedAdmin
            ? [...ALL_MODULES]
            : [];
          let assignedName =
            pendingReg?.displayName ||
            user.displayName ||
            user.email ||
            'เจ้าหน้าที่ตรวจเช็ก';
          let assignedDept =
            pendingReg?.department ||
            'กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์';
          let claimedFromInvite = false;

          if (!isBootstrappedAdmin && user.email) {
            const inviteId = emailToInviteId(user.email);
            try {
              const inviteSnap = await getDoc(doc(db, 'roleInvites', inviteId));
              if (inviteSnap.exists()) {
                const inv = inviteSnap.data() as RoleInvite;
                const canClaimRole =
                  inv.role === 'viewer' || inv.role === 'inspector' || user.emailVerified;
                if (canClaimRole) {
                  assignedRole = inv.role;
                  assignedStatus = 'active';
                  claimedFromInvite = true;
                  // Preserve exact array order so Firestore's order-sensitive == rule matches.
                  if (Array.isArray(inv.assignedExtinguisherZones)) {
                    assignedZones = [...inv.assignedExtinguisherZones];
                  }
                  if (Array.isArray(inv.allowedModules)) {
                    assignedModules = [...inv.allowedModules];
                  } else {
                    assignedModules = undefined;
                  }
                }
                if (!pendingReg?.displayName && inv.displayName) assignedName = inv.displayName;
                if (!pendingReg?.department && inv.department) assignedDept = inv.department;
              }
            } catch {
              // No pre-assigned invite available; account starts suspended as viewer pending Admin approval
            }
          }

          const safeDisplayName =
            sanitizeText(assignedName, FIELD_LIMITS.inspectorName) || 'เจ้าหน้าที่ตรวจเช็ก';
          const safeDepartment =
            sanitizeText(assignedDept, FIELD_LIMITS.department) ||
            'กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์';
          const safeEmail =
            sanitizeText((user.email || 'staff@surinhospital.go.th').toLowerCase(), 160) ||
            'staff@surinhospital.go.th';

          const buildProfilePayload = (usePendingFallback: boolean): Record<string, unknown> => {
            const payload: Record<string, unknown> = {
              uid: user.uid,
              displayName: safeDisplayName,
              email: safeEmail,
              role: usePendingFallback ? 'viewer' : assignedRole,
              status: usePendingFallback ? 'suspended' : assignedStatus,
              department: safeDepartment,
              hospitalId: HOSPITAL_ID,
              assignedExtinguisherZones: usePendingFallback ? [] : assignedZones,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (usePendingFallback) {
              payload.allowedModules = [];
            } else if (assignedModules !== undefined) {
              payload.allowedModules = assignedModules;
            }
            return payload;
          };

          try {
            await setDoc(staffRef, buildProfilePayload(false));
          } catch (writeErr) {
            if (claimedFromInvite) {
              console.warn('Invite claim failed; falling back to pending approval profile:', writeErr);
              await setDoc(staffRef, buildProfilePayload(true));
              showToast(
                'info',
                'บันทึกบัญชีสมัครใช้งานแล้ว ขณะนี้อยู่ระหว่างรอผู้ดูแลระบบอนุมัติสิทธิ์'
              );
            } else {
              throw writeErr;
            }
          }
          pendingRegistrationRef.current = null;
          if (!active) return;
        }

        unsubSelf = onSnapshot(
          staffRef,
          (docSnap) => {
            if (!active) return;
            if (docSnap.exists()) {
              const raw = docSnap.data() as StaffProfile;
              setStaffProfile({
                ...raw,
                status: raw.status || 'active',
              });
              setStaffError(null);
              setStaffReady(true);
            }
          },
          (error) => {
            if (!active) return;
            console.error('Staff profile listener error:', {
              path: staffPath,
              userId: user.uid,
              error: error instanceof Error ? error.message : String(error),
            });
            setStaffError('ไม่สามารถโหลดข้อมูลสิทธิ์ผู้ใช้งานได้ กรุณากดลองใหม่อีกครั้ง');
            showToast('error', 'ไม่สามารถโหลดข้อมูลสิทธิ์ผู้ใช้งานได้ กรุณาลองใหม่');
          }
        );
      } catch (error) {
        if (!active) return;
        console.error('Staff profile bootstrap error:', {
          path: staffPath,
          userId: user.uid,
          error: error instanceof Error ? error.message : String(error),
        });
        setStaffError(
          'ไม่สามารถบันทึกข้อมูลบัญชีผู้สมัครลงฐานข้อมูลได้ กรุณากดลองใหม่อีกครั้ง หรือติดต่อผู้ดูแลระบบ'
        );
        showToast('error', 'ไม่สามารถบันทึกข้อมูลบัญชีผู้สมัครได้ กรุณากดลองใหม่อีกครั้ง');
      }
    };

    void bootstrapStaffProfile();
    return () => {
      active = false;
      if (unsubSelf) unsubSelf();
    };
  }, [authReady, user, staffRetrySeq, showToast]);

  const isSuspended = Boolean(staffProfile && staffProfile.status === 'suspended');

  const currentRole: StaffRole = useMemo(() => {
    if (user?.emailVerified && user.email === BOOTSTRAPPED_ADMIN_EMAIL) {
      return 'admin';
    }
    return staffProfile?.role || 'viewer';
  }, [user, staffProfile]);

  const permissions = useMemo(() => getRolePermissions(currentRole), [currentRole]);
  const isAdmin = permissions.canManageUsers;

  const allowedModules = useMemo(
    () => getEffectiveAllowedModules(currentRole, staffProfile?.allowedModules),
    [currentRole, staffProfile?.allowedModules]
  );

  const canAccessGenerators = useMemo(
    () => canUserAccessModule('generators', currentRole, staffProfile?.allowedModules),
    [currentRole, staffProfile?.allowedModules]
  );

  // Live Firestore subscriptions strictly gated on authReady && user && staffReady && !isSuspended && canAccessGenerators
  useEffect(() => {
    if (!authReady || !user || !staffReady || isSuspended) return;
    if (!canAccessGenerators) {
      setCloudGenerators([]);
      setCloudInspections([]);
      setCloudRefills([]);
      setCloudSettings(null);
      setHasLoadedCloudGenerators(false);
      setLoadingCloud(false);
      return;
    }
    setLoadingCloud(true);

    const genPath = 'generators';
    const genQuery = query(
      collection(db, genPath),
      where('hospitalId', '==', HOSPITAL_ID),
      limit(30)
    );
    const unsubGen = onSnapshot(
      genQuery,
      (snapshot) => {
        const rows = snapshot.docs
          .map((d) => {
            const raw = d.data() as Generator;
            const fallback = INITIAL_SURIN_GENERATORS.find((g) => g.id === raw.id);
            return {
              ...raw,
              brand: raw.brand || fallback?.brand || 'ยังไม่ระบุยี่ห้อ',
            };
          })
          .sort(compareByUnitAndCode);
        setCloudGenerators(rows);
        setHasLoadedCloudGenerators(true);
        setLoadingCloud(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, genPath);
      }
    );

    const inspPath = 'inspections';
    const inspQuery = query(
      collection(db, inspPath),
      where('hospitalId', '==', HOSPITAL_ID),
      orderBy('createdAt', 'desc'),
      limit(500)
    );
    const unsubInsp = onSnapshot(
      inspQuery,
      (snapshot) => {
        const rows = snapshot.docs.map((d) => d.data() as InspectionRecord);
        setCloudInspections(rows);
      },
      (error) => {
        if (error instanceof Error && error.message.includes('index')) {
          const fallbackQuery = query(
            collection(db, inspPath),
            where('hospitalId', '==', HOSPITAL_ID),
            limit(500)
          );
          onSnapshot(
            fallbackQuery,
            (snap) => {
              const rows = snap.docs
                .map((d) => d.data() as InspectionRecord)
                .sort((a, b) =>
                  `${b.inspectionDate} ${b.inspectionTime}`.localeCompare(
                    `${a.inspectionDate} ${a.inspectionTime}`
                  )
                );
              setCloudInspections(rows);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, inspPath)
          );
          return;
        }
        handleFirestoreError(error, OperationType.LIST, inspPath);
      }
    );

    const refillPath = 'refillLogs';
    const refillQuery = query(
      collection(db, refillPath),
      where('hospitalId', '==', HOSPITAL_ID),
      limit(60)
    );
    const unsubRefills = onSnapshot(
      refillQuery,
      (snapshot) => {
        const rows = snapshot.docs
          .map((d) => d.data() as RefillLog)
          .sort((a, b) => b.refillDate.localeCompare(a.refillDate));
        setCloudRefills(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, refillPath);
      }
    );

    const settingsPath = `hospitalSettings/${HOSPITAL_ID}`;
    const unsubSettings = onSnapshot(
      doc(db, 'hospitalSettings', HOSPITAL_ID),
      (snap) => {
        if (snap.exists()) {
          setCloudSettings(snap.data() as HospitalSettings);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, settingsPath);
      }
    );

    return () => {
      unsubGen();
      unsubInsp();
      unsubRefills();
      unsubSettings();
    };
  }, [authReady, user, staffReady, isSuspended, canAccessGenerators]);

  // Admin-only live subscriptions to staff directory & roleInvites
  useEffect(() => {
    if (!authReady || !user || !staffReady || !isAdmin || isSuspended) {
      setStaffList([]);
      setRoleInvites([]);
      setStaffDirectoryError(null);
      return;
    }

    setStaffDirectoryError(null);

    const staffQuery = query(
      collection(db, 'staff'),
      where('hospitalId', '==', HOSPITAL_ID),
      limit(300)
    );
    const unsubStaff = onSnapshot(
      staffQuery,
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const raw = d.data() as StaffProfile;
            return { ...raw, uid: raw.uid || d.id, status: raw.status || 'active' };
          })
          .sort((a, b) => {
            if (a.status !== b.status) {
              return a.status === 'suspended' ? -1 : 1;
            }
            return (a.email || '').localeCompare(b.email || '');
          });
        setStaffList(rows);
        setStaffDirectoryError(null);
      },
      (error) => {
        console.error('Failed to list staff directory:', {
          path: 'staff',
          userId: user.uid,
          error: error instanceof Error ? error.message : String(error),
        });
        setStaffDirectoryError('ไม่สามารถโหลดรายชื่อสมาชิกที่ลงทะเบียนได้ กรุณากดปุ่มรีเฟรชรายชื่อ');
      }
    );

    const inviteQuery = query(
      collection(db, 'roleInvites'),
      where('hospitalId', '==', HOSPITAL_ID),
      limit(300)
    );
    const unsubInvites = onSnapshot(
      inviteQuery,
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const raw = d.data() as RoleInvite;
            return { ...raw, id: raw.id || d.id };
          })
          .sort((a, b) => (a.email || '').localeCompare(b.email || ''));
        setRoleInvites(rows);
      },
      (error) => {
        console.error('Failed to list roleInvites:', {
          path: 'roleInvites',
          userId: user.uid,
          error: error instanceof Error ? error.message : String(error),
        });
        setStaffDirectoryError('ไม่สามารถโหลดรายการกำหนดสิทธิ์ล่วงหน้าได้ กรุณากดปุ่มรีเฟรชรายชื่อ');
      }
    );

    return () => {
      unsubStaff();
      unsubInvites();
    };
  }, [authReady, user, staffReady, isAdmin, isSuspended]);

  const refreshStaffDirectory = useCallback(async () => {
    if (!user || !isAdmin || isSuspended) return false;
    setRefreshingStaff(true);
    setStaffDirectoryError(null);
    try {
      const [staffSnap, inviteSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'staff'),
            where('hospitalId', '==', HOSPITAL_ID),
            limit(300)
          )
        ),
        getDocs(
          query(
            collection(db, 'roleInvites'),
            where('hospitalId', '==', HOSPITAL_ID),
            limit(300)
          )
        ),
      ]);
      const staffRows = staffSnap.docs
        .map((d) => {
          const raw = d.data() as StaffProfile;
          return { ...raw, uid: raw.uid || d.id, status: raw.status || 'active' };
        })
        .sort((a, b) => {
          if (a.status !== b.status) {
            return a.status === 'suspended' ? -1 : 1;
          }
          return (a.email || '').localeCompare(b.email || '');
        });
      const inviteRows = inviteSnap.docs
        .map((d) => {
          const raw = d.data() as RoleInvite;
          return { ...raw, id: raw.id || d.id };
        })
        .sort((a, b) => (a.email || '').localeCompare(b.email || ''));
      setStaffList(staffRows);
      setRoleInvites(inviteRows);
      showToast(
        'success',
        `โหลดรายชื่อล่าสุดแล้ว: ลงทะเบียน ${staffRows.length} บัญชี · สิทธิ์ล่วงหน้า ${inviteRows.length} รายการ`
      );
      return true;
    } catch (error) {
      console.error('Failed to refresh staff directory:', {
        userId: user.uid,
        error: error instanceof Error ? error.message : String(error),
      });
      setStaffDirectoryError('รีเฟรชรายชื่อไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่');
      showToast('error', 'รีเฟรชรายชื่อไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      return false;
    } finally {
      setRefreshingStaff(false);
    }
  }, [user, isAdmin, isSuspended, showToast]);

  const isCloudConnected = Boolean(user && staffReady && !isSuspended);
  const needsCloudSeed = isCloudConnected && hasLoadedCloudGenerators && cloudGenerators.length === 0;

  const generators = useMemo(() => {
    if (isCloudConnected && cloudGenerators.length > 0) {
      return [...cloudGenerators].sort(compareByUnitAndCode);
    }
    return [...localGenerators].sort(compareByUnitAndCode);
  }, [isCloudConnected, cloudGenerators, localGenerators]);

  const inspections = useMemo(() => {
    if (isCloudConnected && cloudGenerators.length > 0) {
      return cloudInspections;
    }
    return localInspections;
  }, [isCloudConnected, cloudGenerators.length, cloudInspections, localInspections]);

  const refills = useMemo(() => {
    if (isCloudConnected && cloudGenerators.length > 0) {
      return cloudRefills;
    }
    return localRefills;
  }, [isCloudConnected, cloudGenerators.length, cloudRefills, localRefills]);

  const settings = useMemo(() => {
    if (isCloudConnected && cloudSettings) {
      return cloudSettings;
    }
    return localSettings;
  }, [isCloudConnected, cloudSettings, localSettings]);

  const mapFirebaseAuthError = useCallback((error: unknown): string => {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    switch (code) {
      case 'auth/operation-not-allowed':
        return 'ยังไม่ได้เปิดใช้งานวิธีเข้าสู่ระบบด้วยอีเมล/รหัสผ่านใน Firebase Console (ไปที่ Authentication → Sign-in method → เปิด Email/Password)';
      case 'auth/email-already-in-use':
        return 'ชื่อผู้ใช้หรืออีเมลนี้มีบัญชีในระบบแล้ว กรุณาเข้าสู่ระบบหรือใช้ชื่อผู้ใช้อื่น';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'ชื่อผู้ใช้/อีเมล หรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง';
      case 'auth/weak-password':
        return 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร';
      case 'auth/invalid-email':
        return 'รูปแบบอีเมลหรือชื่อผู้ใช้ไม่ถูกต้อง';
      case 'auth/too-many-requests':
        return 'ลองเข้าสู่ระบบผิดหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่';
      case 'auth/unauthorized-domain':
        return 'โดเมนนี้ยังไม่ได้เพิ่มใน Authorized domains ของ Firebase Console (Authentication → Settings → Authorized domains)';
      case 'auth/popup-closed-by-user':
        return 'ปิดหน้าต่างเข้าสู่ระบบ Google ก่อนดำเนินการเสร็จสิ้น';
      default:
        return 'ไม่สามารถดำเนินการเข้าสู่ระบบได้ กรุณาลองใหม่อีกครั้ง';
    }
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const handleSignIn = useCallback(async () => {
    setSignInBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('success', 'เข้าสู่ระบบด้วย Google สำเร็จ');
    } catch (error) {
      console.error('Sign-in error:', error);
      const msg = mapFirebaseAuthError(error);
      setAuthError(msg);
      showToast('error', msg);
    } finally {
      setSignInBusy(false);
    }
  }, [mapFirebaseAuthError, showToast]);

  const handleSignInWithPassword = useCallback(
    async (identifier: string, password: string) => {
      setAuthError(null);
      const normalized = normalizeAuthIdentifier(identifier);
      if (normalized.error || !normalized.email) {
        setAuthError(normalized.error || 'กรุณากรอกชื่อผู้ใช้หรืออีเมล');
        return false;
      }
      if (!password || password.length < 6) {
        setAuthError('กรุณากรอกรหัสผ่านอย่างน้อย 6 ตัวอักษร');
        return false;
      }

      setSignInBusy(true);
      try {
        await signInWithEmailAndPassword(auth, normalized.email, password);
        showToast('success', 'เข้าสู่ระบบสำเร็จ กำลังโหลดข้อมูลโรงพยาบาลสุรินทร์');
        return true;
      } catch (error) {
        console.error('Password sign-in error:', error);
        const msg = mapFirebaseAuthError(error);
        setAuthError(msg);
        return false;
      } finally {
        setSignInBusy(false);
      }
    },
    [mapFirebaseAuthError, showToast]
  );

  const handleRegisterWithPassword = useCallback(
    async (params: {
      fullName: string;
      department: string;
      identifier: string;
      password: string;
    }) => {
      setAuthError(null);
      const cleanName = sanitizeText(params.fullName, FIELD_LIMITS.inspectorName);
      const cleanDept = sanitizeText(
        params.department || 'กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์',
        FIELD_LIMITS.department
      );
      if (!cleanName || cleanName.length < 2) {
        setAuthError('กรุณากรอกชื่อ-นามสกุลผู้ใช้งาน');
        return false;
      }
      const normalized = normalizeAuthIdentifier(params.identifier);
      if (normalized.error || !normalized.email) {
        setAuthError(normalized.error || 'ชื่อผู้ใช้หรืออีเมลไม่ถูกต้อง');
        return false;
      }
      if (!params.password || params.password.length < 6) {
        setAuthError('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
        return false;
      }

      setSignInBusy(true);
      pendingRegistrationRef.current = {
        displayName: cleanName,
        department: cleanDept,
      };
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          normalized.email,
          params.password
        );
        try {
          await updateProfile(cred.user, { displayName: cleanName });
        } catch (profileErr) {
          console.warn('Could not update auth displayName immediately:', profileErr);
        }
        try {
          await cred.user.getIdToken(true);
        } catch {
          // Keep proceeding with the issued session token
        }
        showToast('success', 'สร้างบัญชีเรียบร้อยแล้ว กำลังตรวจสอบสิทธิ์การเข้าใช้งาน');
        return true;
      } catch (error) {
        pendingRegistrationRef.current = null;
        console.error('Registration error:', error);
        const msg = mapFirebaseAuthError(error);
        setAuthError(msg);
        return false;
      } finally {
        setSignInBusy(false);
      }
    },
    [mapFirebaseAuthError, showToast]
  );

  const handleResetPassword = useCallback(
    async (identifier: string) => {
      setAuthError(null);
      const trimmed = identifier.trim().toLowerCase();
      if (!trimmed || !trimmed.includes('@')) {
        setAuthError('การรีเซ็ตรหัสผ่านทางอีเมลใช้ได้เฉพาะบัญชีที่สมัครด้วยอีเมลจริง (หากสมัครด้วยชื่อผู้ใช้ กรุณาติดต่อผู้ดูแลระบบ)');
        return false;
      }
      setSignInBusy(true);
      try {
        await sendPasswordResetEmail(auth, trimmed);
        showToast('success', `ส่งลิงก์ตั้งรหัสผ่านใหม่ไปยัง ${trimmed} แล้ว`);
        return true;
      } catch (error) {
        console.error('Reset password error:', error);
        const msg = mapFirebaseAuthError(error);
        setAuthError(msg);
        return false;
      } finally {
        setSignInBusy(false);
      }
    },
    [mapFirebaseAuthError, showToast]
  );

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      setAuthError(null);
      showToast('info', 'ออกจากระบบแล้ว');
    } catch (error) {
      console.error('Sign-out error:', error);
    }
  }, [showToast]);

  const seedInitialGenerators = useCallback(async () => {
    if (!user || !staffReady || !permissions.canSeedDatabase) {
      showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่นำเข้าทะเบียนตั้งต้นได้');
      return;
    }
    setActionBusy(true);
    try {
      const batch = writeBatch(db);
      for (const gen of INITIAL_SURIN_GENERATORS) {
        const ref = doc(db, 'generators', gen.id);
        batch.set(ref, {
          ...gen,
          updatedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const settingsRef = doc(db, 'hospitalSettings', HOSPITAL_ID);
      batch.set(settingsRef, {
        ...DEFAULT_HOSPITAL_SETTINGS,
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast('success', 'นำเข้าทะเบียนเครื่องกำเนิดไฟฟ้าทั้ง 10 เครื่องลงฐานข้อมูลเรียบร้อยแล้ว');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'generators');
    } finally {
      setActionBusy(false);
    }
  }, [user, staffReady, permissions.canSeedDatabase, showToast]);

  const missingHistoricalCount = useMemo(() => {
    if (!isCloudConnected || cloudGenerators.length === 0) return 0;
    const existingIds = new Set(cloudInspections.map((r) => r.id));
    return HISTORICAL_INSPECTIONS.filter((r) => !existingIds.has(r.id)).length;
  }, [isCloudConnected, cloudGenerators.length, cloudInspections]);

  const legacyInspectionsCount = useMemo(() => {
    const histIds = new Set(HISTORICAL_INSPECTIONS.map((r) => r.id));
    return inspections.filter((r) => !histIds.has(r.id)).length;
  }, [inspections]);

  const clearCloudInspectionsInternal = useCallback(async (): Promise<number> => {
    let deletedCount = 0;
    while (true) {
      const snap = await getDocs(
        query(collection(db, 'inspections'), where('hospitalId', '==', HOSPITAL_ID), limit(300))
      );
      if (snap.empty) break;

      const ops: Array<{ col: 'inspections' | 'inspectionPhotos'; id: string }> = [];
      for (const d of snap.docs) {
        const data = d.data() as InspectionRecord;
        if (Array.isArray(data.photoIds)) {
          for (const pid of data.photoIds) {
            if (pid) ops.push({ col: 'inspectionPhotos', id: pid });
          }
        }
        ops.push({ col: 'inspections', id: d.id });
        deletedCount += 1;
      }

      const CHUNK = 150;
      for (let i = 0; i < ops.length; i += CHUNK) {
        const batch = writeBatch(db);
        for (const op of ops.slice(i, i + CHUNK)) {
          batch.delete(doc(db, op.col, op.id));
        }
        await batch.commit();
      }
    }
    return deletedCount;
  }, []);

  const deleteInspection = useCallback(
    async (inspectionId: string) => {
      if (!permissions.canDeleteInspections) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ลบรายการตรวจเช็กได้');
        return false;
      }
      const target = inspections.find((r) => r.id === inspectionId);

      if (isCloudConnected && user) {
        setActionBusy(true);
        try {
          const batch = writeBatch(db);
          if (target?.photoIds && target.photoIds.length > 0) {
            for (const pid of target.photoIds) {
              batch.delete(doc(db, 'inspectionPhotos', pid));
            }
          }
          batch.delete(doc(db, 'inspections', inspectionId));
          await batch.commit();
          showToast('success', 'ลบรายการตรวจเช็กเรียบร้อยแล้ว');
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `inspections/${inspectionId}`);
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalInspections((prev) => prev.filter((r) => r.id !== inspectionId));
      showToast('success', 'ลบรายการตรวจเช็กออกจากโหมดตัวอย่างแล้ว');
      return true;
    },
    [permissions.canDeleteInspections, inspections, isCloudConnected, user, showToast]
  );

  const deleteAllInspections = useCallback(async () => {
    if (!permissions.canDeleteInspections) {
      showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ลบข้อมูลทั้งหมดได้');
      return false;
    }

    if (isCloudConnected && user) {
      setActionBusy(true);
      try {
        const deleted = await clearCloudInspectionsInternal();
        showToast(
          'success',
          deleted > 0
            ? `ลบข้อมูลการตรวจเช็กเก่าทั้งหมด (${deleted} รายการ) เรียบร้อยแล้ว`
            : 'ไม่มีข้อมูลการตรวจเช็กในฐานข้อมูล'
        );
        return true;
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, 'inspections');
        return false;
      } finally {
        setActionBusy(false);
      }
    }

    setLocalInspections([]);
    showToast('success', 'ลบข้อมูลการตรวจเช็กทั้งหมดในโหมดตัวอย่างแล้ว');
    return true;
  }, [permissions.canDeleteInspections, isCloudConnected, user, clearCloudInspectionsInternal, showToast]);

  const importInspectionsBatch = useCallback(
    async (
      records: InspectionRecord[],
      updateGeneratorsLatest = false,
      replaceExisting = false
    ) => {
      if (!permissions.canInspect) {
        showToast('error', 'บัญชีของคุณไม่มีสิทธิ์นำเข้าข้อมูลตรวจเช็ก');
        return false;
      }
      if (replaceExisting && !permissions.canDeleteInspections) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ลบข้อมูลเก่าเพื่อแทนที่ได้');
        return false;
      }
      if (records.length === 0) {
        showToast('info', 'ไม่มีรายการใหม่ที่ต้องนำเข้า');
        return false;
      }

      if (isCloudConnected && user) {
        if (cloudGenerators.length === 0 && !permissions.canSeedDatabase) {
          showToast('error', 'กรุณาให้ผู้ดูแลระบบนำเข้าทะเบียนเครื่องทั้ง 10 เครื่องก่อน');
          return false;
        }

        setActionBusy(true);
        try {
          // Ensure generators exist in cloud before creating inspection records (required by firestore.rules)
          if (cloudGenerators.length === 0 && permissions.canSeedDatabase) {
            const seedBatch = writeBatch(db);
            for (const gen of INITIAL_SURIN_GENERATORS) {
              seedBatch.set(doc(db, 'generators', gen.id), {
                ...gen,
                updatedByUid: user.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            seedBatch.set(doc(db, 'hospitalSettings', HOSPITAL_ID), {
              ...DEFAULT_HOSPITAL_SETTINGS,
              updatedByUid: user.uid,
              updatedAt: serverTimestamp(),
            });
            await seedBatch.commit();
          }

          let deletedCount = 0;
          if (replaceExisting) {
            deletedCount = await clearCloudInspectionsInternal();
          }

          const existingIds = replaceExisting
            ? new Set<string>()
            : new Set(cloudInspections.map((r) => r.id));
          const toCreate = records.filter((r) => !existingIds.has(r.id));

          if (toCreate.length === 0 && !replaceExisting) {
            showToast('info', 'ข้อมูลชุดนี้มีอยู่ในฐานข้อมูลครบถ้วนแล้ว');
            return true;
          }

          const CHUNK_SIZE = 150;
          for (let i = 0; i < toCreate.length; i += CHUNK_SIZE) {
            const chunk = toCreate.slice(i, i + CHUNK_SIZE);
            const batch = writeBatch(db);
            for (const rec of chunk) {
              batch.set(doc(db, 'inspections', rec.id), {
                ...rec,
                inspectorUid: user.uid,
                acknowledgedStatus: 'pending',
                acknowledgedBy: '',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
          }

          if (updateGeneratorsLatest && toCreate.length > 0) {
            const latestByGen = new Map<string, InspectionRecord>();
            for (const rec of toCreate) {
              const prev = latestByGen.get(rec.generatorId);
              if (
                !prev ||
                `${rec.inspectionDate} ${rec.inspectionTime}` >
                  `${prev.inspectionDate} ${prev.inspectionTime}`
              ) {
                latestByGen.set(rec.generatorId, rec);
              }
            }
            if (latestByGen.size > 0) {
              const genBatch = writeBatch(db);
              for (const [genId, rec] of latestByGen.entries()) {
                const checkedDisplay = `${Number(rec.inspectionDate.slice(8, 10))}/${Number(
                  rec.inspectionDate.slice(5, 7)
                )}/${rec.inspectionDate.slice(0, 4)}, ${rec.inspectionTime}:00`;
                genBatch.update(doc(db, 'generators', genId), {
                  currentFuelLiters: rec.remainingFuelLiters,
                  fuelPercent: rec.fuelPercent,
                  fuelStatus: rec.fuelStatus,
                  machineStatus: rec.machineStatus,
                  lastCheckedAt: sanitizeText(checkedDisplay, FIELD_LIMITS.lastCheckedAt),
                  lastInspectorName: sanitizeText(rec.inspectorName, FIELD_LIMITS.inspectorName),
                  notes: sanitizeText(
                    rec.issueDetails || 'ตรวจเช็กปกติตามรอบล่าสุด (นำเข้าข้อมูลย้อนหลัง)',
                    FIELD_LIMITS.notes
                  ),
                  updatedByUid: user.uid,
                  updatedAt: serverTimestamp(),
                });
              }
              await genBatch.commit();
            }
          }

          showToast(
            'success',
            replaceExisting
              ? `ลบข้อมูลเก่า (${deletedCount} รายการ) และนำเข้าข้อมูลใหม่ ${toCreate.length} รายการเรียบร้อยแล้ว`
              : `นำเข้าประวัติตรวจเช็ก ${toCreate.length} รายการลงฐานข้อมูล Firebase เรียบร้อยแล้ว`
          );
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'inspections');
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      // Local preview merge or replace
      if (replaceExisting) {
        setLocalInspections(records);
        showToast('success', `ล้างข้อมูลเก่าและนำเข้าประวัติใหม่ ${records.length} รายการในโหมดตัวอย่างแล้ว`);
      } else {
        setLocalInspections((prev) => {
          const existingIds = new Set(prev.map((r) => r.id));
          const additions = records.filter((r) => !existingIds.has(r.id));
          return [...additions, ...prev];
        });
        showToast('success', `นำเข้าประวัติ ${records.length} รายการในโหมดตัวอย่างแล้ว`);
      }
      return true;
    },
    [
      permissions.canInspect,
      permissions.canDeleteInspections,
      permissions.canSeedDatabase,
      isCloudConnected,
      cloudGenerators.length,
      user,
      cloudInspections,
      clearCloudInspectionsInternal,
      showToast,
    ]
  );

  const importHistoricalInspections = useCallback(async () => {
    const existingIds = new Set(cloudInspections.map((r) => r.id));
    const missing = HISTORICAL_INSPECTIONS.filter((r) => !existingIds.has(r.id));
    return importInspectionsBatch(missing, false, false);
  }, [cloudInspections, importInspectionsBatch]);

  const replaceAllWithHistoricalInspections = useCallback(async () => {
    return importInspectionsBatch(HISTORICAL_INSPECTIONS, true, true);
  }, [importInspectionsBatch]);

  const submitInspection = useCallback(
    async (payload: NewInspectionPayload) => {
      if (!permissions.canInspect) {
        showToast('error', 'บัญชีของคุณไม่มีสิทธิ์บันทึกการตรวจเช็ก (สิทธิ์ผู้ดูรายงานเท่านั้น)');
        return false;
      }

      const targetGen = generators.find((g) => g.id === payload.generatorId);
      if (!targetGen) {
        showToast('error', 'ไม่พบข้อมูลเครื่องกำเนิดไฟฟ้าที่เลือก');
        return false;
      }

      const safeRemaining = clampNumber(payload.remainingFuelLiters, 0, 100000);
      const calc = calculateFuelMetrics(targetGen.tankCapacityLiters, safeRemaining, {
        sufficient: targetGen.sufficientThreshold || settings.sufficientThreshold,
        watch: targetGen.watchThreshold || settings.watchThreshold,
        refill: targetGen.refillThreshold || settings.refillThreshold,
      });

      const id = `insp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const checkedDisplay = `${Number(payload.inspectionDate.slice(8, 10))}/${Number(
        payload.inspectionDate.slice(5, 7)
      )}/${payload.inspectionDate.slice(0, 4)}, ${payload.inspectionTime}:00`;

      const incomingPhotos = (payload.photos || [])
        .filter(
          (p) =>
            p.dataUrl &&
            p.dataUrl.length >= 30 &&
            p.dataUrl.length <= FIELD_LIMITS.photoDataUrl &&
            /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.dataUrl)
        )
        .slice(0, FIELD_LIMITS.maxPhotosPerInspection);

      const preparedPhotos: InspectionPhoto[] = incomingPhotos.map((p, idx) => ({
        id: `photo-${id}-${idx + 1}`,
        hospitalId: HOSPITAL_ID,
        inspectionId: id,
        generatorId: targetGen.id,
        fileName: sanitizeText(p.fileName || `photo-${idx + 1}.jpg`, FIELD_LIMITS.photoFileName),
        caption: sanitizeText(p.caption || '', FIELD_LIMITS.photoCaption),
        mimeType: p.mimeType,
        dataUrl: p.dataUrl,
        uploadedByUid: user?.uid || 'local-preview',
      }));

      const photoIds = preparedPhotos.map((p) => p.id);

      const recordBase: InspectionRecord = {
        id,
        hospitalId: HOSPITAL_ID,
        generatorId: targetGen.id,
        generatorName: sanitizeText(targetGen.name, FIELD_LIMITS.name),
        building: sanitizeText(targetGen.building, FIELD_LIMITS.building),
        powerRating: sanitizeText(targetGen.powerRating, FIELD_LIMITS.powerRating),
        brand: sanitizeText(targetGen.brand || 'ยังไม่ระบุยี่ห้อ', FIELD_LIMITS.brand),
        inspectorName: sanitizeText(payload.inspectorName, FIELD_LIMITS.inspectorName),
        inspectorUid: user?.uid || 'local-preview',
        inspectionDate: payload.inspectionDate,
        inspectionTime: payload.inspectionTime,
        inspectionFrequency: payload.inspectionFrequency,
        machineStatus: payload.machineStatus,
        tankCapacityLiters: targetGen.tankCapacityLiters,
        remainingFuelLiters: safeRemaining,
        fuelPercent: calc.percent,
        tankCondition: payload.tankCondition,
        leakCheck: payload.leakCheck,
        gaugeCheck: payload.gaugeCheck,
        pipeJointCheck: payload.pipeJointCheck,
        waterContamination: payload.waterContamination,
        areaCleanliness: payload.areaCleanliness,
        voltageOutputV:
          payload.voltageOutputV === null ? null : clampNumber(payload.voltageOutputV, 0, 1000),
        frequencyHz:
          payload.frequencyHz === null ? null : clampNumber(payload.frequencyHz, 0, 100),
        batteryVoltageV:
          payload.batteryVoltageV === null ? null : clampNumber(payload.batteryVoltageV, 0, 60),
        runningHours:
          payload.runningHours === null ? null : clampNumber(payload.runningHours, 0, 500000),
        coolantTempC:
          payload.coolantTempC === null ? null : clampNumber(payload.coolantTempC, 0, 150),
        oilPressureBar:
          payload.oilPressureBar === null ? null : clampNumber(payload.oilPressureBar, 0, 20),
        voltageCheck: payload.voltageCheck,
        batteryCondition: payload.batteryCondition,
        batteryChargerCheck: payload.batteryChargerCheck,
        engineOilLevel: payload.engineOilLevel,
        coolantLevel: payload.coolantLevel,
        beltHoseCheck: payload.beltHoseCheck,
        atsModeCheck: payload.atsModeCheck,
        airExhaustCheck: payload.airExhaustCheck,
        testRunStatus: payload.testRunStatus,
        fuelStatus: calc.status,
        overallResult: payload.overallResult,
        issueDetails: sanitizeText(payload.issueDetails, FIELD_LIMITS.issueDetails),
        correctiveAction: sanitizeText(payload.correctiveAction, FIELD_LIMITS.correctiveAction),
        photoEvidenceNote: sanitizeText(payload.photoEvidenceNote, FIELD_LIMITS.photoEvidenceNote),
        photoUrl: getSafeHttpUrl(payload.photoUrl),
        photoIds,
        acknowledgedBy: '',
        acknowledgedStatus: 'pending',
      };

      const cachePreparedPhotos = () => {
        if (preparedPhotos.length === 0) return;
        const additions: Record<string, InspectionPhoto> = {};
        for (const ph of preparedPhotos) {
          additions[ph.id] = ph;
        }
        photoCacheRef.current = { ...photoCacheRef.current, ...additions };
        setPhotoCache((prev) => ({ ...prev, ...additions }));
      };

      if (isCloudConnected && cloudGenerators.length > 0 && user) {
        setActionBusy(true);
        try {
          const batch = writeBatch(db);
          const inspRef = doc(db, 'inspections', id);
          batch.set(inspRef, {
            ...recordBase,
            inspectorUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          for (const ph of preparedPhotos) {
            batch.set(doc(db, 'inspectionPhotos', ph.id), {
              ...ph,
              uploadedByUid: user.uid,
              createdAt: serverTimestamp(),
            });
          }

          const genRef = doc(db, 'generators', targetGen.id);
          batch.update(genRef, {
            currentFuelLiters: safeRemaining,
            fuelPercent: calc.percent,
            fuelStatus: calc.status,
            machineStatus: payload.machineStatus,
            lastCheckedAt: sanitizeText(checkedDisplay, FIELD_LIMITS.lastCheckedAt),
            lastInspectorName: sanitizeText(payload.inspectorName, FIELD_LIMITS.inspectorName),
            notes: sanitizeText(
              payload.issueDetails || targetGen.notes || 'ตรวจเช็กตามรอบปกติ',
              FIELD_LIMITS.notes
            ),
            updatedByUid: user.uid,
            updatedAt: serverTimestamp(),
          });

          await batch.commit();
          cachePreparedPhotos();
          const photoMsg =
            preparedPhotos.length > 0 ? ` พร้อมรูปถ่าย ${preparedPhotos.length} รูป` : '';
          showToast(
            'success',
            `บันทึกผลตรวจ ${targetGen.name} (${targetGen.building})${photoMsg} ลงฐานข้อมูลแล้ว — คงเหลือ ${calc.percent}%`
          );
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `inspections/${id}`);
        } finally {
          setActionBusy(false);
        }
      }

      cachePreparedPhotos();
      setLocalInspections((prev) => [recordBase, ...prev]);
      setLocalGenerators((prev) =>
        prev.map((g) =>
          g.id === targetGen.id
            ? {
                ...g,
                currentFuelLiters: safeRemaining,
                fuelPercent: calc.percent,
                fuelStatus: calc.status,
                machineStatus: payload.machineStatus,
                lastCheckedAt: checkedDisplay,
                lastInspectorName: recordBase.inspectorName,
                notes: recordBase.issueDetails || g.notes,
              }
            : g
        )
      );
      showToast(
        'success',
        `บันทึกผลตรวจ ${targetGen.name} ชั่วคราวแล้ว (กรุณานำเข้าทะเบียนตั้งต้น 10 เครื่องลงฐานข้อมูลเพื่อบันทึกถาวร)`
      );
      return true;
    },
    [permissions.canInspect, generators, settings, user, isCloudConnected, cloudGenerators.length, showToast]
  );

  const loadInspectionPhotos = useCallback(
    async (photoIds: string[]): Promise<InspectionPhoto[]> => {
      if (!photoIds || photoIds.length === 0) return [];
      const uniqueIds = Array.from(new Set(photoIds)).slice(0, 12);
      const missingIds = uniqueIds.filter((pid) => !photoCacheRef.current[pid]);

      if (missingIds.length > 0 && isCloudConnected && user) {
        const fetchedEntries: Record<string, InspectionPhoto> = {};
        await Promise.all(
          missingIds.map(async (pid) => {
            try {
              const snap = await getDoc(doc(db, 'inspectionPhotos', pid));
              if (snap.exists()) {
                fetchedEntries[pid] = snap.data() as InspectionPhoto;
              }
            } catch (error) {
              handleFirestoreError(error, OperationType.GET, `inspectionPhotos/${pid}`);
            }
          })
        );
        if (Object.keys(fetchedEntries).length > 0) {
          photoCacheRef.current = { ...photoCacheRef.current, ...fetchedEntries };
          setPhotoCache((prev) => ({ ...prev, ...fetchedEntries }));
        }
      }

      return uniqueIds
        .map((pid) => photoCacheRef.current[pid])
        .filter((item): item is InspectionPhoto => Boolean(item));
    },
    [isCloudConnected, user]
  );

  const recordRefill = useCallback(
    async (payload: NewRefillPayload) => {
      if (!permissions.canRefill) {
        showToast('error', 'บัญชีของคุณไม่มีสิทธิ์บันทึกการเติมน้ำมัน');
        return false;
      }

      const targetGen = generators.find((g) => g.id === payload.generatorId);
      if (!targetGen) return false;

      const added = clampNumber(payload.litersAdded, 1, 50000);
      const beforeLiters = targetGen.currentFuelLiters;
      const afterLiters = clampNumber(beforeLiters + added, 0, 100000);
      const calc = calculateFuelMetrics(targetGen.tankCapacityLiters, afterLiters, {
        sufficient: targetGen.sufficientThreshold || settings.sufficientThreshold,
        watch: targetGen.watchThreshold || settings.watchThreshold,
        refill: targetGen.refillThreshold || settings.refillThreshold,
      });

      const id = `refill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nowDisplay = formatThaiDateTimeNow().display;

      const refillDoc: RefillLog = {
        id,
        hospitalId: HOSPITAL_ID,
        generatorId: targetGen.id,
        generatorName: sanitizeText(targetGen.name, FIELD_LIMITS.name),
        building: sanitizeText(targetGen.building, FIELD_LIMITS.building),
        refillDate: payload.refillDate,
        litersAdded: added,
        beforeLiters,
        afterLiters,
        recordedByName: sanitizeText(payload.recordedByName, FIELD_LIMITS.inspectorName),
        recordedByUid: user?.uid || 'local-preview',
        notes: sanitizeText(payload.notes, FIELD_LIMITS.notes),
      };

      if (isCloudConnected && cloudGenerators.length > 0 && user) {
        setActionBusy(true);
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'refillLogs', id), {
            ...refillDoc,
            recordedByUid: user.uid,
            createdAt: serverTimestamp(),
          });
          batch.update(doc(db, 'generators', targetGen.id), {
            currentFuelLiters: afterLiters,
            fuelPercent: calc.percent,
            fuelStatus: calc.status,
            lastCheckedAt: nowDisplay,
            lastInspectorName: refillDoc.recordedByName,
            notes: sanitizeText(
              `เติมน้ำมันเพิ่ม ${added.toLocaleString()} ลิตร (${payload.refillDate})`,
              FIELD_LIMITS.notes
            ),
            updatedByUid: user.uid,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          showToast('success', `บันทึกการเติมน้ำมัน ${targetGen.name} +${added.toLocaleString()} ลิตร เรียบร้อย`);
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `refillLogs/${id}`);
        } finally {
          setActionBusy(false);
        }
      }

      setLocalRefills((prev) => [refillDoc, ...prev]);
      setLocalGenerators((prev) =>
        prev.map((g) =>
          g.id === targetGen.id
            ? {
                ...g,
                currentFuelLiters: afterLiters,
                fuelPercent: calc.percent,
                fuelStatus: calc.status,
                lastCheckedAt: nowDisplay,
                lastInspectorName: refillDoc.recordedByName,
              }
            : g
        )
      );
      showToast('success', `บันทึกการเติมน้ำมัน ${targetGen.name} ชั่วคราวแล้ว`);
      return true;
    },
    [permissions.canRefill, generators, settings, user, isCloudConnected, cloudGenerators.length, showToast]
  );

  const updateGeneratorSpec = useCallback(
    async (generatorId: string, updates: GeneratorSpecUpdate) => {
      if (!permissions.canEditSpecs) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่แก้ไขสเปกความจุถัง ยี่ห้อ และชื่ออาคารได้');
        return false;
      }

      const targetGen = generators.find((g) => g.id === generatorId);
      if (!targetGen) return false;

      const safeCap = clampNumber(updates.tankCapacityLiters, 1, 100000);
      const safeFuel = clampNumber(updates.currentFuelLiters, 0, 100000);
      const calc = calculateFuelMetrics(safeCap, safeFuel, {
        sufficient: updates.sufficientThreshold,
        watch: updates.watchThreshold,
        refill: updates.refillThreshold,
      });

      const nowDisplay = formatThaiDateTimeNow().display;

      if (isCloudConnected && cloudGenerators.length > 0 && user) {
        setActionBusy(true);
        try {
          await updateDoc(doc(db, 'generators', generatorId), {
            building: sanitizeText(updates.building, FIELD_LIMITS.building),
            powerRating: sanitizeText(updates.powerRating, FIELD_LIMITS.powerRating),
            brand: sanitizeText(updates.brand || 'ยังไม่ระบุยี่ห้อ', FIELD_LIMITS.brand),
            tankCapacityLiters: safeCap,
            currentFuelLiters: safeFuel,
            fuelPercent: calc.percent,
            fuelStatus: calc.status,
            machineStatus: updates.machineStatus,
            lastCheckedAt: nowDisplay,
            lastInspectorName: sanitizeText(
              staffProfile?.displayName || user.displayName || 'ผู้ดูแลระบบ',
              FIELD_LIMITS.inspectorName
            ),
            sufficientThreshold: clampNumber(updates.sufficientThreshold, 1, 100),
            watchThreshold: clampNumber(updates.watchThreshold, 1, updates.sufficientThreshold - 1),
            refillThreshold: clampNumber(updates.refillThreshold, 1, updates.watchThreshold - 1),
            notes: sanitizeText(updates.notes, FIELD_LIMITS.notes),
            updatedByUid: user.uid,
            updatedAt: serverTimestamp(),
          });
          showToast('success', `อัปเดตข้อมูลทะเบียน ${targetGen.name} เรียบร้อยแล้ว`);
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `generators/${generatorId}`);
        } finally {
          setActionBusy(false);
        }
      }

      setLocalGenerators((prev) =>
        prev.map((g) =>
          g.id === generatorId
            ? {
                ...g,
                building: sanitizeText(updates.building, FIELD_LIMITS.building),
                powerRating: sanitizeText(updates.powerRating, FIELD_LIMITS.powerRating),
                brand: sanitizeText(updates.brand || 'ยังไม่ระบุยี่ห้อ', FIELD_LIMITS.brand),
                tankCapacityLiters: safeCap,
                currentFuelLiters: safeFuel,
                fuelPercent: calc.percent,
                fuelStatus: calc.status,
                machineStatus: updates.machineStatus,
                lastCheckedAt: nowDisplay,
                sufficientThreshold: updates.sufficientThreshold,
                watchThreshold: updates.watchThreshold,
                refillThreshold: updates.refillThreshold,
                notes: sanitizeText(updates.notes, FIELD_LIMITS.notes),
              }
            : g
        )
      );
      showToast('success', `อัปเดตข้อมูล ${targetGen.name} ชั่วคราวแล้ว`);
      return true;
    },
    [permissions.canEditSpecs, generators, isCloudConnected, cloudGenerators.length, user, staffProfile, showToast]
  );

  const addGenerator = useCallback(
    async (payload: NewGeneratorPayload) => {
      if (!permissions.canManageEquipment) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่เพิ่มเครื่องกำเนิดไฟฟ้าได้');
        return false;
      }

      const safeUnit = Math.round(clampNumber(payload.unitNumber, 1, 100));
      const safeCap = clampNumber(payload.tankCapacityLiters, 1, 100000);
      const safeFuel = clampNumber(payload.currentFuelLiters, 0, 100000);
      const safeSufficient = clampNumber(payload.sufficientThreshold || 75, 10, 100);
      const safeWatch = clampNumber(payload.watchThreshold || 50, 5, safeSufficient - 1);
      const safeRefill = clampNumber(payload.refillThreshold || 25, 1, safeWatch - 1);
      const calc = calculateFuelMetrics(safeCap, safeFuel, {
        sufficient: safeSufficient,
        watch: safeWatch,
        refill: safeRefill,
      });

      const baseId = `gen-${String(safeUnit).padStart(2, '0')}`;
      const idExists = generators.some((g) => g.id === baseId);
      const id = idExists
        ? `${baseId}-${Math.random().toString(36).slice(2, 6)}`
        : baseId;

      const cleanName = sanitizeText(
        payload.name || `เครื่องที่ ${safeUnit}`,
        FIELD_LIMITS.name
      );
      const cleanBuilding = sanitizeText(payload.building, FIELD_LIMITS.building);
      if (!cleanBuilding) {
        showToast('error', 'กรุณาระบุชื่ออาคารหรือสถานที่ติดตั้ง');
        return false;
      }

      const inspectorLabel = sanitizeText(
        staffProfile?.displayName || user?.displayName || 'ผู้ดูแลระบบ',
        FIELD_LIMITS.inspectorName
      );

      const newGen: Generator = {
        id,
        hospitalId: HOSPITAL_ID,
        unitNumber: safeUnit,
        name: cleanName,
        building: cleanBuilding,
        powerRating: sanitizeText(payload.powerRating || 'ไม่ระบุ kVA', FIELD_LIMITS.powerRating),
        brand: sanitizeText(payload.brand || 'ยังไม่ระบุยี่ห้อ', FIELD_LIMITS.brand),
        tankCapacityLiters: safeCap,
        currentFuelLiters: safeFuel,
        fuelPercent: calc.percent,
        fuelStatus: calc.status,
        machineStatus: payload.machineStatus,
        lastCheckedAt: safeFuel > 0 ? formatThaiDateTimeNow().display : '-',
        lastInspectorName: inspectorLabel,
        sufficientThreshold: safeSufficient,
        watchThreshold: safeWatch,
        refillThreshold: safeRefill,
        notes: sanitizeText(payload.notes, FIELD_LIMITS.notes),
        updatedByUid: user?.uid || 'local-preview',
      };

      if (isCloudConnected && user) {
        setActionBusy(true);
        try {
          await setDoc(doc(db, 'generators', id), {
            ...newGen,
            updatedByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          showToast('success', `เพิ่ม ${newGen.name} (${newGen.building}) ลงทะเบียนเรียบร้อยแล้ว`);
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `generators/${id}`);
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalGenerators((prev) =>
        [...prev, newGen].sort(compareByUnitAndCode)
      );
      showToast('success', `เพิ่ม ${newGen.name} ในโหมดตัวอย่างแล้ว`);
      return true;
    },
    [permissions.canManageEquipment, generators, staffProfile?.displayName, user, isCloudConnected, showToast]
  );

  const deleteGenerator = useCallback(
    async (generatorId: string, deleteRelatedHistory = false) => {
      if (!permissions.canManageEquipment) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ลบเครื่องกำเนิดไฟฟ้าได้');
        return false;
      }

      const targetGen = generators.find((g) => g.id === generatorId);
      if (!targetGen) return false;

      if (isCloudConnected && user && cloudGenerators.some((g) => g.id === generatorId)) {
        setActionBusy(true);
        try {
          if (deleteRelatedHistory) {
            const ops: Array<{ col: 'inspections' | 'inspectionPhotos' | 'refillLogs'; id: string }> = [];
            const inspSnap = await getDocs(
              query(
                collection(db, 'inspections'),
                where('hospitalId', '==', HOSPITAL_ID),
                limit(500)
              )
            );
            for (const d of inspSnap.docs) {
              const data = d.data() as InspectionRecord;
              if (data.generatorId !== generatorId) continue;
              if (Array.isArray(data.photoIds)) {
                for (const pid of data.photoIds) {
                  if (pid) ops.push({ col: 'inspectionPhotos', id: pid });
                }
              }
              ops.push({ col: 'inspections', id: d.id });
            }

            const refillSnap = await getDocs(
              query(
                collection(db, 'refillLogs'),
                where('hospitalId', '==', HOSPITAL_ID),
                limit(200)
              )
            );
            for (const d of refillSnap.docs) {
              const data = d.data() as RefillLog;
              if (data.generatorId === generatorId) {
                ops.push({ col: 'refillLogs', id: d.id });
              }
            }

            const CHUNK = 150;
            for (let i = 0; i < ops.length; i += CHUNK) {
              const batch = writeBatch(db);
              for (const op of ops.slice(i, i + CHUNK)) {
                batch.delete(doc(db, op.col, op.id));
              }
              await batch.commit();
            }
          }

          await deleteDoc(doc(db, 'generators', generatorId));
          showToast(
            'success',
            deleteRelatedHistory
              ? `ลบ ${targetGen.name} และประวัติที่เกี่ยวข้องทั้งหมดเรียบร้อยแล้ว`
              : `ลบ ${targetGen.name} ออกจากทะเบียนเรียบร้อยแล้ว`
          );
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `generators/${generatorId}`);
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalGenerators((prev) => prev.filter((g) => g.id !== generatorId));
      if (deleteRelatedHistory) {
        setLocalInspections((prev) => prev.filter((r) => r.generatorId !== generatorId));
        setLocalRefills((prev) => prev.filter((r) => r.generatorId !== generatorId));
      }
      showToast('success', `ลบ ${targetGen.name} ออกจากทะเบียนชั่วคราวแล้ว`);
      return true;
    },
    [permissions.canManageEquipment, generators, isCloudConnected, user, cloudGenerators, showToast]
  );

  const acknowledgeInspection = useCallback(
    async (inspectionId: string, supervisorName: string) => {
      if (!permissions.canAcknowledge) {
        showToast('error', 'เฉพาะหัวหน้างาน (Supervisor) หรือผู้ดูแลระบบ (Admin) เท่านั้นที่ลงชื่อรับทราบผลได้');
        return false;
      }

      const safeName = sanitizeText(
        supervisorName.trim() || staffProfile?.displayName || 'หัวหน้ากลุ่มงานโครงสร้างพื้นฐานฯ',
        FIELD_LIMITS.acknowledgedBy
      );

      if (!safeName) {
        showToast('error', 'กรุณาระบุชื่อผู้ลงชื่อรับทราบผล');
        return false;
      }

      if (isCloudConnected && cloudGenerators.length > 0 && user) {
        setActionBusy(true);
        try {
          await updateDoc(doc(db, 'inspections', inspectionId), {
            acknowledgedBy: safeName,
            acknowledgedStatus: 'acknowledged',
            updatedAt: serverTimestamp(),
          });
          showToast('success', 'ลงชื่อรับทราบผลการตรวจสอบเรียบร้อยแล้ว');
          return true;
        } catch (error) {
          console.error('Failed to acknowledge inspection:', {
            path: `inspections/${inspectionId}`,
            userId: auth.currentUser?.uid,
            error: error instanceof Error ? error.message : String(error),
          });
          const msg = error instanceof Error ? error.message : String(error);
          if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
            showToast('error', 'ไม่สามารถลงชื่อรับทราบผลได้: ไม่มีสิทธิ์หรือข้อมูลรายการเดิมไม่ตรงรูปแบบ');
          } else if (msg.includes('not-found') || msg.includes('No document to update')) {
            showToast('error', 'ไม่พบรายการตรวจเช็กนี้ในฐานข้อมูล กรุณารีเฟรชหน้าแล้วลองใหม่');
          } else {
            showToast('error', 'ลงชื่อรับทราบผลไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่');
          }
          return false;
        } finally {
          setActionBusy(false);
        }
      }

      setLocalInspections((prev) =>
        prev.map((item) =>
          item.id === inspectionId
            ? { ...item, acknowledgedBy: safeName, acknowledgedStatus: 'acknowledged' }
            : item
        )
      );
      showToast('success', 'ลงชื่อรับทราบผลการตรวจสอบเรียบร้อยแล้ว');
      return true;
    },
    [permissions.canAcknowledge, staffProfile?.displayName, isCloudConnected, cloudGenerators.length, user, showToast]
  );

  const saveHospitalSettings = useCallback(
    async (next: Omit<HospitalSettings, 'updatedByUid' | 'updatedAt'>) => {
      if (!permissions.canEditSettings) {
        showToast('error', 'เฉพาะหัวหน้างาน (Supervisor) หรือผู้ดูแลระบบ (Admin) เท่านั้นที่แก้ไขการตั้งค่าได้');
        return false;
      }

      if (isCloudConnected && user) {
        setActionBusy(true);
        try {
          const ref = doc(db, 'hospitalSettings', HOSPITAL_ID);
          const payload = {
            hospitalId: HOSPITAL_ID,
            hospitalName: sanitizeText(next.hospitalName, FIELD_LIMITS.hospitalName),
            departmentName: sanitizeText(next.departmentName, FIELD_LIMITS.departmentName),
            inspectionSchedule: next.inspectionSchedule,
            sufficientThreshold: clampNumber(next.sufficientThreshold, 10, 99),
            watchThreshold: clampNumber(next.watchThreshold, 5, next.sufficientThreshold - 1),
            refillThreshold: clampNumber(next.refillThreshold, 1, next.watchThreshold - 1),
            alertLineEnabled: Boolean(next.alertLineEnabled),
            alertEmailEnabled: Boolean(next.alertEmailEnabled),
            alertRecipientNote: sanitizeText(next.alertRecipientNote, FIELD_LIMITS.alertRecipientNote),
            updatedByUid: user.uid,
            updatedAt: serverTimestamp(),
          };
          await setDoc(ref, payload, { merge: false });
          showToast('success', 'บันทึกการตั้งค่ารอบตรวจเช็กและเกณฑ์แจ้งเตือนแล้ว');
          return true;
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `hospitalSettings/${HOSPITAL_ID}`);
        } finally {
          setActionBusy(false);
        }
      }

      setLocalSettings({ ...next, updatedByUid: 'local' });
      showToast('success', 'บันทึกการตั้งค่ารอบตรวจเช็กและเกณฑ์แจ้งเตือนชั่วคราวแล้ว');
      return true;
    },
    [permissions.canEditSettings, isCloudConnected, user, showToast]
  );

  const updateOwnProfile = useCallback(
    async (displayName: string, department: string) => {
      if (!user || !staffReady) return false;
      const safeName = sanitizeText(displayName, FIELD_LIMITS.inspectorName);
      const safeDept = sanitizeText(department, FIELD_LIMITS.department);
      if (!safeName || !safeDept) {
        showToast('error', 'กรุณากรอกชื่อ-นามสกุลและหน่วยงานให้ครบถ้วน');
        return false;
      }
      setActionBusy(true);
      try {
        await updateDoc(doc(db, 'staff', user.uid), {
          displayName: safeName,
          department: safeDept,
          updatedAt: serverTimestamp(),
        });
        showToast('success', 'อัปเดตข้อมูลส่วนตัวเรียบร้อยแล้ว');
        return true;
      } catch (error) {
        console.error('Failed to update own profile:', {
          path: `staff/${user.uid}`,
          error: error instanceof Error ? error.message : String(error),
        });
        showToast('error', 'บันทึกข้อมูลส่วนตัวไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        return false;
      } finally {
        setActionBusy(false);
      }
    },
    [user, staffReady, showToast]
  );

  const updateStaffRoleAndStatus = useCallback(
    async (
      targetUid: string,
      role: StaffRole,
      status: AccountStatus,
      displayName: string,
      department: string,
      assignedExtinguisherZones?: string[],
      nextAllowedModules?: AppModuleId[]
    ) => {
      if (!user || !isAdmin) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ปรับเปลี่ยนสิทธิ์ผู้ใช้งานได้');
        return false;
      }
      if (targetUid === user.uid) {
        showToast('error', 'ไม่สามารถลดสิทธิ์หรือระงับบัญชีของตนเองได้');
        return false;
      }
      setActionBusy(true);
      try {
        const updatePayload: Record<string, unknown> = {
          displayName: sanitizeText(displayName, FIELD_LIMITS.inspectorName),
          department: sanitizeText(department, FIELD_LIMITS.department),
          role,
          status,
          updatedAt: serverTimestamp(),
        };
        if (assignedExtinguisherZones !== undefined) {
          updatePayload.assignedExtinguisherZones = normalizeExtinguisherZones(
            assignedExtinguisherZones
          );
        }
        if (role === 'admin') {
          updatePayload.allowedModules = [...ALL_MODULES];
        } else if (nextAllowedModules !== undefined) {
          updatePayload.allowedModules = normalizeAllowedModules(nextAllowedModules);
        }
        await updateDoc(doc(db, 'staff', targetUid), updatePayload);
        showToast('success', 'อัปเดตสิทธิ์และสถานะบัญชีผู้ใช้งานเรียบร้อยแล้ว');
        return true;
      } catch (error) {
        console.error('Failed to update staff role/status:', {
          path: `staff/${targetUid}`,
          error: error instanceof Error ? error.message : String(error),
        });
        showToast('error', 'อัปเดตสิทธิ์และสถานะบัญชีไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        return false;
      } finally {
        setActionBusy(false);
      }
    },
    [user, isAdmin, showToast]
  );

  const updateStaffExtinguisherZones = useCallback(
    async (targetUid: string, zones: string[]) => {
      if (!user || !isAdmin) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่กำหนดพื้นที่รับผิดชอบได้');
        return false;
      }
      setActionBusy(true);
      try {
        const cleanZones = normalizeExtinguisherZones(zones);
        await updateDoc(doc(db, 'staff', targetUid), {
          assignedExtinguisherZones: cleanZones,
          updatedAt: serverTimestamp(),
        });
        showToast('success', 'บันทึกขอบเขตอาคารและชั้นตรวจถังดับเพลิงเรียบร้อยแล้ว');
        return true;
      } catch (error) {
        console.error('Failed to update staff extinguisher zones:', {
          path: `staff/${targetUid}`,
          error: error instanceof Error ? error.message : String(error),
        });
        showToast('error', 'บันทึกขอบเขตอาคารและชั้นไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        return false;
      } finally {
        setActionBusy(false);
      }
    },
    [user, isAdmin, showToast]
  );

  const updateStaffAllowedModules = useCallback(
    async (targetUid: string, modules: AppModuleId[]) => {
      if (!user || !isAdmin) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่กำหนดสิทธิ์เข้าถึงโมดูลได้');
        return false;
      }
      if (targetUid === user.uid) {
        showToast('error', 'ไม่สามารถจำกัดการเข้าถึงโมดูลของบัญชีผู้ดูแลระบบตนเองได้');
        return false;
      }
      setActionBusy(true);
      try {
        const cleanModules = normalizeAllowedModules(modules);
        await updateDoc(doc(db, 'staff', targetUid), {
          allowedModules: cleanModules,
          updatedAt: serverTimestamp(),
        });
        showToast('success', 'บันทึกสิทธิ์การเข้าถึงโมดูลเรียบร้อยแล้ว');
        return true;
      } catch (error) {
        console.error('Failed to update staff allowed modules:', {
          path: `staff/${targetUid}`,
          error: error instanceof Error ? error.message : String(error),
        });
        showToast('error', 'บันทึกสิทธิ์การเข้าถึงโมดูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        return false;
      } finally {
        setActionBusy(false);
      }
    },
    [user, isAdmin, showToast]
  );

  const upsertRoleInvite = useCallback(
    async (
      emailOrUsername: string,
      displayName: string,
      role: StaffRole,
      department: string,
      assignedExtinguisherZones: string[] = [],
      nextAllowedModules?: AppModuleId[]
    ) => {
      if (!user || !isAdmin) {
        showToast('error', 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่กำหนดสิทธิ์ล่วงหน้าได้');
        return false;
      }
      const normalized = normalizeAuthIdentifier(emailOrUsername);
      if (normalized.error || !normalized.email) {
        showToast('error', normalized.error || 'รูปแบบอีเมลหรือชื่อผู้ใช้ไม่ถูกต้อง');
        return false;
      }
      const normalizedEmail = normalized.email.slice(0, 160);
      const inviteId = emailToInviteId(normalizedEmail);
      if (!inviteId) {
        showToast('error', 'รูปแบบอีเมลหรือชื่อผู้ใช้ไม่ถูกต้อง');
        return false;
      }
      const cleanZones = normalizeExtinguisherZones(assignedExtinguisherZones);
      const cleanModules =
        role === 'admin'
          ? [...ALL_MODULES]
          : nextAllowedModules !== undefined
          ? normalizeAllowedModules(nextAllowedModules)
          : [...ALL_MODULES];
      const safeDisplayName =
        sanitizeText(displayName, FIELD_LIMITS.inspectorName) || 'เจ้าหน้าที่ตรวจเช็ก';
      const safeDepartment =
        sanitizeText(department, FIELD_LIMITS.department) ||
        'กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์';
      setActionBusy(true);
      try {
        // If this member has already registered in /staff, activate and update their profile directly.
        const matchedStaff = staffList.find(
          (m) => (m.email || '').trim().toLowerCase() === normalizedEmail.toLowerCase()
        );
        if (matchedStaff && matchedStaff.uid !== user.uid) {
          await updateDoc(doc(db, 'staff', matchedStaff.uid), {
            displayName: safeDisplayName,
            department: safeDepartment,
            role,
            status: 'active',
            assignedExtinguisherZones: cleanZones,
            allowedModules: cleanModules,
            updatedAt: serverTimestamp(),
          });
          // Clean up any stale pre-assign invite doc for the same identifier
          try {
            const staleRef = doc(db, 'roleInvites', inviteId);
            const staleSnap = await getDoc(staleRef);
            if (staleSnap.exists()) {
              await deleteDoc(staleRef);
            }
          } catch {
            // Non-blocking cleanup
          }
          showToast(
            'success',
            `อนุมัติและอัปเดตสิทธิ์ให้สมาชิก ${safeDisplayName} เรียบร้อยแล้ว`
          );
          return true;
        }

        const ref = doc(db, 'roleInvites', inviteId);
        const existing = await getDoc(ref);
        if (existing.exists()) {
          await updateDoc(ref, {
            displayName: safeDisplayName,
            role,
            department: safeDepartment,
            assignedExtinguisherZones: cleanZones,
            allowedModules: cleanModules,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            id: inviteId,
            hospitalId: HOSPITAL_ID,
            email: normalizedEmail,
            displayName: safeDisplayName,
            role,
            department: safeDepartment,
            assignedExtinguisherZones: cleanZones,
            allowedModules: cleanModules,
            createdByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        showToast(
          'success',
          `บันทึกสิทธิ์ล่วงหน้าให้ ${normalizedEmail} แล้ว (แสดงในรายการกำหนดสิทธิ์ล่วงหน้าด้านล่าง)`
        );
        return true;
      } catch (error) {
        console.error('Failed to save roleInvite:', {
          path: `roleInvites/${inviteId}`,
          error: error instanceof Error ? error.message : String(error),
        });
        showToast('error', 'บันทึกการกำหนดสิทธิ์ล่วงหน้าไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองใหม่');
        return false;
      } finally {
        setActionBusy(false);
      }
    },
    [user, isAdmin, staffList, showToast]
  );

  const deleteRoleInvite = useCallback(
    async (inviteId: string) => {
      if (!user || !isAdmin) return false;
      setActionBusy(true);
      try {
        await deleteDoc(doc(db, 'roleInvites', inviteId));
        showToast('success', 'ลบรายการกำหนดสิทธิ์ล่วงหน้าแล้ว');
        return true;
      } catch (error) {
        console.error('Failed to delete roleInvite:', {
          path: `roleInvites/${inviteId}`,
          error: error instanceof Error ? error.message : String(error),
        });
        showToast('error', 'ลบรายการกำหนดสิทธิ์ล่วงหน้าไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        return false;
      } finally {
        setActionBusy(false);
      }
    },
    [user, isAdmin, showToast]
  );

  return {
    user,
    authReady,
    staffProfile,
    staffReady,
    staffError,
    retryStaffBootstrap,
    currentRole,
    permissions,
    allowedModules,
    canAccessGenerators,
    isAdmin,
    isSuspended,
    isCloudConnected,
    needsCloudSeed,
    missingHistoricalCount,
    legacyInspectionsCount,
    loadingCloud,
    actionBusy,
    signInBusy,
    authError,
    toast,
    generators,
    inspections,
    refills,
    settings,
    staffList,
    roleInvites,
    staffDirectoryError,
    refreshingStaff,
    photoCache,
    clearAuthError,
    handleSignIn,
    handleSignInWithPassword,
    handleRegisterWithPassword,
    handleResetPassword,
    handleSignOut,
    seedInitialGenerators,
    importHistoricalInspections,
    replaceAllWithHistoricalInspections,
    importInspectionsBatch,
    deleteInspection,
    deleteAllInspections,
    submitInspection,
    loadInspectionPhotos,
    recordRefill,
    updateGeneratorSpec,
    addGenerator,
    deleteGenerator,
    acknowledgeInspection,
    saveHospitalSettings,
    updateOwnProfile,
    updateStaffRoleAndStatus,
    updateStaffExtinguisherZones,
    updateStaffAllowedModules,
    upsertRoleInvite,
    deleteRoleInvite,
    refreshStaffDirectory,
    showToast,
    clearToast,
  };
}
