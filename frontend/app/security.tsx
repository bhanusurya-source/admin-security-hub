import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface AccessRequest {
  id: string;
  user_id: string | null;
  user: any;
  method: string;
  result: string;
  confidence: number | null;
  timestamp: string;
}

export default function Security() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [userRole, setUserRole] = useState<string | null>(null);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    const role = await AsyncStorage.getItem('user_role');
    const token = await AsyncStorage.getItem('access_token');

    if (!token) {
      Alert.alert('Not Logged In', 'Please login first', [
        { text: 'OK', onPress: () => router.replace('/login') },
      ]);
      return;
    }

    if (role !== 'Security' && role !== 'Admin') {
      Alert.alert('Access Denied', 'This section is for Security and Admin users only', [
        { text: 'OK', onPress: () => router.back() },
      ]);
      return;
    }

    setUserRole(role);
    fetchAccessRequests();
  };

  const fetchAccessRequests = async () => {
    try {
      const token = await AsyncStorage.getItem('access_token');

      const response = await axios.get(`${BACKEND_URL}/api/security/access-requests`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        setRequests(response.data.requests);
      }
    } catch (error: any) {
      Alert.alert('Error', 'Failed to fetch access requests');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchAccessRequests();
  };

  const makeDecision = async (userId: string, decision: 'allow' | 'deny') => {
    try {
      const token = await AsyncStorage.getItem('access_token');

      await axios.post(
        `${BACKEND_URL}/api/security/decision`,
        {
          user_id: userId,
          decision: decision,
          reason: `Manual ${decision} by security`,
          manual_override: true,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      Alert.alert('Success', `Access ${decision}ed`);
      fetchAccessRequests();
    } catch (error: any) {
      Alert.alert('Error', 'Failed to record decision');
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusColor = (result: string) => {
    switch (result) {
      case 'success':
        return '#10B981';
      case 'failure':
        return '#EF4444';
      case 'pending':
        return '#F59E0B';
      default:
        return '#64748B';
    }
  };

  const renderRequest = ({ item }: { item: AccessRequest }) => (
    <View style={styles.requestCard}>
      <View style={styles.requestHeader}>
        <View style={styles.userInfo}>
          {item.user ? (
            <>
              <Text style={styles.userName}>{item.user.name}</Text>
              <Text style={styles.userRole}>{item.user.role}</Text>
              {item.user.apartment && (
                <Text style={styles.userApartment}>Unit: {item.user.apartment}</Text>
              )}
            </>
          ) : (
            <Text style={styles.unknownUser}>Unknown User</Text>
          )}
        </View>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.result) }]}>
          <Text style={styles.statusText}>{item.result.toUpperCase()}</Text>
        </View>
      </View>

      <View style={styles.requestDetails}>
        <View style={styles.detailRow}>
          <Ionicons name="shield-checkmark" size={16} color="#64748B" />
          <Text style={styles.detailText}>Method: {item.method}</Text>
        </View>

        <View style={styles.detailRow}>
          <Ionicons name="time" size={16} color="#64748B" />
          <Text style={styles.detailText}>{formatTime(item.timestamp)}</Text>
        </View>

        {item.confidence && (
          <View style={styles.detailRow}>
            <Ionicons name="analytics" size={16} color="#64748B" />
            <Text style={styles.detailText}>
              Confidence: {Math.round(item.confidence)}%
            </Text>
          </View>
        )}
      </View>

      {item.user_id && item.result === 'success' && (
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.allowButton]}
            onPress={() => makeDecision(item.user_id!, 'allow')}
          >
            <Ionicons name="checkmark-circle" size={20} color="#fff" />
            <Text style={styles.actionButtonText}>Allow</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.denyButton]}
            onPress={() => makeDecision(item.user_id!, 'deny')}
          >
            <Ionicons name="close-circle" size={20} color="#fff" />
            <Text style={styles.actionButtonText}>Deny</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#1E293B" />
          </TouchableOpacity>
          <Text style={styles.title}>Security (Admin)</Text>
        </View>

        <View style={styles.statsBar}>
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{requests.length}</Text>
            <Text style={styles.statLabel}>Total Requests</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>
              {requests.filter((r) => r.result === 'success').length}
            </Text>
            <Text style={styles.statLabel}>Successful</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>
              {requests.filter((r) => r.result === 'failure').length}
            </Text>
            <Text style={styles.statLabel}>Failed</Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color="#2563EB" />
          </View>
        ) : requests.length > 0 ? (
          <FlatList
            data={requests}
            renderItem={renderRequest}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
          />
        ) : (
          <View style={styles.emptyContainer}>
            <Ionicons name="shield-checkmark-outline" size={80} color="#CBD5E1" />
            <Text style={styles.emptyText}>No access requests yet</Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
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
    color: '#1E293B',
  },
  statsBar: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    gap: 16,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2563EB',
  },
  statLabel: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
  },
  listContent: {
    paddingBottom: 24,
  },
  requestCard: {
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
  requestHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E293B',
  },
  userRole: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 2,
  },
  userApartment: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 2,
  },
  unknownUser: {
    fontSize: 16,
    color: '#EF4444',
    fontStyle: 'italic',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#fff',
  },
  requestDetails: {
    gap: 8,
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailText: {
    fontSize: 14,
    color: '#64748B',
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 8,
    gap: 6,
  },
  allowButton: {
    backgroundColor: '#10B981',
  },
  denyButton: {
    backgroundColor: '#EF4444',
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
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
    color: '#94A3B8',
    marginTop: 16,
  },
});