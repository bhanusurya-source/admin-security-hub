import '@/src/utils/webAlert';
import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { toCsv, shareCsv } from '@/src/utils/csvExport';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface LogEntry {
  pass_id: string;
  guest_name: string;
  guest_phone?: string;
  resident_name?: string;
  apartment?: string;
  guard_name?: string;
  at: string;
}

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const isSameDay = (a: Date, b: Date) => ymd(a) === ymd(b);

export default function VisitorLog() {
  const router = useRouter();
  const [day, setDay] = useState(() => new Date());
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [uniqueGuests, setUniqueGuests] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const csv = toCsv(
        ['Date', 'Time', 'Guest', 'Guest Phone', 'Unit', 'Resident', 'Let in by'],
        entries.map((e) => {
          const at = new Date(e.at);
          return [
            ymd(at),
            at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
            e.guest_name,
            e.guest_phone,
            e.apartment,
            e.resident_name,
            e.guard_name,
          ];
        })
      );
      await shareCsv(`visitor-log-${ymd(day)}.csv`, csv);
    } catch (e: any) {
      Alert.alert('Export failed', e?.message || 'Could not export the visitor log');
    } finally {
      setExporting(false);
    }
  };

  const load = async (d: Date) => {
    setError(null);
    try {
      const token = await AsyncStorage.getItem('access_token');
      const res = await axios.get(`${BACKEND_URL}/api/admin/visitors/log`, {
        params: { date: ymd(d), tz_offset: d.getTimezoneOffset() },
        headers: { Authorization: `Bearer ${token}` },
      });
      setEntries(res.data.entries);
      setUniqueGuests(res.data.unique_guests);
    } catch (e: any) {
      setEntries([]);
      setUniqueGuests(0);
      setError(e.response?.data?.detail || 'Could not load the visitor log');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      load(day);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [day])
  );

  const shiftDay = (delta: number) => {
    const next = new Date(day);
    next.setDate(next.getDate() + delta);
    setLoading(true);
    setDay(next);
  };

  const today = new Date();
  const isToday = isSameDay(day, today);
  const dayTitle = isToday
    ? 'Today'
    : day.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  const renderItem = ({ item }: { item: LogEntry }) => (
    <View style={styles.row} testID="visitor-log-row">
      <View style={styles.timeCol}>
        <Text style={styles.time}>
          {new Date(item.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
        </Text>
      </View>
      <View style={styles.infoCol}>
        <Text style={styles.guest}>{item.guest_name}</Text>
        <View style={styles.metaRow}>
          <Ionicons name="home-outline" size={14} color="#64748B" />
          <Text style={styles.meta}>
            {item.apartment ? `Unit ${item.apartment}` : 'Unit not set'} · {item.resident_name || 'Resident'}
          </Text>
        </View>
        <View style={styles.metaRow}>
          <Ionicons name="shield-checkmark-outline" size={14} color="#059669" />
          <Text style={styles.meta}>Let in by {item.guard_name || 'Guard'}</Text>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color="#1E293B" />
        </TouchableOpacity>
        <Text style={styles.title}>Visitor Log</Text>
        <TouchableOpacity
          style={[styles.exportButton, (loading || entries.length === 0) && styles.exportDisabled]}
          onPress={exportCsv}
          disabled={loading || exporting || entries.length === 0}
          testID="visitor-log-export"
        >
          {exporting ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Ionicons name="download-outline" size={18} color="#fff" />
              <Text style={styles.exportText}>Export</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.dayBar}>
        <TouchableOpacity style={styles.dayArrow} onPress={() => shiftDay(-1)} testID="visitor-log-prev">
          <Ionicons name="chevron-back" size={24} color="#2563EB" />
        </TouchableOpacity>
        <Text style={styles.dayTitle} testID="visitor-log-day">{dayTitle}</Text>
        <TouchableOpacity
          style={[styles.dayArrow, isToday && styles.dayArrowDisabled]}
          onPress={() => shiftDay(1)}
          disabled={isToday}
          testID="visitor-log-next"
        >
          <Ionicons name="chevron-forward" size={24} color={isToday ? '#CBD5E1' : '#2563EB'} />
        </TouchableOpacity>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{entries.length}</Text>
          <Text style={styles.statLabel}>Entries</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{uniqueGuests}</Text>
          <Text style={styles.statLabel}>Guests</Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color="#2563EB" style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(item, i) => `${item.pass_id}-${item.at}-${i}`}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load(day);
              }}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name={error ? 'alert-circle-outline' : 'people-outline'} size={40} color="#94A3B8" />
              <Text style={styles.emptyText}>{error || 'No guests entered on this day.'}</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  backButton: { padding: 10, marginRight: 8, minWidth: 44, minHeight: 44 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#1E293B', flex: 1 },
  exportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#2563EB',
    borderRadius: 10,
    paddingHorizontal: 14,
    minHeight: 44,
    minWidth: 96,
    justifyContent: 'center',
  },
  exportDisabled: { backgroundColor: '#94A3B8' },
  exportText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  dayBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 4,
  },
  dayArrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  dayArrowDisabled: { opacity: 0.6 },
  dayTitle: { fontSize: 17, fontWeight: '700', color: '#1E293B' },
  statsRow: { flexDirection: 'row', gap: 12, marginHorizontal: 16, marginTop: 12 },
  stat: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    alignItems: 'center',
  },
  statValue: { fontSize: 24, fontWeight: '800', color: '#2563EB' },
  statLabel: { fontSize: 13, color: '#64748B' },
  list: { padding: 16, paddingBottom: 40 },
  row: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginBottom: 10,
    gap: 12,
  },
  timeCol: { width: 72 },
  time: { fontSize: 15, fontWeight: '700', color: '#1E293B' },
  infoCol: { flex: 1, gap: 4 },
  guest: { fontSize: 16, fontWeight: '700', color: '#1E293B' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meta: { fontSize: 13, color: '#475569', flex: 1 },
  empty: { alignItems: 'center', padding: 32, gap: 8 },
  emptyText: { color: '#64748B', fontSize: 14, textAlign: 'center' },
});
