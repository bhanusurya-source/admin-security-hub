import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform, BackHandler } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function Index() {
  const router = useRouter();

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
      <View style={styles.content}>
        <View style={styles.header}>
          <Ionicons name="shield-checkmark" size={80} color="#2563EB" />
          <Text style={styles.title}>SmartGate v1.0</Text>
          <Text style={styles.subtitle}>Security App for Community</Text>
        </View>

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

          <Link href="/security" asChild>
            <TouchableOpacity style={styles.menuButton}>
              <Ionicons name="lock-closed" size={24} color="#1E40AF" />
              <Text style={styles.menuButtonText}>Admin Panel</Text>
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
    alignItems: 'center',
  },
  enrollmentButton: {
    backgroundColor: '#2563EB',
    paddingVertical: 24,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    width: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  menuButtonText: {
    color: '#1E40AF',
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 'auto',
    gap: 6,
    paddingBottom: 8,
  },
  footerText: {
    color: '#64748B',
    fontSize: 15,
  },
});