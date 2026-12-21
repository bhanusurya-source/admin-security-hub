import '@/src/utils/webAlert';
import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert,
  Share,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import QRCode from 'react-native-qrcode-svg';
import { PASS_QR_PREFIX } from '@/src/utils/visitorPass';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface VisitorPass {
  id: string;
  code: string;
  guest_name: string;
  guest_phone?: string;
  valid_from: string;
  valid_until: string;
  status: 'active' | 'upcoming' | 'expired' | 'cancelled';
  entries: { at: string; guard_name?: string }[];
}

const DURATIONS = [1, 2, 4, 8, 24];
const HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 6 AM – 10 PM

const STATUS_STYLE: Record<VisitorPass['status'], { label: string; color: string; bg: string }> = {
  active: { label: 'Active', color: '#059669', bg: '#D1FAE5' },
  upcoming: { label: 'Upcoming', color: '#2563EB', bg: '#DBEAFE' },
  expired: { label: 'Expired', color: '#64748B', bg: '#E2E8F0' },
  cancelled: { label: 'Cancelled', color: '#DC2626', bg: '#FEE2E2' },
};

const dayLabel = (offset: number) => {
  if (offset === 0) return 'Today';
  if (offset === 1) return 'Tomorrow';
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
};

const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;

const fmt = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

export default function Visitors() {
  const router = useRouter();
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [dayOffset, setDayOffset] = useState(0);
  const [startHour, setStartHour] = useState<number | 'now'>('now');
  const [duration, setDuration] = useState(4);
  const [passes, setPasses] = useState<VisitorPass[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [qrOpenId, setQrOpenId] = useState<string | null>(null);

  const authHeaders = async () => ({
    headers: { Authorization: `Bearer ${await AsyncStorage.getItem('access_token')}` },
  });

  const loadPasses = async () => {
    try {
      const token = await AsyncStorage.getItem('access_token');
      if (!token) {
        Alert.alert('Not Logged In', 'Please login first', [
          { text: 'OK', onPress: () => router.replace('/login') },
        ]);
        return;
      }
      const res = await axios.get(`${BACKEND_URL}/api/visitors/my`, await authHeaders());
      setPasses(res.data.passes);
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Could not load your visitor passes');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadPasses();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );

  const windowStart = () => {
    const d = new Date();
    if (dayOffset === 0 && startHour === 'now') return d;
    d.setDate(d.getDate() + dayOffset);
    d.setHours(startHour === 'now' ? 9 : startHour, 0, 0, 0);
    return d;
  };

  const sharePass = async (p: VisitorPass) => {
    const message =
      `Hi ${p.guest_name}, your CommunIDy gate pass code is ${p.code}.\n` +
      `Valid: ${fmt(p.valid_from)} – ${fmt(p.valid_until)}.\n` +
      'Show this code to security at the gate.';
    try {
      await Share.share({ message });
    } catch {
      Alert.alert('Gate Pass', message);
    }
  };

  const createPass = async () => {
    if (!guestName.trim()) {
      Alert.alert('Guest name needed', "Please enter your guest's name");
      return;
    }
    const start = windowStart();
    const end = new Date(start.getTime() + duration * 3600 * 1000);
    setCreating(true);
    try {
      const res = await axios.post(
        `${BACKEND_URL}/api/visitors/pre-approve`,
        {
          guest_name: guestName.trim(),
          guest_phone: guestPhone.trim() || null,
          valid_from: start.toISOString(),
          valid_until: end.toISOString(),
        },
        await authHeaders()
      );
      const created: VisitorPass = res.data.pass;
      setPasses((prev) => [created, ...prev]);
      setGuestName('');
      setGuestPhone('');
      Alert.alert('Pass Created', `Code ${created.code} for ${created.guest_name}`, [
        { text: 'Later', style: 'cancel' },
        { text: 'Share', onPress: () => sharePass(created) },
      ]);
    } catch (error: any) {
      Alert.alert('Error', error.response?.data?.detail || 'Could not create the pass');
    } finally {
      setCreating(false);
    }
  };

  const cancelPass = (p: VisitorPass) => {
    Alert.alert('Cancel Pass', `Cancel the pass for ${p.guest_name}? The code will stop working.`, [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Cancel Pass',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await axios.post(`${BACKEND_URL}/api/visitors/${p.id}/cancel`, {}, await authHeaders());
            setPasses((prev) => prev.map((x) => (x.id === p.id ? res.data.pass : x)));
          } catch (error: any) {
            Alert.alert('Error', error.response?.data?.detail || 'Could not cancel the pass');
          }
        },
      },
    ]);
  };

  const start = windowStart();
  const end = new Date(start.getTime() + duration * 3600 * 1000);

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
          <Text style={styles.title}>Visitor Passes</Text>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadPasses(); }} />}
        >
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Pre-approve a guest</Text>

            <Text style={styles.label}>Guest name *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Ravi Kumar"
              value={guestName}
              onChangeText={setGuestName}
              maxLength={80}
            />

            <Text style={styles.label}>Guest phone (optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="+91 98765 43210"
              value={guestPhone}
              onChangeText={setGuestPhone}
              keyboardType="phone-pad"
              maxLength={20}
            />

            <Text style={styles.label}>Arrival day</Text>
            <View style={styles.chipRow}>
              {[0, 1, 2].map((o) => (
                <Chip
                  key={o}
                  label={dayLabel(o)}
                  selected={dayOffset === o}
                  onPress={() => {
                    setDayOffset(o);
                    if (o !== 0 && startHour === 'now') setStartHour(9);
                    if (o === 0 && startHour !== 'now' && startHour <= new Date().getHours()) setStartHour('now');
                  }}
                />
              ))}
            </View>

            <Text style={styles.label}>From</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {dayOffset === 0 && <Chip label="Now" selected={startHour === 'now'} onPress={() => setStartHour('now')} />}
              {HOURS.filter((h) => dayOffset !== 0 || h > new Date().getHours()).map((h) => (
                <Chip key={h} label={hourLabel(h)} selected={startHour === h} onPress={() => setStartHour(h)} />
              ))}
            </ScrollView>

            <Text style={styles.label}>For</Text>
            <View style={styles.chipRow}>
              {DURATIONS.map((d) => (
                <Chip key={d} label={d === 24 ? 'All day' : `${d} hr`} selected={duration === d} onPress={() => setDuration(d)} />
              ))}
            </View>

            <View style={styles.windowSummary}>
              <Ionicons name="time-outline" size={18} color="#2563EB" />
              <Text style={styles.windowText}>
                {fmt(start.toISOString())} – {fmt(end.toISOString())}
              </Text>
            </View>

            <TouchableOpacity style={styles.primaryButton} onPress={createPass} disabled={creating}>
              {creating ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="ticket-outline" size={20} color="#fff" />
                  <Text style={styles.primaryButtonText}>Create Pass</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionTitle}>My Passes</Text>
          {loading ? (
            <ActivityIndicator color="#2563EB" style={{ marginTop: 16 }} />
          ) : passes.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="people-outline" size={40} color="#94A3B8" />
              <Text style={styles.emptyText}>No visitor passes yet. Create one above.</Text>
            </View>
          ) : (
            passes.map((p) => {
              const s = STATUS_STYLE[p.status];
              const usable = p.status === 'active' || p.status === 'upcoming';
              return (
                <View key={p.id} style={styles.passCard}>
                  <View style={styles.passHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.guestName}>{p.guest_name}</Text>
                      {p.guest_phone ? <Text style={styles.muted}>{p.guest_phone}</Text> : null}
                    </View>
                    <View style={[styles.badge, { backgroundColor: s.bg }]}>
                      <Text style={[styles.badgeText, { color: s.color }]}>{s.label}</Text>
                    </View>
                  </View>

                  <Text style={[styles.code, !usable && styles.codeInactive]}>{p.code}</Text>
                  <Text style={styles.muted}>
                    {fmt(p.valid_from)} – {fmt(p.valid_until)}
                  </Text>

                  {p.entries.length > 0 ? (
                    <View style={styles.entries}>
                      {p.entries.map((e, i) => (
                        <View key={i} style={styles.entryRow}>
                          <Ionicons name="enter-outline" size={16} color="#059669" />
                          <Text style={styles.entryText}>
                            Arrived {fmt(e.at)}
                            {e.guard_name ? ` · checked by ${e.guard_name}` : ''}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.notArrived}>Not arrived yet</Text>
                  )}

                  {usable && (
                    <TouchableOpacity
                      style={styles.qrToggle}
                      onPress={() => setQrOpenId(qrOpenId === p.id ? null : p.id)}
                      testID={`qr-toggle-${p.id}`}
                    >
                      <Ionicons name="qr-code-outline" size={18} color="#2563EB" />
                      <Text style={styles.actionText}>{qrOpenId === p.id ? 'Hide QR code' : 'Show QR code'}</Text>
                    </TouchableOpacity>
                  )}
                  {usable && qrOpenId === p.id && (
                    <View style={styles.qrBox} testID={`qr-code-${p.id}`}>
                      <QRCode value={`${PASS_QR_PREFIX}${p.code}`} size={180} />
                      <Text style={styles.muted}>Guard scans this at the gate</Text>
                    </View>
                  )}

                  {usable && (
                    <View style={styles.actions}>
                      <TouchableOpacity style={styles.actionButton} onPress={() => sharePass(p)}>
                        <Ionicons name="share-social-outline" size={18} color="#2563EB" />
                        <Text style={styles.actionText}>Share</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.actionButton} onPress={() => cancelPass(p)}>
                        <Ionicons name="close-circle-outline" size={18} color="#DC2626" />
                        <Text style={[styles.actionText, { color: '#DC2626' }]}>Cancel</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.chip, selected && styles.chipSelected]} onPress={onPress}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  backButton: { padding: 8, marginRight: 8 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#1E293B' },
  content: { padding: 16, paddingBottom: 40 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#E2E8F0' },
  cardTitle: { fontSize: 18, fontWeight: '700', color: '#1E293B', marginBottom: 8 },
  label: { fontSize: 14, fontWeight: '600', color: '#334155', marginTop: 12, marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#F8FAFC',
    color: '#1E293B',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#fff',
    minHeight: 44,
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  chipText: { fontSize: 14, color: '#334155', fontWeight: '500' },
  chipTextSelected: { color: '#fff' },
  windowSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    padding: 12,
    marginTop: 16,
  },
  windowText: { color: '#1E40AF', fontSize: 14, fontWeight: '500', flex: 1 },
  primaryButton: {
    backgroundColor: '#2563EB',
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 50,
  },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#1E293B', marginTop: 24, marginBottom: 12 },
  empty: { alignItems: 'center', padding: 24, gap: 8 },
  emptyText: { color: '#64748B', fontSize: 14, textAlign: 'center' },
  passCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  passHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  guestName: { fontSize: 17, fontWeight: '700', color: '#1E293B' },
  muted: { fontSize: 13, color: '#64748B', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  code: { fontSize: 32, fontWeight: '800', letterSpacing: 6, color: '#1E293B', marginVertical: 4 },
  codeInactive: { color: '#94A3B8', textDecorationLine: 'line-through' },
  entries: { marginTop: 10, gap: 4 },
  entryRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  entryText: { fontSize: 13, color: '#065F46', flex: 1 },
  notArrived: { fontSize: 13, color: '#94A3B8', marginTop: 10, fontStyle: 'italic' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 12 },
  qrToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
  },
  qrBox: { alignItems: 'center', gap: 8, paddingVertical: 16, backgroundColor: '#fff' },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    minHeight: 44,
  },
  actionText: { fontSize: 14, fontWeight: '600', color: '#2563EB' },
});
