import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform, BackHandler, ScrollView, Image } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Logo URLs
const COMMUNIDY_LOGO = 'https://customer-assets.emergentagent.com/job_0732d7ad-fac7-49c3-91f2-f038f51552d6/artifacts/ey3wmsre_CommunIDy_New%20Logo.JPG';
const COMMUNIDY_TAGLINE = 'https://customer-assets.emergentagent.com/job_0732d7ad-fac7-49c3-91f2-f038f51552d6/artifacts/e6yg34m1_CommunIDy_tagline.PNG';
const DATADICE_LOGO = 'https://customer-assets.emergentagent.com/job_0732d7ad-fac7-49c3-91f2-f038f51552d6/artifacts/t7hrjrru_DataDice_Logo.png';

// Platform-specific shadow styles
const shadowStyle = Platform.select({
  ios: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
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
  const [userRole, setUserRole] = React.useState(null);
  const [showMvpGuide, setShowMvpGuide] = useState(false);

  const checkUserRole = React.useCallback(async () => {
    const role = await AsyncStorage.getItem('user_role');
    setUserRole(role);
  }, []);

  React.useEffect(() => {
    checkUserRole();
  }, [checkUserRole]);

  const handleExit = () => {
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
            } else if (Platform.OS === 'ios') {
              Alert.alert('Exit', 'Press home button to exit the app');
            } else {
              Alert.alert('Exit', 'Please close the browser tab to exit');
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
        {/* Header with Logos */}
        <View style={styles.headerRow}>
          <Image 
            source={{ uri: COMMUNIDY_LOGO }} 
            style={styles.logoImage}
            resizeMode="contain"
          />
          <Image 
            source={{ uri: COMMUNIDY_TAGLINE }} 
            style={styles.taglineImage}
            resizeMode="contain"
          />
          <Image 
            source={{ uri: DATADICE_LOGO }} 
            style={styles.logoImage}
            resizeMode="contain"
          />
        </View>

        {/* MVP Guide Card */}
        <TouchableOpacity 
          style={styles.mvpGuideCard}
          onPress={() => setShowMvpGuide(!showMvpGuide)}
          activeOpacity={0.8}
        >
          <View style={styles.mvpGuideHeader}>
            <View style={styles.mvpGuideHeaderLeft}>
              <Ionicons name="information-circle" size={20} color="#1E40AF" />
              <Text style={styles.mvpGuideTitle}>MVP Guide</Text>
            </View>
            <Ionicons 
              name={showMvpGuide ? "chevron-up" : "chevron-down"} 
              size={18} 
              color="#1E40AF" 
            />
          </View>
          
          {showMvpGuide && (
            <View style={styles.mvpGuideContent}>
              <Text style={styles.mvpSectionTitle}>Key Features</Text>
              <Text style={styles.mvpText}>• Facial Recognition–based secure login</Text>
              <Text style={styles.mvpText}>• Admin-approved user enrolment</Text>
              <Text style={styles.mvpText}>• Personal User Dashboard</Text>
              
              <Text style={styles.mvpSectionTitle}>How to Test</Text>
              <Text style={styles.mvpText}>1. Enroll with your facial image</Text>
              <Text style={styles.mvpText}>2. Wait for Admin approval</Text>
              <Text style={styles.mvpText}>3. Login via Face authentication</Text>
              <Text style={styles.mvpText}>4. View profile in User Dashboard</Text>
              
              <View style={styles.mvpNote}>
                <Ionicons name="alert-circle" size={14} color="#92400E" />
                <Text style={styles.mvpNoteText}>
                  This is MVP version. Your feedback shapes the final product!
                </Text>
              </View>
            </View>
          )}
        </TouchableOpacity>

        {/* Main Actions Section */}
        <View style={styles.sectionContainer}>
          {/* Enrollment Button - Primary CTA */}
          <Link href="/enroll" asChild>
            <TouchableOpacity style={styles.enrollmentButton}>
              <View style={styles.enrollmentContent}>
                <View style={styles.enrollmentIconContainer}>
                  <Ionicons name="person-add" size={28} color="#fff" />
                </View>
                <View style={styles.enrollmentTextContainer}>
                  <Text style={styles.enrollmentText}>Enrollment</Text>
                  <Text style={styles.enrollmentDesc}>with Facial Recognition</Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={24} color="#fff" />
            </TouchableOpacity>
          </Link>

          {/* Secondary Actions - 2 Column Grid */}
          <View style={styles.gridContainer}>
            <Link href="/login" asChild>
              <TouchableOpacity style={styles.gridButton}>
                <View style={styles.gridIconContainer}>
                  <Ionicons name="scan" size={24} color="#2563EB" />
                </View>
                <Text style={styles.gridButtonText}>Login</Text>
              </TouchableOpacity>
            </Link>

            <Link href="/dashboard" asChild>
              <TouchableOpacity style={styles.gridButton}>
                <View style={styles.gridIconContainer}>
                  <Ionicons name="person-circle" size={24} color="#2563EB" />
                </View>
                <Text style={styles.gridButtonText}>Dashboard</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>

        {/* Additional Actions Section */}
        <View style={styles.additionalSection}>
          <Link href="/privacy-faqs" asChild>
            <TouchableOpacity style={styles.infoButton}>
              <View style={styles.infoButtonLeft}>
                <View style={[styles.infoIconContainer, { backgroundColor: '#D1FAE5' }]}>
                  <Ionicons name="shield-checkmark" size={20} color="#059669" />
                </View>
                <View>
                  <Text style={styles.infoButtonTitle}>Data Privacy FAQs</Text>
                  <Text style={styles.infoButtonSubtitle}>Your data security matters</Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#64748B" />
            </TouchableOpacity>
          </Link>

          <Link href="/feedback" asChild>
            <TouchableOpacity style={styles.infoButton}>
              <View style={styles.infoButtonLeft}>
                <View style={[styles.infoIconContainer, { backgroundColor: '#EDE9FE' }]}>
                  <Ionicons name="chatbubble-ellipses" size={20} color="#7C3AED" />
                </View>
                <View>
                  <Text style={styles.infoButtonTitle}>Feedback</Text>
                  <Text style={styles.infoButtonSubtitle}>Help us improve CommunIDy</Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#64748B" />
            </TouchableOpacity>
          </Link>

          {/* Admin Panel - Only visible for admins */}
          {userRole === 'Admin' && (
            <Link href="/security" asChild>
              <TouchableOpacity style={styles.infoButton}>
                <View style={styles.infoButtonLeft}>
                  <View style={[styles.infoIconContainer, { backgroundColor: '#FEE2E2' }]}>
                    <Ionicons name="settings" size={20} color="#DC2626" />
                  </View>
                  <View>
                    <Text style={styles.infoButtonTitle}>Admin Panel</Text>
                    <Text style={styles.infoButtonSubtitle}>Manage users & enrollments</Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#64748B" />
              </TouchableOpacity>
            </Link>
          )}
        </View>

        {/* Exit Button */}
        <TouchableOpacity 
          style={styles.exitButton}
          onPress={handleExit}
        >
          <Ionicons name="exit-outline" size={18} color="#EF4444" />
          <Text style={styles.exitButtonText}>Exit Application</Text>
        </TouchableOpacity>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>Secure • Private • Fast</Text>
          <Text style={styles.versionText}>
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
    padding: 20,
    paddingTop: 12,
    paddingBottom: 30,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  logoImage: {
    width: 60,
    height: 60,
  },
  taglineImage: {
    width: 140,
    height: 45,
  },
  mvpGuideCard: {
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  mvpGuideHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mvpGuideHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mvpGuideTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E40AF',
  },
  mvpGuideContent: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#BFDBFE',
  },
  mvpSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E40AF',
    marginTop: 8,
    marginBottom: 4,
  },
  mvpText: {
    fontSize: 12,
    color: '#1E3A8A',
    lineHeight: 18,
    marginLeft: 4,
  },
  mvpNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 12,
    padding: 10,
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
  },
  mvpNoteText: {
    flex: 1,
    fontSize: 11,
    color: '#92400E',
    fontStyle: 'italic',
  },
  sectionContainer: {
    marginBottom: 16,
  },
  enrollmentButton: {
    backgroundColor: '#2563EB',
    paddingVertical: 18,
    paddingHorizontal: 20,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    ...shadowStyle,
  },
  enrollmentContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  enrollmentIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  enrollmentTextContainer: {
    justifyContent: 'center',
  },
  enrollmentText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  enrollmentDesc: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    marginTop: 2,
  },
  gridContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  gridButton: {
    flex: 1,
    backgroundColor: '#fff',
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadowStyle,
  },
  gridIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  gridButtonText: {
    color: '#1E293B',
    fontSize: 15,
    fontWeight: '600',
  },
  additionalSection: {
    gap: 10,
    marginBottom: 20,
  },
  infoButton: {
    backgroundColor: '#fff',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadowStyle,
  },
  infoButtonLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  infoButtonTitle: {
    color: '#1E293B',
    fontSize: 15,
    fontWeight: '600',
  },
  infoButtonSubtitle: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 1,
  },
  exitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    marginBottom: 16,
  },
  exitButtonText: {
    color: '#EF4444',
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    alignItems: 'center',
    gap: 4,
  },
  footerText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '500',
  },
  versionText: {
    color: '#94A3B8',
    fontSize: 11,
  },
});
