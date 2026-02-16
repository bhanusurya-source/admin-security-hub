import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Platform, 
  ScrollView, 
  Image 
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Logo URL
const COMMUNIDY_LOGO = 'https://customer-assets.emergentagent.com/job_0732d7ad-fac7-49c3-91f2-f038f51552d6/artifacts/ey3wmsre_CommunIDy_New%20Logo.JPG';

// Platform-specific shadow styles
const cardShadow = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
  },
  android: {
    elevation: 6,
  },
  web: {
    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.12)',
  },
  default: {},
});

const lightShadow = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  android: {
    elevation: 3,
  },
  web: {
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  default: {},
});

export default function Home() {
  const router = useRouter();
  const [userStatus, setUserStatus] = useState<'none' | 'pending' | 'approved'>('none');
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    checkUserStatus();
  }, []);

  const checkUserStatus = async () => {
    try {
      const status = await AsyncStorage.getItem('user_status');
      const token = await AsyncStorage.getItem('access_token');
      
      if (status === 'pending') {
        setUserStatus('pending');
      } else if (status === 'approved') {
        setUserStatus('approved');
      }
      
      if (token) {
        setIsLoggedIn(true);
      }
    } catch (error) {
      console.log('Error checking user status:', error);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Section */}
        <View style={styles.header}>
          <View style={styles.topBar}>
            <Image 
              source={{ uri: COMMUNIDY_LOGO }} 
              style={styles.logo}
              resizeMode="contain"
            />
            <TouchableOpacity style={styles.settingsButton}>
              <Ionicons name="settings-outline" size={24} color="#64748B" />
            </TouchableOpacity>
          </View>
          
          <Text style={styles.tagline}>Smart Identity. Secure Communities.</Text>
          
          <View style={styles.trustLine}>
            <Ionicons name="shield-checkmark" size={14} color="#10B981" />
            <Text style={styles.trustText}>Secure</Text>
            <View style={styles.trustDot} />
            <Ionicons name="lock-closed" size={14} color="#10B981" />
            <Text style={styles.trustText}>Private</Text>
            <View style={styles.trustDot} />
            <Ionicons name="phone-portrait" size={14} color="#10B981" />
            <Text style={styles.trustText}>Device Verified</Text>
          </View>
        </View>

        {/* Primary Section - New Users */}
        <Link href="/enroll" asChild>
          <TouchableOpacity style={styles.primaryCard} activeOpacity={0.9}>
            <View style={styles.primaryIconContainer}>
              <Ionicons name="shield-checkmark" size={36} color="#fff" />
            </View>
            <View style={styles.primaryContent}>
              <Text style={styles.primaryTitle}>Secure Face Enrollment</Text>
              <Text style={styles.primarySubtitle}>
                Register your identity securely in under 60 seconds.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={24} color="rgba(255,255,255,0.8)" />
          </TouchableOpacity>
        </Link>

        {/* Secondary Section - Returning Users */}
        <View style={styles.secondaryCard}>
          <Link href="/login" asChild>
            <TouchableOpacity style={styles.secondaryMain} activeOpacity={0.8}>
              <View style={styles.secondaryIconContainer}>
                <Ionicons name="scan" size={32} color="#2563EB" />
              </View>
              <View style={styles.secondaryContent}>
                <Text style={styles.secondaryTitle}>Face Login</Text>
                <Text style={styles.secondarySubtitle}>Fast. Contactless. Secure.</Text>
              </View>
              <Ionicons name="chevron-forward" size={22} color="#64748B" />
            </TouchableOpacity>
          </Link>
          
          <Link href="/login?mode=otp" asChild>
            <TouchableOpacity style={styles.otpLink}>
              <Ionicons name="keypad-outline" size={16} color="#2563EB" />
              <Text style={styles.otpLinkText}>Use OTP instead</Text>
            </TouchableOpacity>
          </Link>
        </View>

        {/* Dynamic Status Section */}
        {userStatus === 'pending' && (
          <View style={styles.statusCard}>
            <View style={styles.statusIconContainer}>
              <Ionicons name="hourglass-outline" size={24} color="#F59E0B" />
            </View>
            <Text style={styles.statusText}>Awaiting Admin Approval</Text>
          </View>
        )}

        {userStatus === 'approved' && isLoggedIn && (
          <Link href="/dashboard" asChild>
            <TouchableOpacity style={styles.dashboardButton}>
              <Ionicons name="grid-outline" size={20} color="#fff" />
              <Text style={styles.dashboardButtonText}>View My Security Dashboard</Text>
            </TouchableOpacity>
          </Link>
        )}

        {/* Privacy Trust Section */}
        <Link href="/privacy-faqs" asChild>
          <TouchableOpacity style={styles.privacyCard} activeOpacity={0.8}>
            <View style={styles.privacyHeader}>
              <View style={styles.privacyIconContainer}>
                <Ionicons name="eye-off" size={22} color="#059669" />
              </View>
              <View style={styles.privacyContent}>
                <Text style={styles.privacyTitle}>How We Protect Your Face Data</Text>
                <Text style={styles.privacySubtitle}>
                  Encrypted templates. No raw image storage. Consent-based.
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#64748B" />
          </TouchableOpacity>
        </Link>

        {/* MVP Feedback Section */}
        <Link href="/feedback" asChild>
          <TouchableOpacity style={styles.feedbackCard} activeOpacity={0.8}>
            <View style={styles.mvpBadge}>
              <Text style={styles.mvpBadgeText}>MVP Version</Text>
            </View>
            <View style={styles.feedbackHeader}>
              <View style={styles.feedbackIconContainer}>
                <Ionicons name="chatbubbles" size={22} color="#7C3AED" />
              </View>
              <View style={styles.feedbackContent}>
                <Text style={styles.feedbackTitle}>Help Improve CommunIDy</Text>
                <Text style={styles.feedbackSubtitle}>
                  Share your feedback and improve security.
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#64748B" />
          </TouchableOpacity>
        </Link>

        {/* Footer Section */}
        <View style={styles.footer}>
          <View style={styles.footerTrustIcons}>
            <Text style={styles.footerTrustText}>GDPR-ready</Text>
            <View style={styles.footerDot} />
            <Text style={styles.footerTrustText}>Encrypted</Text>
            <View style={styles.footerDot} />
            <Text style={styles.footerTrustText}>Consent-based</Text>
          </View>
          <Text style={styles.footerVersion}>
            v2.0 | 2026 | DataDice Technologies Pvt. Ltd.
          </Text>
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
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
  },
  
  // Header Styles
  header: {
    marginBottom: 24,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  logo: {
    width: 56,
    height: 56,
  },
  settingsButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    ...lightShadow,
  },
  tagline: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1E293B',
    textAlign: 'center',
    marginBottom: 12,
  },
  trustLine: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  trustText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  trustDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
  },

  // Primary Card Styles (Enrollment)
  primaryCard: {
    backgroundColor: '#2563EB',
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
    minHeight: 64,
    ...cardShadow,
  },
  primaryIconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  primaryContent: {
    flex: 1,
  },
  primaryTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 4,
  },
  primarySubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
    lineHeight: 18,
  },

  // Secondary Card Styles (Login)
  secondaryCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 24,
    ...cardShadow,
  },
  secondaryMain: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    minHeight: 56,
  },
  secondaryIconContainer: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  secondaryContent: {
    flex: 1,
  },
  secondaryTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 2,
  },
  secondarySubtitle: {
    fontSize: 13,
    color: '#64748B',
  },
  otpLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 6,
  },
  otpLinkText: {
    fontSize: 14,
    color: '#2563EB',
    fontWeight: '600',
  },

  // Status Card Styles
  statusCard: {
    backgroundColor: '#FEF3C7',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  statusIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FEF9C3',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  statusText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#92400E',
  },

  // Dashboard Button Styles
  dashboardButton: {
    backgroundColor: '#059669',
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    gap: 10,
    ...cardShadow,
  },
  dashboardButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },

  // Privacy Card Styles
  privacyCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    ...lightShadow,
  },
  privacyHeader: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  privacyIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#D1FAE5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  privacyContent: {
    flex: 1,
  },
  privacyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 2,
  },
  privacySubtitle: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
  },

  // Feedback Card Styles
  feedbackCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
    position: 'relative',
    ...lightShadow,
  },
  mvpBadge: {
    position: 'absolute',
    top: -8,
    right: 16,
    backgroundColor: '#7C3AED',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  mvpBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#fff',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  feedbackHeader: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  feedbackIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EDE9FE',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  feedbackContent: {
    flex: 1,
  },
  feedbackTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 2,
  },
  feedbackSubtitle: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
  },

  // Footer Styles
  footer: {
    alignItems: 'center',
    paddingTop: 8,
  },
  footerTrustIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  footerTrustText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  footerDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#CBD5E1',
  },
  footerVersion: {
    fontSize: 11,
    color: '#94A3B8',
  },
});
