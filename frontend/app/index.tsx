import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function Index() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Ionicons name="shield-checkmark" size={80} color="#2563EB" />
          <Text style={styles.title}>SmartGate</Text>
          <Text style={styles.subtitle}>Community Security Control</Text>
        </View>

        <View style={styles.menuContainer}>
          <Link href="/enroll" asChild>
            <TouchableOpacity style={styles.menuButton}>
              <Ionicons name="person-add" size={28} color="#fff" />
              <Text style={styles.menuButtonText}>Enrollment</Text>
              <Text style={styles.menuButtonDesc}>with Facial Recognition</Text>
            </TouchableOpacity>
          </Link>

          <Link href="/login" asChild>
            <TouchableOpacity style={[styles.menuButton, styles.loginButton]}>
              <Ionicons name="scan" size={28} color="#fff" />
              <Text style={styles.menuButtonText}>Login</Text>
              <Text style={styles.menuButtonDesc}>Face scan or OTP</Text>
            </TouchableOpacity>
          </Link>

          <Link href="/dashboard" asChild>
            <TouchableOpacity style={[styles.menuButton, styles.dashboardButton]}>
              <Ionicons name="person-circle" size={28} color="#fff" />
              <Text style={styles.menuButtonText}>User Dashboard</Text>
              <Text style={styles.menuButtonDesc}>View your profile</Text>
            </TouchableOpacity>
          </Link>

          <Link href="/security" asChild>
            <TouchableOpacity style={[styles.menuButton, styles.securityButton]}>
              <Ionicons name="lock-closed" size={28} color="#fff" />
              <Text style={styles.menuButtonText}>Security (Admin)</Text>
              <Text style={styles.menuButtonDesc}>Admin access only</Text>
            </TouchableOpacity>
          </Link>
        </View>

        <View style={styles.exitContainer}>
          <TouchableOpacity 
            style={styles.exitButton}
            onPress={() => {
              Alert.alert(
                'Exit Application',
                'Are you sure you want to exit?',
                [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Exit', style: 'destructive', onPress: () => {
                    // On mobile, this will background the app
                    // On web, it will show this message
                    if (Platform.OS === 'web') {
                      Alert.alert('Exit', 'Please close the browser tab to exit');
                    }
                  }}
                ]
              );
            }}
          >
            <Ionicons name="exit-outline" size={20} color="#EF4444" />
            <Text style={styles.exitButtonText}>Exit</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Ionicons name="information-circle-outline" size={16} color="#64748B" />
          <Text style={styles.footerText}>Secure • Private • Fast</Text>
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
  },
  menuContainer: {
    gap: 10,
  },
  menuButton: {
    backgroundColor: '#2563EB',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  loginButton: {
    backgroundColor: '#10B981',
  },
  dashboardButton: {
    backgroundColor: '#9B59B6',
  },
  securityButton: {
    backgroundColor: '#F59E0B',
  },
  menuButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
  },
  menuButtonDesc: {
    position: 'absolute',
    right: 20,
    color: '#fff',
    fontSize: 11,
    opacity: 0.9,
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 'auto',
    gap: 6,
    paddingBottom: 8,
  },
  footerText: {
    color: '#64748B',
    fontSize: 12,
  },
});