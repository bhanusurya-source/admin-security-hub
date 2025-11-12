import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Link } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function Index() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Ionicons name="school" size={80} color="#4A90E2" />
          <Text style={styles.title}>EduAttend</Text>
          <Text style={styles.subtitle}>Facial Recognition Attendance System</Text>
        </View>

        <View style={styles.menuContainer}>
          <Link href="/register" asChild>
            <TouchableOpacity style={styles.menuButton}>
              <Ionicons name="person-add" size={32} color="#fff" />
              <Text style={styles.menuButtonText}>Register New User</Text>
              <Text style={styles.menuButtonDesc}>Sign up with photo</Text>
            </TouchableOpacity>
          </Link>

          <Link href="/attendance" asChild>
            <TouchableOpacity style={[styles.menuButton, styles.attendanceButton]}>
              <Ionicons name="camera" size={32} color="#fff" />
              <Text style={styles.menuButtonText}>Mark Attendance</Text>
              <Text style={styles.menuButtonDesc}>Clock in/out with face scan</Text>
            </TouchableOpacity>
          </Link>

          <Link href="/history" asChild>
            <TouchableOpacity style={[styles.menuButton, styles.historyButton]}>
              <Ionicons name="time" size={32} color="#fff" />
              <Text style={styles.menuButtonText}>View History</Text>
              <Text style={styles.menuButtonDesc}>Check attendance records</Text>
            </TouchableOpacity>
          </Link>

          <Link href="/admin" asChild>
            <TouchableOpacity style={[styles.menuButton, styles.adminButton]}>
              <Ionicons name="people" size={32} color="#fff" />
              <Text style={styles.menuButtonText}>Admin Dashboard</Text>
              <Text style={styles.menuButtonDesc}>View all attendance</Text>
            </TouchableOpacity>
          </Link>
        </View>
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
    alignItems: 'center',
    marginTop: 32,
    marginBottom: 48,
  },
  title: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginTop: 16,
  },
  subtitle: {
    fontSize: 16,
    color: '#7F8C8D',
    marginTop: 8,
    textAlign: 'center',
  },
  menuContainer: {
    gap: 16,
  },
  menuButton: {
    backgroundColor: '#4A90E2',
    padding: 24,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  attendanceButton: {
    backgroundColor: '#2ECC71',
  },
  historyButton: {
    backgroundColor: '#9B59B6',
  },
  adminButton: {
    backgroundColor: '#E67E22',
  },
  menuButtonText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 12,
  },
  menuButtonDesc: {
    color: '#fff',
    fontSize: 14,
    marginTop: 4,
    opacity: 0.9,
  },
});