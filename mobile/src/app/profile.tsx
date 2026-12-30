import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { fetchWalletData } from '../services/walletService';
import { logoutAccount } from '../services/authService';
import { ModernAlertModal, ModernAlertConfig } from '../components/ModernAlertModal';

export default function ProfileScreen() {
  const [userName, setUserName] = useState('Atul Paul');
  const [userPhone, setUserPhone] = useState('+880 1700-000000');
  const [isBiometricEnabled, setIsBiometricEnabled] = useState(true);
  const [isScreenshotProtection, setIsScreenshotProtection] = useState(true);

  useFocusEffect(
    useCallback(() => {
      fetchWalletData().then((d) => {
        setUserName(d.userName);
        setUserPhone(d.userPhone);
      });
    }, [])
  );

  const [alertConfig, setAlertConfig] = useState<ModernAlertConfig>({
    visible: false,
    title: '',
    message: '',
  });

  const showAlert = (config: Omit<ModernAlertConfig, 'visible'>) => {
    setAlertConfig({ ...config, visible: true });
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Dark Forest Green Curved Profile Header */}
      <SafeAreaView edges={['top']} style={styles.headerContainer}>
        <View style={styles.userRow}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarInitial}>{userName[0]}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName}>{userName}</Text>
            <Text style={styles.userPhone}>{userPhone}</Text>
          </View>
          <View style={styles.kycBadge}>
            <Ionicons name="checkmark-circle" size={13} color="#0D3822" />
            <Text style={styles.kycBadgeText}>e-KYC Verified</Text>
          </View>
        </View>
      </SafeAreaView>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}>
        {/* Daily Limit Progress Card */}
        <View style={styles.card}>
          <View style={styles.limitHeader}>
            <Text style={styles.limitTitle}>Daily Limit</Text>
            <Text style={styles.limitAmount}>৳7,500 / ৳25,000</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: '30%' }]} />
          </View>
          <Text style={styles.limitNote}>
            NID Verified Tier • Monthly School Fee cap ৳1,00,000
          </Text>
        </View>

        {/* Linked Banks & Cards */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Linked Banks & Cards</Text>
          <TouchableOpacity
            onPress={() =>
              showAlert({
                type: 'info',
                title: 'Link Bank Account',
                message: 'Connecting through authorized NPSB / Partner Banking API.',
                icon: 'business-outline',
                confirmText: 'Got It',
              })
            }>
            <Text style={styles.sectionAction}>+ Link New</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <View style={styles.bankRow}>
            <View style={styles.bankIcon}>
              <Ionicons name="business-outline" size={18} color="#0D3822" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>City Bank PLC</Text>
              <Text style={styles.rowSub}>A/C •••• 4821 • NPSB</Text>
            </View>
            <View style={styles.primaryPill}>
              <Text style={styles.primaryPillText}>Primary</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.bankRow}>
            <View style={styles.bankIcon}>
              <Ionicons name="card-outline" size={18} color="#0D3822" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>BRAC Bank Visa</Text>
              <Text style={styles.rowSub}>Card •••• 9104</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </View>
        </View>

        {/* Security & Account */}
        <Text style={[styles.sectionTitle, { marginBottom: 10 }]}>
          Security & Account
        </Text>
        <View style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.settingIcon}>
              <Ionicons name="finger-print-outline" size={18} color="#0D3822" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Biometric Login & Pay</Text>
              <Text style={styles.rowSub}>Use Face ID or fingerprint</Text>
            </View>
            <Switch
              value={isBiometricEnabled}
              onValueChange={setIsBiometricEnabled}
              trackColor={{ false: '#CBD5E1', true: '#0D3822' }}
              thumbColor={isBiometricEnabled ? '#A8F53B' : '#FFFFFF'}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingIcon}>
              <Ionicons name="shield-checkmark-outline" size={18} color="#0D3822" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Screen Capture Protection</Text>
              <Text style={styles.rowSub}>Blocks screenshots of PIN & balance</Text>
            </View>
            <Switch
              value={isScreenshotProtection}
              onValueChange={setIsScreenshotProtection}
              trackColor={{ false: '#CBD5E1', true: '#0D3822' }}
              thumbColor={isScreenshotProtection ? '#A8F53B' : '#FFFFFF'}
            />
          </View>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.settingRow}
            onPress={() =>
              showAlert({
                type: 'warning',
                title: 'Change Transaction PIN',
                message: 'Enter your existing 6-digit transaction PIN to set a new one.',
                icon: 'key-outline',
                confirmText: 'Continue',
                cancelText: 'Cancel',
              })
            }>
            <View style={styles.settingIcon}>
              <Ionicons name="key-outline" size={18} color="#0D3822" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Change 6-Digit PIN</Text>
              <Text style={styles.rowSub}>Last updated 42 days ago</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.settingRow}
            onPress={() =>
              showAlert({
                type: 'info',
                title: 'Active Devices',
                message: '1 Active Device: Current Mobile Device',
                icon: 'phone-portrait-outline',
                confirmText: 'Close',
              })
            }>
            <View style={styles.settingIcon}>
              <Ionicons name="phone-portrait-outline" size={18} color="#0D3822" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Manage Active Devices</Text>
              <Text style={styles.rowSub}>1 trusted device registered</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.settingRow}
            onPress={() =>
              showAlert({
                type: 'danger',
                title: 'Log Out of EduPay?',
                message: 'Are you sure you want to log out from this device? You will need your password to sign back in.',
                icon: 'log-out-outline',
                confirmText: 'Log Out',
                cancelText: 'Cancel',
                onConfirm: () => logoutAccount(),
              })
            }>
            <View style={[styles.settingIcon, { backgroundColor: '#FEF2F2' }]}>
              <Ionicons name="log-out-outline" size={18} color="#DC2626" />
            </View>
            <Text style={styles.logoutText}>Log Out</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <ModernAlertModal
        {...alertConfig}
        onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6F4',
  },
  headerContainer: {
    backgroundColor: '#0D3822',
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    paddingHorizontal: 20,
    paddingBottom: 20,
    paddingTop: 10,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#1E5236',
    borderWidth: 2,
    borderColor: '#A8F53B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitial: {
    fontSize: 20,
    fontWeight: '800',
    color: '#A8F53B',
  },
  userName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  userPhone: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 2,
  },
  kycBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#A8F53B',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    gap: 4,
  },
  kycBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0D3822',
  },
  content: {
    padding: 16,
    paddingBottom: 36,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5EAE5',
    marginBottom: 18,
  },
  limitHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  limitTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  limitAmount: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0D3822',
  },
  progressTrack: {
    height: 7,
    backgroundColor: '#EEF2EE',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#84CC16',
    borderRadius: 4,
  },
  limitNote: {
    fontSize: 11,
    color: '#64748B',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  sectionAction: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0D3822',
  },
  bankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  bankIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F1F5F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryPill: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  primaryPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  settingIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  rowSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#DC2626',
  },
});
