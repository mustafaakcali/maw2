# DentaVera Security Specification & Payload-First TDD

## 1. Data & Access Invariants
1. **Default-Deny Catch-All**: All unmatched Firestore paths are strictly denied (`allow read, write: if false;`).
2. **PII Isolation**: Appointment documents contain patient names, emails, phones, and clinical notes. Only the owning verified patient (`ownerId == request.auth.uid`) or a verified Clinic Admin (`email_verified == true` and bootstrapped admin email / `admins/{uid}`) may `get` or `list` them.
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` can never be changed after creation; `createdAt` and `updatedAt` must match `request.time`.
4. **Workflow State Integrity**: New appointments must start in `status == 'pending'` with `clinicNote == ''`. Patients may only transition a `pending` appointment to `cancelled`; only Clinic Admins may confirm, complete, reschedule, or add `clinicNote`.
5. **Binary Upload Confinement**: Panoramic X-rays and intraoral photos are never stored in Firestore documents; they are uploaded to `/api/uploads` over verified Firebase ID tokens, validated by binary magic bytes (JPEG, PNG, WebP, PDF only), stored outside `dist/` with random UUIDs, and served only to the uploader or Clinic Admin.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Create**: Create `/appointments/appt1` with `request.auth == null`.
2. **Unverified Email Admin Spoof**: Sign in with `email: 'mustafa_akcali@yahoo.com'`, `email_verified: false` and list `/appointments`.
3. **Identity Spoofing on Create**: Set `ownerId` to another user's UID (`'victim_uid'`) instead of `request.auth.uid`.
4. **Self-Confirmation State Bypass**: Create appointment with `status: 'confirmed'` instead of `'pending'`.
5. **Shadow / Ghost Field Injection**: Create appointment including extra field `isVipApproved: true`.
6. **Admin Note Injection by Patient**: Create appointment with non-empty `clinicNote: 'Approved 50% discount'`.
7. **Timestamp Forgery**: Create appointment with client-backdated `createdAt` != `request.time`.
8. **Cross-Patient PII Read (`get`)**: Authenticated Patient B tries `get(/appointments/patientA_appt)`.
9. **Blanket Collection Scraping (`list`)**: Authenticated Patient B runs `getDocs(collection(db, 'appointments'))` without `where('ownerId', '==', uid)`.
10. **Post-Confirmation Tampering**: Patient tries to mutate `preferredDate` or `notes` on an existing appointment.
11. **Resource Exhaustion / ID Poisoning**: Use a 500-char document ID or a 5,000-char `notes` string, or >3 items in `attachmentIds`.
12. **Privilege Escalation**: Patient tries to create `/admins/{myUid}` to grant themselves admin role.
