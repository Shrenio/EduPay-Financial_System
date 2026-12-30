import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import {
  loginAccount,
  requestSignupOtp,
  signupAccount,
} from '../services/authService';

export function AuthScreen() {
  const [tab, setTab] = useState<'LOGIN' | 'SIGNUP'>('LOGIN');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Login state (Phone/Gmail + 6-Digit PIN)
  const [identifier, setIdentifier] = useState('');
  const [loginPin, setLoginPin] = useState('');

  // Signup state
  const [step, setStep] = useState<'FORM' | 'OTP'>('FORM');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);

  const handleLogin = async () => {
    setErrorMsg(null);
    if (!/^\d{6}$/.test(loginPin)) {
      setErrorMsg('Enter your 6-digit EduPay PIN');
      return;
    }
    setLoading(true);
    const res = await loginAccount(identifier, loginPin);
    setLoading(false);
    if (!res.success) {
      setErrorMsg(res.message || 'Login failed');
    }
  };

  const handleSendOtp = async () => {
    setErrorMsg(null);
    if (fullName.trim().length < 2) {
      setErrorMsg('Enter your full name');
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      setErrorMsg('PIN must be exactly 6 digits');
      return;
    }
    setLoading(true);
    const res = await requestSignupOtp(phone, email);
    setLoading(false);
    if (!res.success) {
      setErrorMsg(res.message);
      return;
    }
    setDevOtpHint(res.devOtp || null);
    setStep('OTP');
  };

  const handleVerifySignup = async () => {
    setErrorMsg(null);
    setLoading(true);
    const res = await signupAccount({
      fullName,
      phone,
      email,
      otp,
      pin,
    });
    setLoading(false);
    if (!res.success) {
      setErrorMsg(res.message || 'Signup failed');
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <SafeAreaView edges={['top']} style={styles.topHeader}>
        <View style={styles.brandRow}>
          <Image
            source={require('../../assets/images/edupay-logo-icon.jpeg')}
            style={styles.logoBadge}
            resizeMode="cover"
          />
          <View>
            <Text style={styles.brandName}>EduPay</Text>
            <Text style={styles.brandSub}>BrainCampus Wallet & MFS</Text>
          </View>
        </View>

        <Text style={styles.welcomeTitle}>
          {tab === 'LOGIN' ? 'Welcome back' : 'Create your EduPay account'}
        </Text>
        <Text style={styles.welcomeSub}>
          {tab === 'LOGIN'
            ? 'Sign in with your mobile number or Gmail and 6-digit PIN'
            : 'Verify with OTP and set your 6-digit EduPay PIN'}
        </Text>

        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabPill, tab === 'LOGIN' && styles.tabPillActive]}
            onPress={() => {
              setTab('LOGIN');
              setErrorMsg(null);
            }}>
            <Text style={[styles.tabText, tab === 'LOGIN' && styles.tabTextActive]}>
              Login
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabPill, tab === 'SIGNUP' && styles.tabPillActive]}
            onPress={() => {
              setTab('SIGNUP');
              setErrorMsg(null);
            }}>
            <Text style={[styles.tabText, tab === 'SIGNUP' && styles.tabTextActive]}>
              Sign Up
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.formScroll} showsVerticalScrollIndicator={false}>
          {errorMsg && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color="#DC2626" />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {tab === 'LOGIN' ? (
            <View style={styles.card}>
              <Text style={styles.label}>Phone Number or Gmail</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="person-outline" size={18} color="#64748B" />
                <TextInput
                  style={styles.input}
                  value={identifier}
                  onChangeText={setIdentifier}
                  placeholder="017XXXXXXXX or name@gmail.com"
                  placeholderTextColor="#94A3B8"
                  autoCapitalize="none"
                />
              </View>

              <Text style={styles.label}>6-Digit EduPay PIN</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="keypad-outline" size={18} color="#64748B" />
                <TextInput
                  style={[styles.input, { letterSpacing: 6, fontWeight: '800' }]}
                  value={loginPin}
                  onChangeText={(t) => setLoginPin(t.replace(/\D/g, ''))}
                  placeholder="••••••"
                  placeholderTextColor="#94A3B8"
                  keyboardType="number-pad"
                  maxLength={6}
                  secureTextEntry
                />
              </View>

              <TouchableOpacity
                style={styles.ctaBtn}
                onPress={handleLogin}
                disabled={loading}
                activeOpacity={0.85}>
                <Text style={styles.ctaText}>
                  {loading ? 'Verifying PIN...' : 'Log In to Wallet →'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : step === 'FORM' ? (
            <View style={styles.card}>
              <Text style={styles.label}>Full Name</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="person-outline" size={18} color="#64748B" />
                <TextInput
                  style={styles.input}
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="e.g. Arafat Hossain"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              <Text style={styles.label}>Mobile Number</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="call-outline" size={18} color="#64748B" />
                <TextInput
                  style={styles.input}
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="017XXXXXXXX"
                  placeholderTextColor="#94A3B8"
                  keyboardType="phone-pad"
                />
              </View>

              <Text style={styles.label}>Gmail / Email</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="mail-outline" size={18} color="#64748B" />
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@gmail.com"
                  placeholderTextColor="#94A3B8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              <Text style={styles.label}>Set 6-Digit EduPay PIN</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="keypad-outline" size={18} color="#64748B" />
                <TextInput
                  style={[styles.input, { letterSpacing: 6, fontWeight: '800' }]}
                  value={pin}
                  onChangeText={(t) => setPin(t.replace(/\D/g, ''))}
                  placeholder="••••••"
                  placeholderTextColor="#94A3B8"
                  keyboardType="number-pad"
                  maxLength={6}
                  secureTextEntry
                />
              </View>

              <TouchableOpacity
                style={styles.ctaBtn}
                onPress={handleSendOtp}
                disabled={loading}
                activeOpacity={0.85}>
                <Text style={styles.ctaText}>
                  {loading ? 'Sending OTP...' : 'Send OTP →'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.otpHeading}>Verify OTP</Text>
              <Text style={styles.otpSub}>
                Enter the 6-digit OTP for {phone} & {email}
              </Text>

              {devOtpHint && (
                <View style={styles.devOtpBox}>
                  <Text style={styles.devOtpText}>
                    Sandbox OTP (SMS pending): {devOtpHint}
                  </Text>
                </View>
              )}

              <View style={styles.inputWrap}>
                <Ionicons name="shield-checkmark-outline" size={18} color="#0D3822" />
                <TextInput
                  style={[styles.input, { letterSpacing: 6, fontWeight: '800' }]}
                  value={otp}
                  onChangeText={(t) => setOtp(t.replace(/\D/g, ''))}
                  placeholder="000000"
                  placeholderTextColor="#94A3B8"
                  keyboardType="number-pad"
                  maxLength={6}
                />
              </View>

              <TouchableOpacity
                style={styles.ctaBtn}
                onPress={handleVerifySignup}
                disabled={loading}
                activeOpacity={0.85}>
                <Text style={styles.ctaText}>
                  {loading ? 'Creating Wallet...' : 'Verify & Create Account →'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setStep('FORM')} style={styles.backLink}>
                <Text style={styles.backLinkText}>← Edit details</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6F4' },
  topHeader: {
    backgroundColor: '#0D3822',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingHorizontal: 20,
    paddingBottom: 20,
    paddingTop: 10,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  logoBadge: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
  },
  brandName: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  brandSub: { fontSize: 11, color: 'rgba(255,255,255,0.72)' },
  welcomeTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  welcomeSub: { fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 4, marginBottom: 16 },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 99,
    padding: 4,
  },
  tabPill: { flex: 1, paddingVertical: 9, borderRadius: 99, alignItems: 'center' },
  tabPillActive: { backgroundColor: '#A8F53B' },
  tabText: { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.8)' },
  tabTextActive: { color: '#0D3822' },
  formScroll: { padding: 18, paddingBottom: 40 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E5EAE5',
    gap: 10,
  },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 4 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4F6F4',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: '#E5EAE5',
    gap: 10,
  },
  input: { flex: 1, fontSize: 14, color: '#0F172A' },
  ctaBtn: {
    backgroundColor: '#A8F53B',
    borderRadius: 99,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 10,
  },
  ctaText: { fontSize: 15, fontWeight: '800', color: '#0D3822' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 8,
    marginBottom: 12,
  },
  errorText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#DC2626' },
  otpHeading: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  otpSub: { fontSize: 12, color: '#64748B', marginBottom: 4 },
  devOtpBox: {
    backgroundColor: '#ECFCCB',
    borderColor: '#84CC16',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
  },
  devOtpText: { fontSize: 12, fontWeight: '800', color: '#0D3822', textAlign: 'center' },
  backLink: { alignItems: 'center', paddingVertical: 8 },
  backLinkText: { fontSize: 12, fontWeight: '700', color: '#64748B' },
});
