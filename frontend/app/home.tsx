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
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  android: {
    elevation: 3,
  },
  web: {
    boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
  },
  default: {},
});

export default function Index() {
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
              // iOS doesn't allow programmatic exit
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
      <View style={styles.mainContent}>
        {/* Header with Logos */}
        <View style={styles.headerRow}>
          <View style={styles.logoContainer}>
            <Image 
              source={{ uri: COMMUNIDY_LOGO }} 
              style={styles.logoImage}
              resizeMode="contain"
            />
          </View>
          
          <View style={styles.taglineContainer}>
            <Image 
              source={{ uri: COMMUNIDY_TAGLINE }} 
              style={styles.taglineImage}
              resizeMode="contain"
            />
          </View>
          
          <View style={styles.logoContainer}>
            <Image 
              source={{ uri: DATADICE_LOGO }} 
              style={styles.logoImage}
              resizeMode="contain"
            />
          </View>
        </View>

        {/* MVP Guide Card */}
        <TouchableOpacity 
          style={styles.mvpGuideCard}
          onPress={() => setShowMvpGuide(!showMvpGuide)}
          activeOpacity={0.8}
        >
          <View style={styles.mvpGuideHeader}>
            <View style={styles.mvpGuideHeaderLeft}>
              <Ionicons name="information-circle" size={22} color="#1E40AF" />
              <Text style={styles.mvpGuideTitle}>MVP Guide</Text>
            </View>
            <Ionicons 
              name={showMvpGuide ? "chevron-up" : "chevron-down"} 
              size={20} 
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
              
              <Text style={styles.mvpSectionTitle}>Focus Areas</Text>
              <Text style={styles.mvpText}>• Gated Communities / Apartments</Text>
              <Text style={styles.mvpText}>• Educational Institutions</Text>
              <Text style={styles.mvpText}>• Offices & Co-working Spaces</Text>
              
              <View style={styles.mvpNote}>
                <Ionicons name="alert-circle" size={14} color="#92400E" />
                <Text style={styles.mvpNoteText}>
                  This is MVP version. Your feedback shapes the final product!
                </Text>
              </View>
            </View>
          )}
        </TouchableOpacity>

        {/* Navigation Buttons */}
        <View style={styles.menuContainer}>
          <Link href="/enroll" asChild>
            <TouchableOpacity style={styles.enrollmentButton}>
              <View style={styles.enrollmentFirstLine}>
                <Ionicons name="person-add" size={28} color="#fff" />
                <Text style={styles.enrollmentText}>Enrollment</Text>
              </View>
              <Text style={styles.enrollmentDesc}>with Facial Recognition</Text>
            </TouchableOpacity>
          </Link>

          <Link href="/login" asChild>
            <TouchableOpacity style={styles.menuButton}>
              <Ionicons name="scan" size={24} color="#1E40AF" />
              <Text style={styles.menuButtonText}>Login</Text>
            </TouchableOpacity>
          </Link>

          <Link href="/dashboard" asChild>
            <TouchableOpacity style={styles.menuButton}>
              <Ionicons name="person-circle" size={24} color="#1E40AF" />
              <Text style={styles.menuButtonText}>User Dashboard</Text>
            </TouchableOpacity>
          </Link>

          <Link href="/feedback" asChild>
            <TouchableOpacity style={styles.feedbackButton}>
              <Ionicons name="chatbubble-ellipses" size={24} color="#7C3AED" />
              <Text style={styles.feedbackButtonText}>Feedback</Text>
            </TouchableOpacity>
          </Link>

          {/* Only show Admin Panel if user is logged in as Admin */}
          {userRole === 'Admin' && (
            <Link href="/security" asChild>
              <TouchableOpacity style={styles.menuButton}>
                <Ionicons name="lock-closed" size={24} color="#1E40AF" />
                <Text style={styles.menuButtonText}>Admin Panel</Text>
              </TouchableOpacity>
            </Link>
          )}
        </View>

        {/* Exit Button */}
        <View style={styles.exitContainer}>
          <TouchableOpacity 
            style={styles.exitButton}
            onPress={handleExit}
          >
            <Ionicons name="exit-outline" size={20} color="#EF4444" />
            <Text style={styles.exitButtonText}>Exit</Text>
          </TouchableOpacity>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>Secure • Private • Fast</Text>
          <Text style={styles.versionText}>
            <Text style={styles.boldText}>v2.0</Text> | <Text style={styles.boldText}>2026</Text> | <Text style={styles.boldText}>DataDice Technologies Pvt. Ltd.</Text>
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  mainContent: {
    flex: 1,
    padding: 20,
    justifyContent: 'space-between',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 24,
    paddingHorizontal: 10,
  },
  logoContainer: {
    alignItems: 'center',
    flex: 0.25,
  },
  logoImage: {
    width: 70,
    height: 70,
  },
  taglineContainer: {
    flex: 0.5,
    alignItems: 'center',
  },
  taglineImage: {
    width: 160,
    height: 50,
  },
  mvpGuideCard: {
    backgroundColor: '#DBEAFE',
    borderRadius: 12,
    padding: 14,
    marginHorizontal: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#93C5FD',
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
    fontSize: 16,
    fontWeight: '700',
    color: '#1E40AF',
  },
  mvpGuideContent: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#93C5FD',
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
  logoLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 4,
    textAlign: 'center',
  },
  brandingCenter: {
    alignItems: 'center',
    flex: 0.5,
  },
  brandImage: {
    width: 150,
    height: 40,
  },
  brandName: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#1E293B',
    textAlign: 'center',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  header: {
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 24,
  },
  title: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#1E293B',
    marginTop: 12,
  },
  subtitle: {
    fontSize: 15,
    color: '#64748B',
    marginTop: 6,
    textAlign: 'center',
  },
  menuContainer: {
    gap: 10,
    alignItems: 'center',
    marginTop: 20,
  },
  enrollmentButton: {
    backgroundColor: '#2563EB',
    paddingVertical: 24,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    width: '80%',
    ...shadowStyle,
  },
  enrollmentFirstLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  enrollmentText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
  },
  enrollmentDesc: {
    color: '#fff',
    fontSize: 13,
    opacity: 0.9,
  },
  menuButton: {
    backgroundColor: '#DBEAFE',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '80%',
    ...shadowStyle,
  },
  menuButtonText: {
    color: '#1E40AF',
    fontSize: 17,
    fontWeight: 'bold',
  },
  feedbackButton: {
    backgroundColor: '#EDE9FE',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    width: '80%',
    ...shadowStyle,
  },
  feedbackButtonText: {
    color: '#7C3AED',
    fontSize: 17,
    fontWeight: 'bold',
  },
  exitContainer: {
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 16,
  },
  exitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  exitButtonText: {
    color: '#EF4444',
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingBottom: 16,
  },
  footerText: {
    color: '#64748B',
    fontSize: 15,
  },
  versionText: {
    color: '#94A3B8',
    fontSize: 12,
    textAlign: 'center',
  },
  boldText: {
    fontWeight: 'bold',
    color: '#64748B',
  },
});