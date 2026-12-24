# Security Specification — Surin Hospital Backup Generator Fuel System

## 1. Data Invariants
1. **Default Deny**: Any unmatched path is denied (`allow read, write: if false`).
2. **Verified Identity**: All authenticated writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation**: `/staff/{userId}` contains staff email and role; `get` is strictly restricted to `userId == request.auth.uid || isAdmin()`. Self-registration can ONLY assign `role == 'inspector'` (never `'admin'` or `'supervisor'`).
4. **Relational Integrity**: Every `/inspections/{inspectionId}` and `/refillLogs/{refillId}` creation MUST verify `exists(/databases/$(database)/documents/generators/$(incoming().generatorId))`, every `/extinguisherInspections/{inspectionId}` creation MUST verify `exists(/databases/$(database)/documents/extinguishers/$(incoming().extinguisherId))`, and every `/firePumpInspections/{inspectionId}` creation MUST verify `exists(/databases/$(database)/documents/firePumps/$(incoming().pumpId))` so orphaned records cannot be created.
5. **Identity Integrity**: On `/inspections`, `/extinguisherInspections`, `/firePumpInspections`, and `/electricalShiftReports` create, `incoming().inspectorUid` / `incoming().technicianUid == request.auth.uid`. On `/refillLogs` create, `incoming().recordedByUid == request.auth.uid`.
6. **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on update; `createdAt` and owner UID fields are immutable.
7. **Terminal State Locking**: Once an inspection or shift report record (`/inspections`, `/extinguisherInspections`, `/firePumpInspections`, or `/electricalShiftReports`) has `acknowledgedStatus == 'acknowledged'`, non-admin staff cannot modify it.
8. **Secure List Queries**: Every `allow list` explicitly evaluates `resource.data.hospitalId == 'surin-hospital'` combined with verified staff/admin checks.
9. **Equipment & Roster Control**: Creating and deleting equipment (`/generators`, `/extinguishers`, and `/firePumps`) is strictly restricted to `isAdmin()`. Managing `/electricalShifts` is restricted to `isSupervisorOrAdmin()`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read** of `/generators/gen-01` -> DENIED.
2. **Unverified email admin spoof** (`email == 'surin.hospital11@gmail.com'`, `email_verified == false`) -> DENIED.
3. **Self-privilege escalation** creating `/staff/{uid}` with `role: 'admin'` -> DENIED.
4. **Cross-user PII read** reading `/staff/otherUid` as non-admin -> DENIED.
5. **Shadow field injection** creating `/inspections/insp-01` with extra field `isBypass: true` -> DENIED.
6. **Orphaned inspection** creating `/inspections/insp-02` with nonexistent `generatorId: 'gen-999'` -> DENIED.
7. **Identity spoofing** creating `/inspections/insp-03` with `inspectorUid: 'another-uid'` -> DENIED.
8. **ID poisoning** writing `/generators/invalid$id!with/symbols` -> DENIED.
9. **Resource exhaustion** writing `issueDetails` with > 1000 characters -> DENIED.
10. **Client-forged timestamp** creating `/inspections/insp-04` with `createdAt` != `request.time` -> DENIED.
11. **Terminal state bypass** non-admin updating an already `'acknowledged'` inspection -> DENIED.
12. **Blanket list query** listing `/staff` as non-admin -> DENIED.
