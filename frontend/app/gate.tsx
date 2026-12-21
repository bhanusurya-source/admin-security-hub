import '@/src/utils/webAlert';
import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Keyboard,
  Modal,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { codeFromQr } from '@/src/utils/visitorPass';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

type Result =
  | { ok: true; guest: string; phone?: string; resident?: string; apartment?: string; until: string; visits: number }
  | { ok: false; reason: string; locked?: boolean };

const fmt = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function Gate() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [permissionPrompt, setPermissionPrompt] = useState(false);
  const scanLock = useRef(false);

  const verify = async (value: string) => {
    if (value.length !== 6) return;
    Keyboard.dismiss();
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('access_token');
      const res = await axios.post(
        `${BACKEND_URL}/api/visitors/verify`,
        { code: value },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const p = res.data.pass;
      setResult({
        ok: true,
        guest: p.guest_name,
        phone: p.guest_phone,
        resident: p.resident_name,
        apartment: p.apartment,
        until: p.valid_until,
        visits: p.entries.length,
      });
      setCode('');
    } catch (error: any) {
      const status = error.response?.status;
      const reason =
        status === 401
          ? 'Please log in again'
          : error.response?.data?.detail || 'Could not reach the server. Try again.';
      setResult({ ok: false, reason, locked: status === 429 });
    } finally {
      setLoading(false);
    }
  };

  const openScanner = async () => {
    setResult(null);
    if (permission?.granted) {
      scanLock.current = false;
      setScannerOpen(true);
      return;
    }
    setPermissionPrompt(true);
  };

  const allowCamera = async () => {
    const res = await requestPermission();
    if (res.granted) {
      setPermissionPrompt(false);
      scanLock.current = false;
      setScannerOpen(true);
    }
  };

  const onScanned = ({ data }: { data: string }) => {
    if (scanLock.current) return;
    scanLock.current = true;
    setScannerOpen(false);
    const scanned = codeFromQr(data);
    if (!scanned) {
      setResult({ ok: false, reason: 'This QR code is not a CommunIDy visitor pass' });
      return;
    }
    verify(scanned);
  };

  const blocked = permission && !permission.granted && !permission.canAskAgain;

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back" size={24} color="#1E293B" />
          </TouchableOpacity>
          <Text style={styles.title}>Gate Check</Text>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <TouchableOpacity style={styles.scanButton} onPress={openScanner} disabled={loading} testID="scan-qr-button">
            <Ionicons name="qr-code" size={24} color="#fff" />
            <Text style={styles.verifyText}>Scan Guest QR</Text>
          </TouchableOpacity>

          <View style={styles.dividerRow}>
            <View style={styles.divider} />
            <Text style={styles.dividerText}>or type the 6-digit code</Text>
            <View style={styles.divider} />
          </View>

          <TextInput
            style={styles.codeInput}
            value={code}
            onChangeText={(t) => {
              setCode(t.replace(/\D/g, '').slice(0, 6));
              setResult(null);
            }}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="••••••"
            placeholderTextColor="#CBD5E1"
            onSubmitEditing={() => verify(code)}
            testID="gate-code-input"
          />

          <TouchableOpacity
            style={[styles.verifyButton, code.length !== 6 && styles.verifyDisabled]}
            onPress={() => verify(code)}
            disabled={code.length !== 6 || loading}
            testID="gate-verify-button"
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="shield-checkmark" size={22} color="#fff" />
                <Text style={styles.verifyText}>Verify & Allow</Text>
              </>
            )}
          </TouchableOpacity>

          {result && result.ok && (
            <View style={[styles.result, styles.resultOk]} testID="gate-result-allowed">
              <Ionicons name="checkmark-circle" size={56} color="#059669" />
              <Text style={styles.resultTitleOk}>Allowed In</Text>
              <Text style={styles.guest}>{result.guest}</Text>
              {result.phone ? <Text style={styles.detail}>{result.phone}</Text> : null}
              <Text style={styles.detail}>
                Visiting {result.resident || 'resident'}
                {result.apartment ? ` · Unit ${result.apartment}` : ''}
              </Text>
              <Text style={styles.detail}>Pass valid until {fmt(result.until)}</Text>
              {result.visits > 1 && <Text style={styles.detail}>Entry #{result.visits} on this pass</Text>}
            </View>
          )}

          {result && !result.ok && (
            <View style={[styles.result, styles.resultBad]} testID="gate-result-denied">
              <Ionicons name={result.locked ? 'lock-closed' : 'close-circle'} size={56} color="#DC2626" />
              <Text style={styles.resultTitleBad}>{result.locked ? 'Gate Check Locked' : 'Not Allowed'}</Text>
              <Text style={styles.detail}>{result.reason}</Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={permissionPrompt} transparent animationType="fade" onRequestClose={() => setPermissionPrompt(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Ionicons name="camera" size={40} color="#2563EB" />
            <Text style={styles.modalTitle}>Camera needed to scan</Text>
            <Text style={styles.detail}>
              Allow the camera so you can scan a guest&apos;s QR pass in one go. You can always type the code instead.
            </Text>
            {blocked ? (
              <TouchableOpacity style={styles.modalPrimary} onPress={() => Linking.openSettings()}>
                <Text style={styles.verifyText}>Open Settings</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.modalPrimary} onPress={allowCamera}>
                <Text style={styles.verifyText}>Allow Camera</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.modalSecondary} onPress={() => setPermissionPrompt(false)}>
              <Text style={styles.modalSecondaryText}>Not now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={scannerOpen} animationType="slide" onRequestClose={() => setScannerOpen(false)}>
        <View style={styles.scanner}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={onScanned}
          />
          <SafeAreaView style={styles.scannerOverlay} pointerEvents="box-none">
            <Text style={styles.scannerHint}>Point at the guest&apos;s QR code</Text>
            <View style={styles.scanFrame} />
            <TouchableOpacity style={styles.scannerClose} onPress={() => setScannerOpen(false)}>
              <Ionicons name="close" size={28} color="#fff" />
              <Text style={styles.verifyText}>Close</Text>
            </TouchableOpacity>
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  backButton: { padding: 10, marginRight: 8, minWidth: 44, minHeight: 44 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#1E293B' },
  content: { padding: 24, alignItems: 'stretch' },
  scanButton: {
    backgroundColor: '#2563EB',
    borderRadius: 14,
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 20 },
  divider: { flex: 1, height: 1, backgroundColor: '#E2E8F0' },
  dividerText: { color: '#64748B', fontSize: 14 },
  codeInput: {
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: 12,
    textAlign: 'center',
    borderWidth: 2,
    borderColor: '#CBD5E1',
    borderRadius: 16,
    paddingVertical: 16,
    backgroundColor: '#fff',
    color: '#1E293B',
  },
  verifyButton: {
    backgroundColor: '#059669',
    borderRadius: 14,
    minHeight: 56,
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  verifyDisabled: { backgroundColor: '#94A3B8' },
  verifyText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  result: { marginTop: 24, borderRadius: 16, padding: 24, alignItems: 'center', gap: 4, borderWidth: 2 },
  resultOk: { backgroundColor: '#ECFDF5', borderColor: '#6EE7B7' },
  resultBad: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
  resultTitleOk: { fontSize: 22, fontWeight: '800', color: '#047857', marginTop: 4 },
  resultTitleBad: { fontSize: 22, fontWeight: '800', color: '#B91C1C', marginTop: 4 },
  guest: { fontSize: 20, fontWeight: '700', color: '#1E293B', marginTop: 8 },
  detail: { fontSize: 15, color: '#475569', textAlign: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', padding: 24 },
  modalCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, alignItems: 'center', gap: 12 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: '#1E293B' },
  modalPrimary: {
    backgroundColor: '#2563EB',
    borderRadius: 12,
    minHeight: 50,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  modalSecondary: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  modalSecondaryText: { color: '#64748B', fontSize: 16, fontWeight: '600' },
  scanner: { flex: 1, backgroundColor: '#000' },
  scannerOverlay: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 32 },
  scannerHint: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  scanFrame: { width: 240, height: 240, borderWidth: 3, borderColor: '#fff', borderRadius: 20 },
  scannerClose: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 20,
    minHeight: 50,
    borderRadius: 25,
  },
});
