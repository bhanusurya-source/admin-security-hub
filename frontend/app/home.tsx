import '@/src/utils/webAlert';
import React, { useState, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Platform, 
  ScrollView, 
  Image,
  Modal,
  Alert,
  BackHandler
} from 'react-native';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import Ionicons from '@react-native-vector-icons/ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Logo URLs
const COMMUNIDY_LOGO = 'https://customer-assets.emergentagent.com/job_0732d7ad-fac7-49c3-91f2-f038f51552d6/artifacts/ey3wmsre_CommunIDy_New%20Logo.JPG';
const COMMUNIDY_TAGLINE_IMAGE = 'https://customer-assets.emergentagent.com/job_91fa7d86-fb02-43d6-a442-1eb047e923fe/artifacts/4l69a5vo_CommunIDy_Logo.jpeg';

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
    shadowOpacity: 0.06,
    shadowRadius: 6,
  },
  android: {
    elevation: 3,
  },
  web: {
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)',
  },
  default: {},
});

export default function Home() {
  const router = useRouter();
  const [userStatus, setUserStatus] = useState<'none' | 'pending' | 'approved'>('none');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [showMvpGuide, setShowMvpGuide] = useState(false);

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

  useFocusEffect(
    useCallback(() => {
      checkUserStatus();
    }, [])
  );

  const handleExitApp = () => {
    setShowSettingsMenu(false);
    Alert.alert(
      'Exit Application',
      'Are you sure you want to exit?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Exit', 
          style: 'destructive',
          onPress: () => {
            if (Platform.OS === 'android') {
              BackHandler.exitApp();
            } else {
              // For iOS and web, show a message since we can't force close
              Alert.alert('Info', 'Please use your device\'s home button to exit the app.');
            }
          }
        }
      ]
    );
  };

  const handleLogout = async () => {
    setShowSettingsMenu(false);
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Logout', 
          style: 'destructive',
          onPress: async () => {
            try {
              await AsyncStorage.multiRemove(['access_token', 'user_id', 'user_status', 'user_role']);
              setIsLoggedIn(false);
              setUserStatus('none');
              router.replace('/');
            } catch (error) {
              console.log('Error logging out:', error);
            }
          }
        }
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* HEADER SECTION */}
        <View style={styles.headerSection}>
          {/* Top Row: Logo | Brand Name | Settings */}
          <View style={styles.topRow}>
            <Image 
              source={{ uri: COMMUNIDY_LOGO }} 
              style={styles.logo}
              resizeMode="contain"
            />
            <Image 
              source={{ uri: COMMUNIDY_TAGLINE_IMAGE }} 
              style={styles.brandNameImage}
              resizeMode="contain"
            />
            <TouchableOpacity 
              style={styles.settingsButton}
              onPress={() => setShowSettingsMenu(true)}
            >
              <Ionicons name="settings-outline" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>
          
          {/* Two-Line Tagline */}
          <View style={styles.taglineContainer}>
            <Text style={styles.taglineLine1}>Smart Identity.</Text>
            <Text style={styles.taglineLine2}>Secure Communities.</Text>
          </View>

          {/* Divider */}
          <View style={styles.divider} />
        </View>

        {/* TRUST SIGNAL LINE */}
        <View style={styles.trustSignal}>
          <Ionicons name="lock-closed" size={14} color="#2563EB" />
          <Text style={styles.trustText}>Secure • Private • Device Verified</Text>
        </View>

        {/* COLLAPSIBLE MVP TESTING GUIDE - Above Enrollment */}
        <View style={styles.mvpGuideContainer}>
          <TouchableOpacity 
            style={styles.mvpGuideHeader}
            onPress={() => setShowMvpGuide(!showMvpGuide)}
            activeOpacity={0.7}
          >
            <View style={styles.mvpGuideHeaderLeft}>
              <Ionicons name="flask-outline" size={20} color="#7C3AED" />
              <Text style={styles.mvpGuideTitle}>Prototype Testing Guide</Text>
            </View>
            <Ionicons 
              name={showMvpGuide ? "chevron-up" : "chevron-down"} 
              size={20} 
              color="#64748B" 
            />
          </TouchableOpacity>
          
          {showMvpGuide && (
            <View style={styles.mvpGuideContent}>
              <View style={styles.mvpGuideItem}>
                <View style={styles.mvpGuideNumber}>
                  <Text style={styles.mvpGuideNumberText}>1</Text>
                </View>
                <View style={styles.mvpGuideTextContainer}>
                  <Text style={styles.mvpGuideItemTitle}>Enroll Your Face</Text>
                  <Text style={styles.mvpGuideItemDesc}>Register using the Secure Face Enrollment button. Take a clear selfie in good lighting.</Text>
                </View>
              </View>
              
              <View style={styles.mvpGuideItem}>
                <View style={styles.mvpGuideNumber}>
                  <Text style={styles.mvpGuideNumberText}>2</Text>
                </View>
                <View style={styles.mvpGuideTextContainer}>
                  <Text style={styles.mvpGuideItemTitle}>Wait for Approval</Text>
                  <Text style={styles.mvpGuideItemDesc}>Admin will review and approve your enrollment. You will be notified once approved.</Text>
                </View>
              </View>
              
              <View style={styles.mvpGuideItem}>
                <View style={styles.mvpGuideNumber}>
                  <Text style={styles.mvpGuideNumberText}>3</Text>
                </View>
                <View style={styles.mvpGuideTextContainer}>
                  <Text style={styles.mvpGuideItemTitle}>Login with Face</Text>
                  <Text style={styles.mvpGuideItemDesc}>Once approved, use Face Login to authenticate. Our AI verifies your identity in seconds.</Text>
                </View>
              </View>
              
              <View style={styles.mvpGuideItem}>
                <View style={styles.mvpGuideNumber}>
                  <Text style={styles.mvpGuideNumberText}>4</Text>
                </View>
                <View style={styles.mvpGuideTextContainer}>
                  <Text style={styles.mvpGuideItemTitle}>Share Feedback</Text>
                  <Text style={styles.mvpGuideItemDesc}>Help us improve! Use the feedback form to share your experience and suggestions.</Text>
                </View>
              </View>
              
              <View style={styles.mvpGuideNote}>
                <Ionicons name="information-circle" size={16} color="#2563EB" />
                <Text style={styles.mvpGuideNoteText}>
                  This is a Prototype version. Some features may be limited. Your feedback helps shape the final product!
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* ENROLLMENT SECTION - Visually Dominant */}
        <Link href="/enroll" asChild>
          <TouchableOpacity style={styles.enrollmentCard} activeOpacity={0.9}>
            <View style={styles.enrollmentIcon}>
              <Ionicons name="shield-checkmark" size={32} color="#fff" />
            </View>
            <View style={styles.enrollmentContent}>
              <Text style={styles.enrollmentTitle}>Secure Face Enrollment</Text>
              <Text style={styles.enrollmentSubtitle}>
                Register your identity securely in under 60 seconds
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color="rgba(255,255,255,0.8)" />
          </TouchableOpacity>
        </Link>

        {/* LOGIN SECTION - Clear separation */}
        <View style={styles.loginCard}>
          <Link href="/login" asChild>
            <TouchableOpacity style={styles.loginMain} activeOpacity={0.8}>
              <View style={styles.loginIcon}>
                <Ionicons name="scan-outline" size={28} color="#2563EB" />
              </View>
              <View style={styles.loginContent}>
                <Text style={styles.loginTitle}>Face Login</Text>
                <Text style={styles.loginSubtitle}>Fast • Contactless • Secure</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
            </TouchableOpacity>
          </Link>
          
          <View style={styles.loginDivider} />
          
          <Link href="/login?mode=otp" asChild>
            <TouchableOpacity style={styles.otpRow}>
              <Ionicons name="keypad-outline" size={18} color="#64748B" />
              <Text style={styles.otpText}>Use OTP instead</Text>
            </TouchableOpacity>
          </Link>
        </View>

        {/* DYNAMIC STATUS */}
        {userStatus === 'pending' && (
          <View style={styles.statusCard}>
            <Ionicons name="hourglass-outline" size={22} color="#D97706" />
            <Text style={styles.statusText}>Awaiting Admin Approval</Text>
          </View>
        )}

        {userStatus === 'approved' && isLoggedIn && (
          <Link href="/dashboard" asChild>
            <TouchableOpacity style={styles.dashboardBtn}>
              <Ionicons name="grid-outline" size={18} color="#fff" />
              <Text style={styles.dashboardBtnText}>View My Dashboard</Text>
            </TouchableOpacity>
          </Link>
        )}

        {/* PRIVACY TRUST SECTION */}
        <Link href="/privacy-faqs" asChild>
          <TouchableOpacity style={styles.privacyCard} activeOpacity={0.8}>
            <View style={styles.privacyIcon}>
              <Ionicons name="eye-off-outline" size={20} color="#059669" />
            </View>
            <View style={styles.privacyContent}>
              <Text style={styles.privacyTitle}>How We Protect Your Data</Text>
              <Text style={styles.privacySubtitle}>Encrypted • No image storage • Consent-based</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </TouchableOpacity>
        </Link>

        {/* MVP FEEDBACK SECTION */}
        <Link href="/feedback" asChild>
          <TouchableOpacity style={styles.feedbackCard} activeOpacity={0.8}>
            <View style={styles.mvpBadge}>
              <Text style={styles.mvpBadgeText}>PROTOTYPE</Text>
            </View>
            <View style={styles.feedbackIcon}>
              <Ionicons name="chatbubbles-outline" size={20} color="#7C3AED" />
            </View>
            <View style={styles.feedbackContent}>
              <Text style={styles.feedbackTitle}>Help Improve CommunIDy</Text>
              <Text style={styles.feedbackSubtitle}>Share feedback • Shape the product</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </TouchableOpacity>
        </Link>

        {/* FOOTER */}
        <View style={styles.footer}>
          <Text style={styles.footerTrust}>GDPR-ready • Encrypted • Consent-based</Text>
          <Text style={styles.footerVersion}>v2.0 | 2026 | DataDice Technologies Pvt. Ltd.</Text>
        </View>
      </ScrollView>

      {/* SETTINGS MENU MODAL */}
      <Modal
        visible={showSettingsMenu}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowSettingsMenu(false)}
      >
        <TouchableOpacity 
          style={styles.modalOverlay} 
          activeOpacity={1}
          onPress={() => setShowSettingsMenu(false)}
        >
          <View style={styles.settingsMenuContainer}>
            <View style={styles.settingsMenuHeader}>
              <Text style={styles.settingsMenuTitle}>Settings</Text>
              <TouchableOpacity onPress={() => setShowSettingsMenu(false)}>
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            <View style={styles.settingsMenuDivider} />

            {isLoggedIn && (
              <TouchableOpacity style={styles.settingsMenuItem} onPress={handleLogout}>
                <Ionicons name="log-out-outline" size={22} color="#64748B" />
                <Text style={styles.settingsMenuItemText}>Logout</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={styles.settingsMenuItem} onPress={handleExitApp}>
              <Ionicons name="exit-outline" size={22} color="#EF4444" />
              <Text style={[styles.settingsMenuItemText, { color: '#EF4444' }]}>Exit Application</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAFBFC',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 24,
  },

  // HEADER SECTION
  headerSection: {
    marginBottom: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  logo: {
    width: 48,
    height: 48,
  },
  brandNameImage: {
    height: 36,
    width: 140,
  },
  settingsButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    ...lightShadow,
  },
  taglineContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  taglineLine1: {
    fontSize: 15,
    fontWeight: '500',
    color: '#475569',
    marginBottom: 4,
  },
  taglineLine2: {
    fontSize: 15,
    fontWeight: '500',
    color: '#475569',
  },
  divider: {
    height: 1,
    backgroundColor: '#E5E7EB',
    marginTop: 4,
  },

  // TRUST SIGNAL
  trustSignal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    gap: 6,
  },
  trustText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2563EB',
    letterSpacing: 0.3,
  },

  // ENROLLMENT CARD - Visually Dominant
  enrollmentCard: {
    backgroundColor: '#2563EB',
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    ...cardShadow,
  },
  enrollmentIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  enrollmentContent: {
    flex: 1,
  },
  enrollmentTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 4,
  },
  enrollmentSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
    lineHeight: 18,
  },

  // LOGIN CARD
  loginCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 12,
    ...lightShadow,
  },
  loginMain: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  loginIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  loginContent: {
    flex: 1,
  },
  loginTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 2,
  },
  loginSubtitle: {
    fontSize: 13,
    color: '#64748B',
  },
  loginDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginHorizontal: 16,
  },
  otpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  otpText: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
  },

  // STATUS CARD
  statusCard: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  statusText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#92400E',
  },

  // DASHBOARD BUTTON
  dashboardBtn: {
    backgroundColor: '#059669',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    gap: 8,
    ...lightShadow,
  },
  dashboardBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },

  // PRIVACY CARD
  privacyCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    ...lightShadow,
  },
  privacyIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#D1FAE5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  privacyContent: {
    flex: 1,
  },
  privacyTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 2,
  },
  privacySubtitle: {
    fontSize: 12,
    color: '#64748B',
  },

  // FEEDBACK CARD
  feedbackCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    position: 'relative',
    ...lightShadow,
  },
  mvpBadge: {
    position: 'absolute',
    top: -6,
    right: 12,
    backgroundColor: '#7C3AED',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  mvpBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#fff',
    letterSpacing: 0.5,
  },
  feedbackIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EDE9FE',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  feedbackContent: {
    flex: 1,
  },
  feedbackTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 2,
  },
  feedbackSubtitle: {
    fontSize: 12,
    color: '#64748B',
  },

  // FOOTER
  footer: {
    alignItems: 'center',
    paddingTop: 4,
  },
  footerTrust: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 6,
  },
  footerVersion: {
    fontSize: 10,
    color: '#94A3B8',
  },

  // SETTINGS MENU MODAL
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  settingsMenuContainer: {
    backgroundColor: '#fff',
    borderRadius: 16,
    width: '80%',
    maxWidth: 320,
    ...cardShadow,
  },
  settingsMenuHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  settingsMenuTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1E293B',
  },
  settingsMenuDivider: {
    height: 1,
    backgroundColor: '#E5E7EB',
  },
  settingsMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  settingsMenuItemText: {
    fontSize: 16,
    color: '#1E293B',
    fontWeight: '500',
  },

  // MVP GUIDE STYLES
  mvpGuideContainer: {
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 12,
    ...lightShadow,
    overflow: 'hidden',
  },
  mvpGuideHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  mvpGuideHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mvpGuideTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1E293B',
  },
  mvpGuideContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  mvpGuideItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingTop: 14,
    gap: 12,
  },
  mvpGuideNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mvpGuideNumberText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#7C3AED',
  },
  mvpGuideTextContainer: {
    flex: 1,
  },
  mvpGuideItemTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 2,
  },
  mvpGuideItemDesc: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
  },
  mvpGuideNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#EFF6FF',
    padding: 12,
    borderRadius: 10,
    marginTop: 16,
    gap: 8,
  },
  mvpGuideNoteText: {
    flex: 1,
    fontSize: 12,
    color: '#1E40AF',
    lineHeight: 18,
  },
});
