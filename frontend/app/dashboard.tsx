import '@/src/utils/webAlert';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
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
    shadowRadius: 8,
  },
  android: {
    elevation: 3,
  },
  web: {
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
  },
  default: {},
});

const smallShadow = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  android: {
    elevation: 2,
  },
  web: {
    boxShadow: '0 1px 4px rgba(0, 0, 0, 0.05)',
  },
  default: {},
});

interface UserProfile {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  role: string;
  apartment: string | null;
  status: string;
  created_at: string;
}

interface Device {
  id: string;
  platform: string;
  device_name: string | null;
  is_primary: boolean;
  status: string;
  last_seen: string;
}

interface AccessRecord {
  method: string;
  result: string;
  timestamp: string;
}

export default function Dashboard() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [recentAccess, setRecentAccess] = useState<AccessRecord[]>([]);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    const token = await AsyncStorage.getItem('access_token');

    if (!token) {
      Alert.alert('Not Logged In', 'Please login first', [
        { text: 'OK', onPress: () => router.replace('/login') },
      ]);
      return;
    }

    fetchProfile();
  };

  const fetchProfile = async () => {
    try {
      const token = await AsyncStorage.getItem('access_token');

      const response = await axios.get(`${BACKEND_URL}/api/user/profile`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        setProfile(response.data.profile);
        setDevices(response.data.devices);
        setRecentAccess(response.data.recent_access);
      }
    } catch (error: any) {
      Alert.alert('Error', 'Failed to fetch profile');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          await AsyncStorage.clear();
          router.replace('/');
        },
      },
    ]);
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
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#2563EB" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#1E293B" />
          </TouchableOpacity>
          <Text style={styles.title}>Dashboard</Text>
          <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
            <Ionicons name="log-out" size={24} color="#EF4444" />
          </TouchableOpacity>
        </View>

        {profile && (
          <View style={styles.profileCard}>
            <View style={styles.profileHeader}>
              <View style={styles.avatar}>
                <Ionicons name="person" size={40} color="#2563EB" />
              </View>
              <View style={styles.profileInfo}>
                <Text style={styles.profileName}>{profile.name}</Text>
                <Text style={styles.profileRole}>{profile.role}</Text>
              </View>
            </View>

            <View style={styles.profileDetails}>
              <View style={styles.detailRow}>
                <Ionicons name="call" size={18} color="#64748B" />
                <Text style={styles.detailText}>{profile.phone}</Text>
              </View>

              {profile.email && (
                <View style={styles.detailRow}>
                  <Ionicons name="mail" size={18} color="#64748B" />
                  <Text style={styles.detailText}>{profile.email}</Text>
                </View>
              )}

              {profile.apartment && (
                <View style={styles.detailRow}>
                  <Ionicons name="home" size={18} color="#64748B" />
                  <Text style={styles.detailText}>Unit {profile.apartment}</Text>
                </View>
              )}

              <View style={styles.detailRow}>
                <Ionicons name="shield-checkmark" size={18} color="#64748B" />
                <Text style={styles.detailText}>Status: {profile.status}</Text>
              </View>

              <View style={styles.detailRow}>
                <Ionicons name="calendar" size={18} color="#64748B" />
                <Text style={styles.detailText}>
                  Joined: {formatDate(profile.created_at)}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.adminPanelButton, { backgroundColor: '#2563EB' }]}
              onPress={() => router.push('/visitors')}
            >
              <Ionicons name="ticket" size={20} color="#fff" />
              <Text style={styles.adminPanelButtonText}>Visitor Passes</Text>
              <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.8)" />
            </TouchableOpacity>

            {['Admin', 'Staff', 'Security'].includes(profile.role) && (
              <TouchableOpacity
                style={[styles.adminPanelButton, { backgroundColor: '#059669' }]}
                onPress={() => router.push('/gate')}
              >
                <Ionicons name="shield-checkmark" size={20} color="#fff" />
                <Text style={styles.adminPanelButtonText}>Gate Check</Text>
                <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.8)" />
              </TouchableOpacity>
            )}

            {profile.role === 'Admin' && (
              <TouchableOpacity
                style={[styles.adminPanelButton, { backgroundColor: '#7C3AED' }]}
                onPress={() => router.push('/visitor-log')}
                testID="visitor-log-button"
              >
                <Ionicons name="list" size={20} color="#fff" />
                <Text style={styles.adminPanelButtonText}>Visitor Log</Text>
                <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.8)" />
              </TouchableOpacity>
            )}

            {/* Admin Panel Button - Only visible for Admin users */}
            {profile.role === 'Admin' && (
              <TouchableOpacity 
                style={styles.adminPanelButton}
                onPress={() => router.push('/security')}
              >
                <Ionicons name="shield" size={20} color="#fff" />
                <Text style={styles.adminPanelButtonText}>Admin Panel</Text>
                <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.8)" />
              </TouchableOpacity>
            )}
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Registered Devices</Text>
          {devices.map((device) => (
            <View key={device.id} style={styles.deviceCard}>
              <View style={styles.deviceHeader}>
                <Ionicons
                  name={device.platform === 'ios' ? 'phone-portrait' : 'phone-portrait'}
                  size={24}
                  color="#2563EB"
                />
                <View style={styles.deviceInfo}>
                  <Text style={styles.deviceName}>
                    {device.device_name || `${device.platform} Device`}
                  </Text>
                  <Text style={styles.devicePlatform}>{device.platform}</Text>
                </View>
                {device.is_primary && (
                  <View style={styles.primaryBadge}>
                    <Text style={styles.primaryText}>Primary</Text>
                  </View>
                )}
              </View>

              <View style={styles.deviceDetails}>
                <Text style={styles.deviceStatus}>
                  Status: <Text style={{ color: device.status === 'approved' ? '#10B981' : '#F59E0B' }}>
                    {device.status}
                  </Text>
                </Text>
                <Text style={styles.deviceLastSeen}>
                  Last seen: {formatTime(device.last_seen)}
                </Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Access</Text>
          {recentAccess.length > 0 ? (
            recentAccess.map((access, index) => (
              <View key={index} style={styles.accessCard}>
                <View style={styles.accessHeader}>
                  <Ionicons
                    name={access.method === 'FRT' ? 'scan' : 'phone-portrait'}
                    size={20}
                    color={access.result === 'success' ? '#10B981' : '#EF4444'}
                  />
                  <Text style={styles.accessMethod}>{access.method}</Text>
                  <View
                    style={[
                      styles.accessStatus,
                      {
                        backgroundColor:
                          access.result === 'success' ? '#D1FAE5' : '#FEE2E2',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.accessStatusText,
                        {
                          color: access.result === 'success' ? '#059669' : '#DC2626',
                        },
                      ]}
                    >
                      {access.result}
                    </Text>
                  </View>
                </View>
                <Text style={styles.accessTime}>{formatTime(access.timestamp)}</Text>
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>No recent access records</Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  backButton: {
    padding: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1E293B',
  },
  logoutButton: {
    padding: 8,
  },
  profileCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    ...cardShadow,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 16,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1E293B',
  },
  profileRole: {
    fontSize: 16,
    color: '#64748B',
    marginTop: 4,
  },
  profileDetails: {
    gap: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  detailText: {
    fontSize: 15,
    color: '#475569',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 12,
  },
  deviceCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    ...smallShadow,
  },
  deviceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 12,
  },
  deviceInfo: {
    flex: 1,
  },
  deviceName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1E293B',
  },
  devicePlatform: {
    fontSize: 13,
    color: '#64748B',
    textTransform: 'capitalize',
  },
  primaryBadge: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  primaryText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1D4ED8',
  },
  deviceDetails: {
    marginTop: 8,
  },
  deviceStatus: {
    fontSize: 13,
    color: '#64748B',
    textTransform: 'capitalize',
  },
  deviceLastSeen: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
  },
  accessCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    ...smallShadow,
  },
  accessHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  accessMethod: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#1E293B',
  },
  accessStatus: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  accessStatusText: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  accessTime: {
    fontSize: 13,
    color: '#64748B',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: '#94A3B8',
    fontStyle: 'italic',
  },
  adminPanelButton: {
    backgroundColor: '#7C3AED',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    gap: 8,
  },
  adminPanelButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
});