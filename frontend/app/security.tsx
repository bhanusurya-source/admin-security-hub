import '@/src/utils/webAlert';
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
  TextInput,
  ScrollView,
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

type TabType = 'pending' | 'users' | 'stats' | 'logs' | 'activity' | 'feedback';

interface User {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  role: string;
  apartment: string | null;
  status: string;
  created_at: string;
}

interface PendingUser extends User {
  has_face_template: boolean;
  liveness_passed: boolean;
  device_platform: string | null;
}

interface ActivityLog {
  id: string;
  admin_name: string;
  action_type: string;
  target_user: string;
  timestamp: string;
  reason: string | null;
}

interface FeedbackItem {
  id: string;
  user_id: string | null;
  overall_experience: string;
  frt_experience: string;
  otp_reasons: string[];
  ease_of_use: number;
  trust_level: string;
  open_feedback: string;
  has_technical_issue: boolean;
  issue_type: string | null;
  submitted_at: string;
}

interface FeedbackAnalysis {
  total_submissions: number;
  overall_experience_breakdown: { [key: string]: number };
  frt_experience_breakdown: { [key: string]: number };
  otp_reasons_breakdown: { [key: string]: number };
  trust_level_breakdown: { [key: string]: number };
  avg_ease_of_use: number;
  frt_success_rate: number;
  otp_fallback_rate: number;
  comfort_rate: number;
  feedback_list: FeedbackItem[];
}

export default function Security() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('pending');
  const [pendingUsers, setPendingUsers] = useState<PendingUser[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<User[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [stats, setStats] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [feedbackAnalysis, setFeedbackAnalysis] = useState<FeedbackAnalysis | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    filterUsers();
  }, [searchQuery, allUsers]);

  const checkAuth = async () => {
    const role = await AsyncStorage.getItem('user_role');
    const token = await AsyncStorage.getItem('access_token');

    if (!token) {
      Alert.alert('Not Logged In', 'Please login first', [
        { text: 'OK', onPress: () => router.replace('/login') },
      ]);
      return;
    }

    if (role !== 'Admin') {
      Alert.alert('Access Denied', 'This section is for Admin users only', [
        { text: 'OK', onPress: () => router.back() },
      ]);
      return;
    }

    setUserRole(role);
    fetchData();
  };

  const fetchData = async () => {
    switch (activeTab) {
      case 'pending':
        await fetchPendingEnrollments();
        break;
      case 'users':
        await fetchAllUsers();
        break;
      case 'stats':
        await fetchStats();
        break;
      case 'logs':
        await fetchAccessLogs();
        break;
      case 'activity':
        await fetchActivityLogs();
        break;
      case 'feedback':
        await fetchFeedbackAnalysis();
        break;
    }
  };

  const fetchFeedbackAnalysis = async () => {
    try {
      const token = await AsyncStorage.getItem('access_token');
      const response = await axios.get(`${BACKEND_URL}/api/admin/feedback/analysis`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        setFeedbackAnalysis(response.data);
      }
    } catch (error: any) {
      // Calculate locally if API fails
      try {
        const localToken = await AsyncStorage.getItem('access_token');
        const feedbackResponse = await axios.get(`${BACKEND_URL}/api/admin/feedback`, {
          headers: { Authorization: `Bearer ${localToken}` },
        });
        if (feedbackResponse.data.success) {
          const feedback = feedbackResponse.data.feedback;
          const analysis = calculateLocalAnalysis(feedback);
          setFeedbackAnalysis(analysis);
        }
      } catch {
        setFeedbackAnalysis(null);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const calculateLocalAnalysis = (feedback: FeedbackItem[]): FeedbackAnalysis => {
    const overall: { [key: string]: number } = {};
    const frt: { [key: string]: number } = {};
    const otp: { [key: string]: number } = {};
    const trust: { [key: string]: number } = {};
    let totalEase = 0;
    let easeCount = 0;

    feedback.forEach(f => {
      overall[f.overall_experience] = (overall[f.overall_experience] || 0) + 1;
      frt[f.frt_experience] = (frt[f.frt_experience] || 0) + 1;
      if (f.trust_level) trust[f.trust_level] = (trust[f.trust_level] || 0) + 1;
      if (f.ease_of_use) { totalEase += f.ease_of_use; easeCount++; }
      f.otp_reasons?.forEach(r => { otp[r] = (otp[r] || 0) + 1; });
    });

    const frtSuccess = (frt['smooth'] || 0) + (frt['slow'] || 0);
    const frtTotal = feedback.length;
    const otpUsed = (frt['failed_otp'] || 0) + (frt['failed_completely'] || 0);
    const comfortable = (trust['very_comfortable'] || 0) + (trust['somewhat_comfortable'] || 0);
    const trustTotal = Object.values(trust).reduce((a, b) => a + b, 0);

    return {
      total_submissions: feedback.length,
      overall_experience_breakdown: overall,
      frt_experience_breakdown: frt,
      otp_reasons_breakdown: otp,
      trust_level_breakdown: trust,
      avg_ease_of_use: easeCount > 0 ? totalEase / easeCount : 0,
      frt_success_rate: frtTotal > 0 ? (frtSuccess / frtTotal) * 100 : 0,
      otp_fallback_rate: frtTotal > 0 ? (otpUsed / frtTotal) * 100 : 0,
      comfort_rate: trustTotal > 0 ? (comfortable / trustTotal) * 100 : 0,
      feedback_list: feedback,
    };
  };

  const fetchActivityLogs = async () => {
    try {
      const token = await AsyncStorage.getItem('access_token');
      const response = await axios.get(`${BACKEND_URL}/api/admin/activity-logs?limit=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        setActivityLogs(response.data.logs);
      }
    } catch (error: any) {
      // If API doesn't exist yet, show empty state
      setActivityLogs([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchAccessLogs = async () => {
    try {
      const token = await AsyncStorage.getItem('access_token');
      const response = await axios.get(`${BACKEND_URL}/api/admin/audit-logs?limit=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        setLogs(response.data.logs);
      }
    } catch (error: any) {
      Alert.alert('Error', 'Failed to fetch access logs');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchPendingEnrollments = async () => {
    try {
      const token = await AsyncStorage.getItem('access_token');
      const response = await axios.get(`${BACKEND_URL}/api/admin/enrollments`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        setPendingUsers(response.data.enrollments);
      }
    } catch (error: any) {
      Alert.alert('Error', 'Failed to fetch pending enrollments');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchAllUsers = async () => {
    try {
      const token = await AsyncStorage.getItem('access_token');
      const response = await axios.get(`${BACKEND_URL}/api/admin/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        setAllUsers(response.data.users);
        setFilteredUsers(response.data.users);
      }
    } catch (error: any) {
      Alert.alert('Error', 'Failed to fetch users');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchStats = async () => {
    try {
      const token = await AsyncStorage.getItem('access_token');
      const response = await axios.get(`${BACKEND_URL}/api/admin/stats`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        setStats(response.data.stats);
      }
    } catch (error: any) {
      Alert.alert('Error', 'Failed to fetch statistics');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const filterUsers = () => {
    if (!searchQuery.trim()) {
      setFilteredUsers(allUsers);
      return;
    }

    const query = searchQuery.toLowerCase();
    const filtered = allUsers.filter(
      (user) =>
        user.name.toLowerCase().includes(query) ||
        user.phone.toLowerCase().includes(query) ||
        user.role.toLowerCase().includes(query)
    );
    setFilteredUsers(filtered);
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const handleApprove = async (userId: string, targetType: 'enrollment' | 'user') => {
    try {
      const token = await AsyncStorage.getItem('access_token');
      await axios.post(
        `${BACKEND_URL}/api/admin/approve`,
        {
          target_id: userId,
          target_type: targetType,
          action: 'approve',
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      Alert.alert('Success', 'User approved successfully');
      fetchData();
    } catch (error: any) {
      Alert.alert('Error', 'Failed to approve user');
    }
  };

  const handleReject = async (userId: string, targetType: 'enrollment' | 'user') => {
    Alert.alert(
      'Confirm Rejection',
      'Are you sure you want to reject this user?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await AsyncStorage.getItem('access_token');
              await axios.post(
                `${BACKEND_URL}/api/admin/approve`,
                {
                  target_id: userId,
                  target_type: targetType,
                  action: 'reject',
                },
                { headers: { Authorization: `Bearer ${token}` } }
              );

              Alert.alert('Success', 'User rejected');
              fetchData();
            } catch (error: any) {
              Alert.alert('Error', 'Failed to reject user');
            }
          },
        },
      ]
    );
  };

  const handleDeleteUser = async (userId: string, userName: string) => {
    Alert.alert(
      'Delete User',
      `Are you sure you want to delete ${userName}? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await AsyncStorage.getItem('access_token');
              await axios.delete(`${BACKEND_URL}/api/admin/users/${userId}`, {
                headers: { Authorization: `Bearer ${token}` },
              });

              Alert.alert('Success', 'User deleted successfully');
              fetchAllUsers();
            } catch (error: any) {
              const errorMsg = error.response?.data?.detail || 'Failed to delete user';
              Alert.alert('Error', errorMsg);
            }
          },
        },
      ]
    );
  };

  const handleChangeStatus = async (userId: string, currentStatus: string) => {
    Alert.alert(
      'Change Status',
      'Select new status:',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approved',
          onPress: () => updateStatus(userId, 'approved'),
        },
        {
          text: 'Blocked',
          style: 'destructive',
          onPress: () => updateStatus(userId, 'blocked'),
        },
        {
          text: 'Pending',
          onPress: () => updateStatus(userId, 'pending'),
        },
      ]
    );
  };

  const updateStatus = async (userId: string, newStatus: string) => {
    try {
      const token = await AsyncStorage.getItem('access_token');
      await axios.patch(
        `${BACKEND_URL}/api/admin/users/${userId}/status?status=${newStatus}`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );

      Alert.alert('Success', `Status updated to ${newStatus}`);
      fetchAllUsers();
    } catch (error: any) {
      Alert.alert('Error', 'Failed to update status');
    }
  };

  const renderPendingUser = ({ item }: { item: PendingUser }) => (
    <View style={styles.userCard}>
      <View style={styles.userHeader}>
        <View style={styles.userInfo}>
          <Text style={styles.userName}>{item.name}</Text>
          <Text style={styles.userPhone}>{item.phone}</Text>
          <Text style={styles.userRole}>{item.role}</Text>
        </View>
      </View>

      <View style={styles.userDetails}>
        <View style={styles.detailRow}>
          <Ionicons
            name={item.has_face_template ? 'checkmark-circle' : 'close-circle'}
            size={16}
            color={item.has_face_template ? '#10B981' : '#EF4444'}
          />
          <Text style={styles.detailText}>Face Template</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons
            name={item.liveness_passed ? 'checkmark-circle' : 'close-circle'}
            size={16}
            color={item.liveness_passed ? '#10B981' : '#EF4444'}
          />
          <Text style={styles.detailText}>Liveness Check</Text>
        </View>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.actionButton, styles.approveButton]}
          onPress={() => handleApprove(item.id, 'enrollment')}
        >
          <Ionicons name="checkmark" size={18} color="#fff" />
          <Text style={styles.actionButtonText}>Approve</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.rejectButton]}
          onPress={() => handleReject(item.id, 'enrollment')}
        >
          <Ionicons name="close" size={18} color="#fff" />
          <Text style={styles.actionButtonText}>Reject</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderUser = ({ item }: { item: User }) => (
    <View style={styles.userCard}>
      <View style={styles.userHeader}>
        <View style={styles.userInfo}>
          <Text style={styles.userName}>{item.name}</Text>
          <Text style={styles.userPhone}>{item.phone}</Text>
          <Text style={styles.userRole}>{item.role}</Text>
          {item.apartment && (
            <Text style={styles.userApartment}>Unit: {item.apartment}</Text>
          )}
        </View>
        <View style={[styles.statusBadge, getStatusStyle(item.status)]}>
          <Text style={styles.statusText}>{item.status}</Text>
        </View>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.actionButton, styles.statusButton]}
          onPress={() => handleChangeStatus(item.id, item.status)}
        >
          <Ionicons name="swap-horizontal" size={18} color="#fff" />
          <Text style={styles.actionButtonText}>Status</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.deleteButton]}
          onPress={() => handleDeleteUser(item.id, item.name)}
        >
          <Ionicons name="trash" size={18} color="#fff" />
          <Text style={styles.actionButtonText}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'approved':
        return { backgroundColor: '#D1FAE5' };
      case 'pending':
        return { backgroundColor: '#FEF3C7' };
      case 'blocked':
        return { backgroundColor: '#FEE2E2' };
      default:
        return { backgroundColor: '#F3F4F6' };
    }
  };

  const renderStats = () => {
    if (!stats) return null;

    return (
      <ScrollView style={styles.statsContainer}>
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>{stats.total_users}</Text>
            <Text style={styles.statLabel}>Total Users</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>{stats.approved_users}</Text>
            <Text style={styles.statLabel}>Approved</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>{stats.pending_enrollments}</Text>
            <Text style={styles.statLabel}>Pending</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>{stats.pending_devices}</Text>
            <Text style={styles.statLabel}>Pending Devices</Text>
          </View>
        </View>

        <View style={styles.statsSection}>
          <Text style={styles.statsSectionTitle}>Authentication Statistics</Text>
          <View style={styles.statsRow}>
            <Text style={styles.statsRowLabel}>Failed Auths (24h):</Text>
            <Text style={styles.statsRowValue}>{stats.failed_auths_24h}</Text>
          </View>
          <View style={styles.statsRow}>
            <Text style={styles.statsRowLabel}>FRT Authentications:</Text>
            <Text style={styles.statsRowValue}>{stats.frt_authentications}</Text>
          </View>
          <View style={styles.statsRow}>
            <Text style={styles.statsRowLabel}>OTP Authentications:</Text>
            <Text style={styles.statsRowValue}>{stats.otp_authentications}</Text>
          </View>
          <View style={styles.statsRow}>
            <Text style={styles.statsRowLabel}>FRT Adoption Rate:</Text>
            <Text style={[styles.statsRowValue, styles.statsHighlight]}>
              {stats.frt_adoption_rate}%
            </Text>
          </View>
        </View>
      </ScrollView>
    );
  };

  const renderLogs = () => {
    const formatDate = (dateString: string) => {
      if (!dateString) return 'Unknown time';
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    };

    const getMethodIcon = (method: string, result: string) => {
      if (result === 'success') {
        switch (method?.toLowerCase()) {
          case 'face':
          case 'frt':
            return { name: 'scan', color: '#10B981' };
          case 'otp':
            return { name: 'keypad', color: '#3B82F6' };
          default:
            return { name: 'checkmark-circle', color: '#10B981' };
        }
      } else {
        return { name: 'close-circle', color: '#EF4444' };
      }
    };

    const getMethodLabel = (method: string, result: string) => {
      const methodName = method === 'face' || method === 'frt' ? 'Face Recognition' : 
                        method === 'otp' ? 'OTP' : method || 'Unknown';
      const resultLabel = result === 'success' ? 'Success' : 'Failed';
      return `${methodName} Login - ${resultLabel}`;
    };

    return (
      <FlatList
        data={logs}
        keyExtractor={(item, index) => item.id || index.toString()}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        renderItem={({ item }) => {
          const icon = getMethodIcon(item.method, item.result);
          return (
            <View style={styles.logCard}>
              <View style={[styles.logIconContainer, { backgroundColor: item.result === 'success' ? '#D1FAE5' : '#FEE2E2' }]}>
                <Ionicons name={icon.name as any} size={24} color={icon.color} />
              </View>
              <View style={styles.logContent}>
                <Text style={styles.logAction}>{getMethodLabel(item.method, item.result)}</Text>
                <Text style={styles.logUser}>
                  {item.phone ? `Phone: ${item.phone}` : item.user_id ? `User: ${item.user_id.substring(0, 8)}...` : 'Unknown User'}
                </Text>
                <Text style={styles.logTime}>{formatDate(item.timestamp)}</Text>
                {item.reason && (
                  <Text style={styles.logDetails}>Reason: {item.reason}</Text>
                )}
                {item.confidence && (
                  <Text style={styles.logConfidence}>Confidence: {item.confidence.toFixed(1)}%</Text>
                )}
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="document-text-outline" size={80} color="#CBD5E1" />
            <Text style={styles.emptyText}>No access logs found</Text>
            <Text style={styles.emptySubtext}>Login attempts will appear here</Text>
          </View>
        }
      />
    );
  };

  const renderActivityLogs = () => {
    const formatDate = (dateString: string) => {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    };

    const getActionIcon = (action: string) => {
      switch (action?.toLowerCase()) {
        case 'approve':
        case 'approved':
          return { name: 'checkmark-circle', color: '#10B981' };
        case 'reject':
        case 'rejected':
          return { name: 'close-circle', color: '#EF4444' };
        case 'device_approval':
        case 'device_approved':
          return { name: 'phone-portrait', color: '#3B82F6' };
        default:
          return { name: 'create', color: '#64748B' };
      }
    };

    const getActionLabel = (action: string) => {
      switch (action?.toLowerCase()) {
        case 'approve':
        case 'approved':
          return 'User Approved';
        case 'reject':
        case 'rejected':
          return 'User Rejected';
        case 'device_approval':
        case 'device_approved':
          return 'Device Approved';
        default:
          return action?.replace(/_/g, ' ') || 'Unknown Action';
      }
    };

    return (
      <FlatList
        data={activityLogs}
        keyExtractor={(item, index) => item.id || index.toString()}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        renderItem={({ item }) => {
          const icon = getActionIcon(item.action_type);
          return (
            <View style={styles.activityCard}>
              <View style={styles.activityIconContainer}>
                <Ionicons name={icon.name as any} size={24} color={icon.color} />
              </View>
              <View style={styles.activityContent}>
                <Text style={styles.activityAction}>{getActionLabel(item.action_type)}</Text>
                <View style={styles.activityRow}>
                  <Ionicons name="person" size={14} color="#64748B" />
                  <Text style={styles.activityTarget}>Target: {item.target_user || 'N/A'}</Text>
                </View>
                <View style={styles.activityRow}>
                  <Ionicons name="shield" size={14} color="#64748B" />
                  <Text style={styles.activityAdmin}>By: {item.admin_name || 'Admin'}</Text>
                </View>
                <Text style={styles.activityTime}>{formatDate(item.timestamp)}</Text>
                {item.reason && (
                  <View style={styles.activityReasonContainer}>
                    <Text style={styles.activityReasonLabel}>Reason:</Text>
                    <Text style={styles.activityReason}>{item.reason}</Text>
                  </View>
                )}
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="clipboard-outline" size={80} color="#CBD5E1" />
            <Text style={styles.emptyText}>No admin activity logs</Text>
            <Text style={styles.emptySubtext}>Activity will appear when admins approve, reject, or manage users</Text>
          </View>
        }
      />
    );
  };

  const renderFeedbackAnalysis = () => {
    if (!feedbackAnalysis) {
      return (
        <View style={styles.emptyContainer}>
          <Ionicons name="analytics-outline" size={80} color="#CBD5E1" />
          <Text style={styles.emptyText}>No feedback data yet</Text>
          <Text style={styles.emptySubtext}>Feedback will appear when users submit their responses</Text>
        </View>
      );
    }

    const experienceLabels: { [key: string]: string } = {
      very_good: '⭐ Very Good',
      good: '🙂 Good',
      average: '😐 Average',
      poor: '⚠️ Poor',
    };

    const frtLabels: { [key: string]: string } = {
      smooth: 'Worked smoothly',
      slow: 'Worked slowly',
      failed_otp: 'Failed → OTP used',
      failed_completely: 'Failed completely',
    };

    const trustLabels: { [key: string]: string } = {
      very_comfortable: 'Very comfortable',
      somewhat_comfortable: 'Somewhat comfortable',
      not_comfortable: 'Not comfortable',
      prefer_otp: 'Prefer OTP only',
    };

    const otpLabels: { [key: string]: string } = {
      face_not_detected: 'Face not detected',
      poor_lighting: 'Poor lighting',
      camera_issue: 'Camera issue',
      app_error: 'App error',
      not_comfortable: 'User preference',
      other: 'Other',
    };

    return (
      <ScrollView 
        style={styles.statsScrollView}
        contentContainerStyle={styles.statsContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* High-Level Metrics */}
        <Text style={styles.feedbackSectionTitle}>High-Level Metrics</Text>
        <View style={styles.metricsGrid}>
          <View style={[styles.metricCard, { backgroundColor: '#EFF6FF' }]}>
            <Text style={styles.metricValue}>{feedbackAnalysis.total_submissions}</Text>
            <Text style={styles.metricLabel}>Total Submissions</Text>
          </View>
          <View style={[styles.metricCard, { backgroundColor: '#F0FDF4' }]}>
            <Text style={styles.metricValue}>{feedbackAnalysis.frt_success_rate.toFixed(0)}%</Text>
            <Text style={styles.metricLabel}>FRT Success Rate</Text>
          </View>
          <View style={[styles.metricCard, { backgroundColor: '#FEF3C7' }]}>
            <Text style={styles.metricValue}>{feedbackAnalysis.otp_fallback_rate.toFixed(0)}%</Text>
            <Text style={styles.metricLabel}>OTP Fallback</Text>
          </View>
          <View style={[styles.metricCard, { backgroundColor: '#F5F3FF' }]}>
            <Text style={styles.metricValue}>{feedbackAnalysis.comfort_rate.toFixed(0)}%</Text>
            <Text style={styles.metricLabel}>Comfort with FRT</Text>
          </View>
        </View>

        {/* Ease of Use Score */}
        <View style={styles.easeCard}>
          <Text style={styles.easeLabel}>Avg. Ease of Use</Text>
          <View style={styles.easeRow}>
            {[1, 2, 3, 4, 5].map(n => (
              <View 
                key={n} 
                style={[
                  styles.easeCircle, 
                  n <= Math.round(feedbackAnalysis.avg_ease_of_use) && styles.easeCircleFilled
                ]}
              >
                <Text style={[
                  styles.easeNumber,
                  n <= Math.round(feedbackAnalysis.avg_ease_of_use) && styles.easeNumberFilled
                ]}>{n}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.easeScore}>{feedbackAnalysis.avg_ease_of_use.toFixed(1)} / 5</Text>
        </View>

        {/* Overall Experience Breakdown */}
        <Text style={styles.feedbackSectionTitle}>Overall Experience</Text>
        <View style={styles.breakdownCard}>
          {Object.entries(feedbackAnalysis.overall_experience_breakdown).map(([key, count]) => (
            <View key={key} style={styles.breakdownRow}>
              <Text style={styles.breakdownLabel}>{experienceLabels[key] || key}</Text>
              <View style={styles.breakdownBarContainer}>
                <View 
                  style={[
                    styles.breakdownBar, 
                    { width: `${(count / feedbackAnalysis.total_submissions) * 100}%` }
                  ]} 
                />
              </View>
              <Text style={styles.breakdownCount}>{count}</Text>
            </View>
          ))}
        </View>

        {/* FRT Experience Breakdown */}
        <Text style={styles.feedbackSectionTitle}>Face Recognition Performance</Text>
        <View style={styles.breakdownCard}>
          {Object.entries(feedbackAnalysis.frt_experience_breakdown).map(([key, count]) => (
            <View key={key} style={styles.breakdownRow}>
              <Text style={styles.breakdownLabel}>{frtLabels[key] || key}</Text>
              <View style={styles.breakdownBarContainer}>
                <View 
                  style={[
                    styles.breakdownBar,
                    { 
                      width: `${(count / feedbackAnalysis.total_submissions) * 100}%`,
                      backgroundColor: key === 'smooth' ? '#10B981' : key === 'slow' ? '#F59E0B' : '#EF4444'
                    }
                  ]} 
                />
              </View>
              <Text style={styles.breakdownCount}>{count}</Text>
            </View>
          ))}
        </View>

        {/* Trust Level Breakdown */}
        <Text style={styles.feedbackSectionTitle}>Trust & Comfort</Text>
        <View style={styles.breakdownCard}>
          {Object.entries(feedbackAnalysis.trust_level_breakdown).map(([key, count]) => (
            <View key={key} style={styles.breakdownRow}>
              <Text style={styles.breakdownLabel}>{trustLabels[key] || key}</Text>
              <View style={styles.breakdownBarContainer}>
                <View 
                  style={[
                    styles.breakdownBar,
                    { 
                      width: `${(count / Object.values(feedbackAnalysis.trust_level_breakdown).reduce((a, b) => a + b, 0)) * 100}%`,
                      backgroundColor: '#8B5CF6'
                    }
                  ]} 
                />
              </View>
              <Text style={styles.breakdownCount}>{count}</Text>
            </View>
          ))}
        </View>

        {/* OTP Reasons */}
        {Object.keys(feedbackAnalysis.otp_reasons_breakdown).length > 0 && (
          <>
            <Text style={styles.feedbackSectionTitle}>OTP Usage Reasons</Text>
            <View style={styles.breakdownCard}>
              {Object.entries(feedbackAnalysis.otp_reasons_breakdown).map(([key, count]) => (
                <View key={key} style={styles.breakdownRow}>
                  <Text style={styles.breakdownLabel}>{otpLabels[key] || key}</Text>
                  <Text style={styles.breakdownCount}>{count}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Free-Text Feedback */}
        {feedbackAnalysis.feedback_list.filter(f => f.open_feedback).length > 0 && (
          <>
            <Text style={styles.feedbackSectionTitle}>Free-Text Feedback</Text>
            {feedbackAnalysis.feedback_list
              .filter(f => f.open_feedback)
              .slice(0, 5)
              .map((f, idx) => (
                <View key={idx} style={styles.feedbackTextCard}>
                  <Text style={styles.feedbackText}>&quot;{f.open_feedback}&quot;</Text>
                  <Text style={styles.feedbackDate}>
                    {new Date(f.submitted_at).toLocaleDateString()}
                  </Text>
                </View>
              ))}
          </>
        )}
      </ScrollView>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#1E293B" />
          </TouchableOpacity>
          <Text style={styles.title}>Admin Panel</Text>
        </View>

        {/* Tab Row 1 */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'pending' && styles.tabActive]}
            onPress={() => {
              setActiveTab('pending');
              setLoading(true);
              fetchPendingEnrollments();
            }}
          >
            <Ionicons
              name="time"
              size={18}
              color={activeTab === 'pending' ? '#2563EB' : '#64748B'}
            />
            <Text
              style={[styles.tabText, activeTab === 'pending' && styles.tabTextActive]}
            >
              Pending
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tab, activeTab === 'users' && styles.tabActive]}
            onPress={() => {
              setActiveTab('users');
              setLoading(true);
              fetchAllUsers();
            }}
          >
            <Ionicons
              name="people"
              size={18}
              color={activeTab === 'users' ? '#2563EB' : '#64748B'}
            />
            <Text style={[styles.tabText, activeTab === 'users' && styles.tabTextActive]}>
              Users
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tab, activeTab === 'stats' && styles.tabActive]}
            onPress={() => {
              setActiveTab('stats');
              setLoading(true);
              fetchStats();
            }}
          >
            <Ionicons
              name="stats-chart"
              size={18}
              color={activeTab === 'stats' ? '#2563EB' : '#64748B'}
            />
            <Text style={[styles.tabText, activeTab === 'stats' && styles.tabTextActive]}>
              Stats
            </Text>
          </TouchableOpacity>
        </View>

        {/* Tab Row 2 */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'logs' && styles.tabActive]}
            onPress={() => {
              setActiveTab('logs');
              setLoading(true);
              fetchAccessLogs();
            }}
          >
            <Ionicons
              name="document-text"
              size={18}
              color={activeTab === 'logs' ? '#2563EB' : '#64748B'}
            />
            <Text style={[styles.tabText, activeTab === 'logs' && styles.tabTextActive]}>
              Logs
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tab, activeTab === 'activity' && styles.tabActive]}
            onPress={() => {
              setActiveTab('activity');
              setLoading(true);
              fetchActivityLogs();
            }}
          >
            <Ionicons
              name="clipboard"
              size={18}
              color={activeTab === 'activity' ? '#2563EB' : '#64748B'}
            />
            <Text style={[styles.tabText, activeTab === 'activity' && styles.tabTextActive]}>
              Activity
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tab, activeTab === 'feedback' && styles.tabActive]}
            onPress={() => {
              setActiveTab('feedback');
              setLoading(true);
              fetchFeedbackAnalysis();
            }}
          >
            <Ionicons
              name="analytics"
              size={18}
              color={activeTab === 'feedback' ? '#2563EB' : '#64748B'}
            />
            <Text style={[styles.tabText, activeTab === 'feedback' && styles.tabTextActive]}>
              Feedback
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'users' && (
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={20} color="#64748B" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by name, phone, or role"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        )}

        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color="#2563EB" />
          </View>
        ) : activeTab === 'stats' ? (
          renderStats()
        ) : activeTab === 'logs' ? (
          renderLogs()
        ) : activeTab === 'activity' ? (
          renderActivityLogs()
        ) : activeTab === 'feedback' ? (
          renderFeedbackAnalysis()
        ) : (
          <FlatList
            data={activeTab === 'pending' ? pendingUsers : filteredUsers}
            renderItem={(activeTab === 'pending' ? renderPendingUser : renderUser) as any}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="folder-open-outline" size={80} color="#CBD5E1" />
                <Text style={styles.emptyText}>
                  {activeTab === 'pending'
                    ? 'No pending enrollments'
                    : 'No users found'}
                </Text>
              </View>
            }
          />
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
    marginBottom: 16,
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
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 4,
    marginBottom: 8,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    borderRadius: 8,
    gap: 4,
  },
  tabActive: {
    backgroundColor: '#EFF6FF',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  tabTextActive: {
    color: '#2563EB',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    marginBottom: 16,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    padding: 12,
    fontSize: 15,
  },
  listContent: {
    paddingBottom: 24,
  },
  userCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    ...cardShadow,
  },
  userHeader: {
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
  userPhone: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 2,
  },
  userRole: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 2,
  },
  userApartment: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1E293B',
    textTransform: 'capitalize',
  },
  userDetails: {
    marginBottom: 12,
    gap: 8,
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
    marginTop: 8,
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
  approveButton: {
    backgroundColor: '#10B981',
  },
  rejectButton: {
    backgroundColor: '#EF4444',
  },
  statusButton: {
    backgroundColor: '#F59E0B',
  },
  deleteButton: {
    backgroundColor: '#EF4444',
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  statsScrollView: {
    flex: 1,
  },
  statsContent: {
    padding: 16,
    paddingBottom: 32,
  },
  statsContainer: {
    flex: 1,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    ...cardShadow,
  },
  statNumber: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#2563EB',
  },
  statLabel: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
  },
  statsSection: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
  },
  statsSectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 16,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  statsRowLabel: {
    fontSize: 14,
    color: '#64748B',
  },
  statsRowValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  statsHighlight: {
    color: '#2563EB',
    fontSize: 16,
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
    paddingTop: 60,
  },
  emptyText: {
    fontSize: 16,
    color: '#94A3B8',
    marginTop: 16,
  },
  logCard: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    ...cardShadow,
  },
  logIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  logContent: {
    flex: 1,
  },
  logAction: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
    textTransform: 'capitalize',
  },
  logUser: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  logTime: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
  },
  logDetails: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 4,
    fontStyle: 'italic',
  },
  logConfidence: {
    fontSize: 11,
    color: '#10B981',
    marginTop: 2,
    fontWeight: '600',
  },
  activityCard: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#2563EB',
    ...cardShadow,
  },
  activityIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  activityContent: {
    flex: 1,
  },
  activityAction: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  activityTarget: {
    fontSize: 13,
    color: '#475569',
  },
  activityAdmin: {
    fontSize: 12,
    color: '#64748B',
  },
  activityTime: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 6,
  },
  activityReasonContainer: {
    marginTop: 8,
    padding: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 6,
  },
  activityReasonLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 2,
  },
  activityReason: {
    fontSize: 12,
    color: '#475569',
    fontStyle: 'italic',
  },
  emptySubtext: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 8,
    textAlign: 'center',
    paddingHorizontal: 40,
  },
  // Feedback Analysis Styles
  feedbackSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 12,
    marginTop: 16,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  metricCard: {
    flex: 1,
    minWidth: '45%',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    ...cardShadow,
  },
  metricValue: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1E293B',
  },
  metricLabel: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 4,
    textAlign: 'center',
  },
  easeCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
    ...cardShadow,
  },
  easeLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 12,
  },
  easeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  easeCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  easeCircleFilled: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  easeNumber: {
    fontSize: 16,
    fontWeight: '600',
    color: '#64748B',
  },
  easeNumberFilled: {
    color: '#fff',
  },
  easeScore: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E293B',
    marginTop: 12,
  },
  breakdownCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    ...cardShadow,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  breakdownLabel: {
    flex: 1,
    fontSize: 13,
    color: '#475569',
  },
  breakdownBarContainer: {
    flex: 1,
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    marginHorizontal: 8,
  },
  breakdownBar: {
    height: '100%',
    backgroundColor: '#2563EB',
    borderRadius: 4,
  },
  breakdownCount: {
    width: 30,
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
    textAlign: 'right',
  },
  feedbackTextCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderLeftWidth: 3,
    borderLeftColor: '#2563EB',
    ...cardShadow,
  },
  feedbackText: {
    fontSize: 13,
    color: '#475569',
    fontStyle: 'italic',
    lineHeight: 20,
  },
  feedbackDate: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 8,
  },
});
