import '@/src/utils/webAlert';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  LayoutAnimation,
  UIManager,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { useRouter } from 'expo-router';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// Platform-specific shadow styles
const cardShadow = Platform.select({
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

interface FAQ {
  id: string;
  question: string;
  answer: string;
  highlights?: string[];
  icon: string;
}

const FAQ_DATA: FAQ[] = [
  {
    id: '1',
    question: 'Where is face data stored? How is it maintained?',
    answer: 'Your facial data is processed securely using Microsoft Azure Face API.',
    highlights: [
      "Face verification is handled by Azure Cognitive Services - a trusted enterprise cloud platform",
      "Only temporary Face IDs (valid for 24 hours) are stored, NOT actual photos",
      "Azure Face API processes images in real-time and discards them immediately",
      "No facial images or biometric data is stored on our servers permanently",
      "Face IDs are cryptographically secure and cannot recreate original photos"
    ],
    icon: 'shield-checkmark',
  },
  {
    id: '2',
    question: 'Why is user photo not shown in User Dashboard?',
    answer: 'This is by design - we follow a Privacy-First Architecture.',
    highlights: [
      "No photos are stored after enrollment processing",
      "Images are sent to Azure Face API for verification, then immediately discarded",
      "Only temporary Face IDs are retained for authentication purposes",
      "This ensures GDPR/Data Privacy compliance - no PII images stored",
      "Prevents data breach exposure of facial images",
      "Minimizes sensitive PII storage footprint"
    ],
    icon: 'eye-off',
  },
  {
    id: '3',
    question: 'Can Admins browse/view faces during enrollment approval?',
    answer: 'No - By Privacy Design.',
    highlights: [
      "Admins see enrollment details (name, phone, role, timestamp) only",
      "Face images are NOT stored or displayed to admins",
      "Approval is based on enrollment metadata only",
      "Azure Face API validates image quality without exposing photos to admins"
    ],
    icon: 'lock-closed',
  },
  {
    id: '4',
    question: 'Is my facial data encrypted and secure?',
    answer: 'Yes, your biometric data is protected with enterprise-grade security.',
    highlights: [
      "Azure Face API uses Microsoft's enterprise security infrastructure",
      "All communications use TLS 1.2+ encryption (HTTPS)",
      "Data is processed in Azure's SOC 2 Type II certified data centers",
      "No raw biometric images are ever stored on CommunIDy servers",
      "Access to verification APIs is strictly authenticated and logged"
    ],
    icon: 'key',
  },
  {
    id: '5',
    question: 'Can someone use my photo to login as me?',
    answer: 'Azure Face API has multiple safeguards against spoofing attacks.',
    highlights: [
      "Azure's Quality for Recognition feature rejects low-quality or suspicious images",
      "High confidence threshold (minimum 50%) ensures accurate matching",
      "Failed verification attempts are logged and monitored",
      "Multiple failures trigger security alerts",
      "Future: Advanced liveness detection for enhanced anti-spoofing"
    ],
    icon: 'finger-print',
  },
  {
    id: '6',
    question: 'How can I delete my biometric data?',
    answer: 'You have full control over your data.',
    highlights: [
      "Contact admin to request account deletion",
      "All associated Face IDs will be permanently removed",
      "Azure Face API data expires automatically after 24 hours",
      "Deletion is irreversible - re-enrollment required for future access",
      "Audit logs of deletion are maintained for compliance"
    ],
    icon: 'trash',
  },
];

export default function PrivacyFAQs() {
  const router = useRouter();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const toggleExpand = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedId(expandedId === id ? null : id);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#1E293B" />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <View style={styles.headerIconContainer}>
            <Ionicons name="shield" size={28} color="#2563EB" />
          </View>
          <View>
            <Text style={styles.title}>Data Privacy FAQs</Text>
            <Text style={styles.subtitle}>Your data security matters to us</Text>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Privacy Badge */}
        <View style={styles.privacyBadge}>
          <Ionicons name="lock-closed" size={18} color="#10B981" />
          <Text style={styles.privacyBadgeText}>Privacy-First Architecture</Text>
        </View>

        {/* FAQ Items */}
        {FAQ_DATA.map((faq) => (
          <TouchableOpacity
            key={faq.id}
            style={[styles.faqCard, expandedId === faq.id && styles.faqCardExpanded]}
            onPress={() => toggleExpand(faq.id)}
            activeOpacity={0.7}
          >
            <View style={styles.faqHeader}>
              <View style={styles.faqIconContainer}>
                <Ionicons name={faq.icon as any} size={22} color="#2563EB" />
              </View>
              <Text style={styles.faqQuestion}>{faq.question}</Text>
              <Ionicons
                name={expandedId === faq.id ? 'chevron-up' : 'chevron-down'}
                size={22}
                color="#64748B"
              />
            </View>

            {expandedId === faq.id && (
              <View style={styles.faqContent}>
                <Text style={styles.faqAnswer}>{faq.answer}</Text>
                {faq.highlights && (
                  <View style={styles.highlightsList}>
                    {faq.highlights.map((highlight, idx) => (
                      <View key={idx} style={styles.highlightItem}>
                        <Ionicons name="checkmark-circle" size={16} color="#10B981" />
                        <Text style={styles.highlightText}>{highlight}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}
          </TouchableOpacity>
        ))}

        {/* Bottom Info */}
        <View style={styles.bottomInfo}>
          <Ionicons name="information-circle" size={20} color="#64748B" />
          <Text style={styles.bottomInfoText}>
            For more information about our privacy practices, contact us at privacy@communidy.in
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: {
    padding: 8,
    marginRight: 8,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  headerIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1E293B',
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  privacyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D1FAE5',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginBottom: 20,
    alignSelf: 'center',
    gap: 8,
  },
  privacyBadgeText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#065F46',
  },
  faqCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 12,
    overflow: 'hidden',
    ...cardShadow,
  },
  faqCardExpanded: {
    borderColor: '#2563EB',
    borderWidth: 1,
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  faqIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  faqQuestion: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
    lineHeight: 20,
  },
  faqContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 12,
    marginLeft: 52,
  },
  faqAnswer: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '500',
    marginBottom: 12,
  },
  highlightsList: {
    gap: 8,
  },
  highlightItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  highlightText: {
    flex: 1,
    fontSize: 13,
    color: '#64748B',
    lineHeight: 18,
  },
  bottomInfo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F1F5F9',
    padding: 16,
    borderRadius: 12,
    marginTop: 8,
    gap: 10,
  },
  bottomInfoText: {
    flex: 1,
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
  },
});
