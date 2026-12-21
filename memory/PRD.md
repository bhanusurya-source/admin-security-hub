
## Jun 2026
- Upgraded to Expo SDK 58 (RN 0.88.1); migrated to @react-native-vector-icons/ionicons; expo-doctor 20/20; tsc clean.
- Added web Alert fallback (src/utils/webAlert.ts) so alerts/confirms work in web preview.

## Security fixes (Jun 2026)
- Removed public /api/setup/admin and unused /api/auth/admin/login endpoints.
- OTP still returned in response (user choice: keep showing codes for demo); OTP no longer logged.
- Per-install random device ID (src/utils/deviceId.ts, SecureStore/AsyncStorage).
- CORS restricted to emergent domains + localhost; face match threshold raised to 70%.
- Pending: user to rotate JWT_SECRET_KEY and AZURE_FACE_API_KEY via secrets card.

## Visitor Passes (Dec 2026)
- POST /api/visitors/pre-approve, GET /api/visitors/my, POST /api/visitors/{id}/cancel (owner only), POST /api/visitors/verify (Admin/Staff/Security only)
- 6-digit code, reusable within arrival window, entries logged with guard name
- Screens: app/visitors.tsx (residents create/share/cancel, see arrivals), app/gate.tsx (guard one-tap verify); buttons on dashboard
- QR: pass card "Show QR code" (value COMMUNIDY-PASS:<code>); gate.tsx "Scan Guest QR" with expo-camera + permission flow; typing still works
- GET /api/admin/visitors/log?date=YYYY-MM-DD&tz_offset=<min> (admin only) + app/visitor-log.tsx (Admin dashboard button)
- Gate lock: 3 wrong (unknown) codes within 15 min -> guard locked 15 min (429); collections gate_failures, gate_locks
- Visitor log CSV export (src/utils/csvExport.ts; native: expo-file-system File + expo-sharing; web: download)
- Weekly passes: pass_type weekly, weekdays [0=Mon..6], daily_start/daily_end HH:MM local, tz_offset, end preset ≤ 6 months; one fixed code
