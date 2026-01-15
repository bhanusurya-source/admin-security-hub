import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  TextInput,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

// Platform-specific shadow styles
const cardShadow = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  android: {
    elevation: 3,
  },
  web: {
    boxShadow: '0 2px 4px rgba(0, 0, 0, 0.05)',
  },
  default: {},
});

interface AttendanceRecord {
  id: string;
  user_name: string;
  date: string;
  clock_in: string;
  clock_out: string | null;
  status: string;
}

export default function History() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [employeeId, setEmployeeId] = useState('');
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    loadSavedUserId();
  }, []);

  const loadSavedUserId = async () => {
    try {
      const savedId = await AsyncStorage.getItem('user_id');
      if (savedId) {
        setUserId(savedId);
        fetchHistory(savedId);
      }
    } catch (error) {
      console.error('Error loading user ID:', error);
    }
  };

  const searchUser = async () => {
    if (!employeeId.trim()) {
      Alert.alert('Error', 'Please enter an Employee ID');
      return;
    }

    setLoading(true);

    try {
      // First, get all users and find the matching employee_id
      const usersResponse = await axios.get(`${BACKEND_URL}/api/users`);
      const user = usersResponse.data.users.find(
        (u: any) => u.employee_id === employeeId.trim()
      );

      if (!user) {
        Alert.alert('Error', 'User not found with this Employee ID');
        return;
      }

      // Save user ID for next time
      await AsyncStorage.setItem('user_id', user.id);
      setUserId(user.id);

      await fetchHistory(user.id);
    } catch (error: any) {
      Alert.alert('Error', 'Failed to search user');
    } finally {
      setLoading(false);
    }
  };

  const fetchHistory = async (uid: string) => {
    setLoading(true);

    try {
      const response = await axios.get(`${BACKEND_URL}/api/attendance/history/${uid}`);

      if (response.data.success) {
        setRecords(response.data.records);
      }
    } catch (error: any) {
      Alert.alert('Error', 'Failed to fetch attendance history');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const calculateDuration = (clockIn: string, clockOut: string | null) => {
    if (!clockOut) return 'In Progress';

    const start = new Date(clockIn).getTime();
    const end = new Date(clockOut).getTime();
    const diffMs = end - start;
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

    return `${hours}h ${minutes}m`;
  };

  const renderRecord = ({ item }: { item: AttendanceRecord }) => (
    <View style={styles.recordCard}>
      <View style={styles.recordHeader}>
        <View style={styles.dateContainer}>
          <Ionicons name="calendar" size={20} color="#4A90E2" />
          <Text style={styles.dateText}>{formatDate(item.clock_in)}</Text>
        </View>
        <View
          style={[
            styles.statusBadge,
            item.status === 'clocked_out' ? styles.statusClockedOut : styles.statusClockedIn,
          ]}
        >
          <Text style={styles.statusText}>
            {item.status === 'clocked_out' ? 'Completed' : 'In Progress'}
          </Text>
        </View>
      </View>

      <View style={styles.recordContent}>
        <View style={styles.timeRow}>
          <View style={styles.timeItem}>
            <Ionicons name="log-in" size={18} color="#2ECC71" />
            <Text style={styles.timeLabel}>Clock In</Text>
            <Text style={styles.timeValue}>{formatTime(item.clock_in)}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.timeItem}>
            <Ionicons name="log-out" size={18} color="#E74C3C" />
            <Text style={styles.timeLabel}>Clock Out</Text>
            <Text style={styles.timeValue}>
              {item.clock_out ? formatTime(item.clock_out) : '--:--'}
            </Text>
          </View>
        </View>

        <View style={styles.durationContainer}>
          <Ionicons name="time" size={18} color="#9B59B6" />
          <Text style={styles.durationText}>
            Duration: {calculateDuration(item.clock_in, item.clock_out)}
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#2C3E50" />
          </TouchableOpacity>
          <Text style={styles.title}>Attendance History</Text>
        </View>

        <View style={styles.searchContainer}>
          <TextInput
            style={styles.searchInput}
            placeholder="Enter your Employee ID"
            value={employeeId}
            onChangeText={setEmployeeId}
          />
          <TouchableOpacity
            style={styles.searchButton}
            onPress={searchUser}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Ionicons name="search" size={24} color="#fff" />
            )}
          </TouchableOpacity>
        </View>

        {userId && (
          <TouchableOpacity
            style={styles.refreshButton}
            onPress={() => userId && fetchHistory(userId)}
          >
            <Ionicons name="refresh" size={18} color="#4A90E2" />
            <Text style={styles.refreshText}>Refresh</Text>
          </TouchableOpacity>
        )}

        {loading && !records.length ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color="#4A90E2" />
          </View>
        ) : records.length > 0 ? (
          <FlatList
            data={records}
            renderItem={renderRecord}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        ) : (
          <View style={styles.emptyContainer}>
            <Ionicons name="document-text-outline" size={80} color="#BDC3C7" />
            <Text style={styles.emptyText}>
              {userId ? 'No attendance records found' : 'Enter your Employee ID to view history'}
            </Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  content: {
    flex: 1,
    padding: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  backButton: {
    padding: 8,
    marginRight: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#2C3E50',
  },
  searchContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 8,
    padding: 16,
    fontSize: 16,
  },
  searchButton: {
    backgroundColor: '#4A90E2',
    width: 56,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
    marginBottom: 16,
  },
  refreshText: {
    color: '#4A90E2',
    fontSize: 16,
    fontWeight: '600',
  },
  listContent: {
    paddingBottom: 24,
  },
  recordCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  recordHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  dateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2C3E50',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusClockedIn: {
    backgroundColor: '#FEF5E7',
  },
  statusClockedOut: {
    backgroundColor: '#E8F8F5',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2C3E50',
  },
  recordContent: {
    gap: 12,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  timeItem: {
    alignItems: 'center',
    gap: 4,
  },
  timeLabel: {
    fontSize: 12,
    color: '#7F8C8D',
  },
  timeValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2C3E50',
  },
  divider: {
    width: 1,
    backgroundColor: '#E0E0E0',
  },
  durationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  durationText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9B59B6',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#BDC3C7',
    marginTop: 16,
    textAlign: 'center',
  },
});