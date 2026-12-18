import '@/src/utils/webAlert';
import React, { useState } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useRouter } from 'expo-router';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

type Result =
  | { ok: true; guest: string; phone?: string; resident?: string; apartment?: string; until: string; visits: number }
  | { ok: false; reason: string };

const fmt = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function Gate() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const verify = async () => {
    if (code.length !== 6) return;
    Keyboard.dismiss();
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('access_token');
      const res = await axios.post(
        `${BACKEND_URL}/api/visitors/verify`,
        { code },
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
      setResult({ ok: false, reason });
    } finally {
      setLoading(false);
    }
  };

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
          <Text style={styles.subtitle}>Enter the guest's 6-digit pass code</Text>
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
            onSubmitEditing={verify}
            autoFocus
          />

          <TouchableOpacity
            style={[styles.verifyButton, code.length !== 6 && styles.verifyDisabled]}
            onPress={verify}
            disabled={code.length !== 6 || loading}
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
            <View style={[styles.result, styles.resultOk]}>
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
            <View style={[styles.result, styles.resultBad]}>
              <Ionicons name="close-circle" size={56} color="#DC2626" />
              <Text style={styles.resultTitleBad}>Not Allowed</Text>
              <Text style={styles.detail}>{result.reason}</Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  backButton: { padding: 8, marginRight: 8 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#1E293B' },
  content: { padding: 24, alignItems: 'stretch' },
  subtitle: { fontSize: 16, color: '#64748B', textAlign: 'center', marginBottom: 16 },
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
});
