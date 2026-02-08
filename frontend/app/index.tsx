import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Animated,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';

// Logo URLs
const COMMUNIDY_LOGO = 'https://customer-assets.emergentagent.com/job_0732d7ad-fac7-49c3-91f2-f038f51552d6/artifacts/6z9ei7ef_Logo.JPG';
const WELCOME_IMAGE = 'https://customer-assets.emergentagent.com/job_0732d7ad-fac7-49c3-91f2-f038f51552d6/artifacts/litl3a8a_ChatGPT%20Image%20Feb%208%2C%202026%2C%2012_41_36%20PM.png';

export default function Welcome() {
  const router = useRouter();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    // Fade in animation
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();

    // Auto-navigate after 5 seconds
    const timer = setTimeout(() => {
      navigateToHome();
    }, 5000);

    return () => clearTimeout(timer);
  }, []);

  const navigateToHome = () => {
    router.replace('/index');
  };

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Welcome Image */}
        <Animated.View 
          style={[
            styles.imageContainer,
            {
              opacity: fadeAnim,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <Image
            source={{ uri: WELCOME_IMAGE }}
            style={styles.welcomeImage}
            resizeMode="contain"
          />
        </Animated.View>

        {/* Get Started Button */}
        <Animated.View style={{ opacity: fadeAnim, width: '100%', alignItems: 'center' }}>
          <TouchableOpacity
            style={styles.getStartedButton}
            onPress={navigateToHome}
            activeOpacity={0.8}
          >
            <Text style={styles.getStartedText}>Get Started</Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Auto-skip hint */}
        <Animated.Text style={[styles.skipHint, { opacity: fadeAnim }]}>
          Auto-redirecting in 5 seconds...
        </Animated.Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  imageContainer: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  welcomeImage: {
    width: '100%',
    height: '100%',
    maxHeight: 600,
  },
  getStartedButton: {
    backgroundColor: '#4ECDC4',
    paddingVertical: 16,
    paddingHorizontal: 60,
    borderRadius: 30,
    marginBottom: 16,
    ...Platform.select({
      ios: {
        shadowColor: '#4ECDC4',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 6,
      },
      web: {
        boxShadow: '0 4px 12px rgba(78, 205, 196, 0.3)',
      },
      default: {},
    }),
  },
  getStartedText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  skipHint: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 8,
  },
});
