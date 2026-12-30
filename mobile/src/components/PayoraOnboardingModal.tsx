import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  TextInput,
  ScrollView,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface PayoraOnboardingModalProps {
  visible: boolean;
  onClose: () => void;
}

export const PayoraOnboardingModal: React.FC<PayoraOnboardingModalProps> = ({
  visible,
  onClose,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [phone, setPhone] = useState('01712345678');
  const [otp, setOtp] = useState(['4', '7', '2', '0', '', '']);
  const [password, setPassword] = useState('EduPay@2026');
  const [confirmPassword, setConfirmPassword] = useState('EduPay@2026');

  const renderKeypad = (onKeyPress: (val: string) => void, onDelete: () => void) => (
    <View style={styles.keypad}>
      {[
        ['1', '2', '3'],
        ['4', '5', '6'],
        ['7', '8', '9'],
      ].map((row, rIdx) => (
        <View key={rIdx} style={styles.keypadRow}>
          {row.map((num) => (
            <TouchableOpacity
              key={num}
              style={styles.keypadBtn}
              onPress={() => onKeyPress(num)}
              activeOpacity={0.7}>
              <Text style={styles.keypadText}>{num}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ))}
      <View style={styles.keypadRow}>
        <View style={styles.keypadBtnPlaceholder} />
        <TouchableOpacity
          style={styles.keypadBtn}
          onPress={() => onKeyPress('0')}
          activeOpacity={0.7}>
          <Text style={styles.keypadText}>0</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.keypadBtn}
          onPress={onDelete}
          activeOpacity={0.7}>
          <Ionicons name="backspace-outline" size={22} color="#0F172A" />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen">
      <SafeAreaView style={styles.container}>
        {/* Top Navigation */}
        <View style={styles.topNav}>
          {step > 1 ? (
            <TouchableOpacity
              style={styles.backCircleBtn}
              onPress={() => setStep((prev) => (prev - 1) as any)}>
              <Ionicons name="chevron-back" size={20} color="#0F172A" />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 40 }} />
          )}

          <Text style={styles.stepIndicator}>
            Payora UI Flow • Step {step} of 5
          </Text>

          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={22} color="#64748B" />
          </TouchableOpacity>
        </View>

        {/* STEP 1: SPLASH SCREEN */}
        {step === 1 && (
          <View style={styles.splashContainer}>
            <View style={styles.splashContent}>
              <View style={styles.logoBadge}>
                <Ionicons name="wallet" size={48} color="#0D5C3A" />
              </View>
              <Text style={styles.splashBrand}>Payora</Text>
              <Text style={styles.splashTagline}>Your Money A Simpler Way</Text>
              <Text style={styles.splashSubtext}>
                Send, save, and grow — all in one place.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => setStep(2)}>
              <Text style={styles.primaryBtnText}>Preview Welcome Screen →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 2: WELCOME / ONBOARDING */}
        {step === 2 && (
          <View style={styles.stepContainer}>
            <View style={styles.progressRow}>
              <View style={[styles.progressDash, styles.progressActive]} />
              <View style={styles.progressDash} />
              <View style={styles.progressDash} />
            </View>

            <View style={styles.welcomeIllustration}>
              <View style={styles.cardGraphic}>
                <Ionicons name="card" size={60} color="#0D5C3A" />
                <View style={styles.miniPill}>
                  <Text style={styles.miniPillText}>Rp 12.500.000</Text>
                </View>
              </View>
            </View>

            <Text style={styles.screenHeading}>
              Manage Your Money{'\n'}
              <Text style={{ color: '#0D5C3A' }}>Effortlessly</Text>
            </Text>
            <Text style={styles.screenSubtext}>
              Send money, pay bills, top up e-wallets, and track your spending in one secure app.
            </Text>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => setStep(3)}>
              <Text style={styles.primaryBtnText}>Get Started →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 3: PHONE NUMBER */}
        {step === 3 && (
          <View style={styles.stepContainer}>
            <Text style={styles.screenHeading}>Enter your phone number</Text>
            <Text style={styles.screenSubtext}>
              We'll send a verification code to this number.
            </Text>

            <View style={styles.phoneInputRow}>
              <View style={styles.countryPicker}>
                <Text style={{ fontSize: 16 }}>🇧🇩</Text>
                <Text style={styles.countryCode}>+880</Text>
                <Ionicons name="chevron-down" size={14} color="#64748B" />
              </View>
              <TextInput
                style={styles.phoneTextInput}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="1712345678"
              />
            </View>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => setStep(4)}>
              <Text style={styles.primaryBtnText}>Continue</Text>
            </TouchableOpacity>

            {renderKeypad(
              (val) => setPhone((p) => p + val),
              () => setPhone((p) => p.slice(0, -1))
            )}
          </View>
        )}

        {/* STEP 4: 6-DIGIT OTP VERIFICATION */}
        {step === 4 && (
          <View style={styles.stepContainer}>
            <Text style={styles.screenHeading}>Enter the 6-digit code</Text>
            <Text style={styles.screenSubtext}>
              We've sent a code to <Text style={{ fontWeight: '700', color: '#0F172A' }}>+880 {phone}</Text>
            </Text>

            <View style={styles.otpRow}>
              {otp.map((digit, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.otpBox,
                    digit ? styles.otpBoxFilled : null,
                    idx === 4 ? styles.otpBoxActive : null,
                  ]}>
                  <Text style={styles.otpDigit}>{digit || ''}</Text>
                </View>
              ))}
            </View>

            <View style={styles.resendRow}>
              <Text style={styles.resendText}>Didn't receive the code? </Text>
              <TouchableOpacity>
                <Text style={styles.resendLink}>Resend (00:24)</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => setStep(5)}>
              <Text style={styles.primaryBtnText}>Verify</Text>
            </TouchableOpacity>

            {renderKeypad(
              (val) => {
                const nextEmpty = otp.findIndex((d) => d === '');
                if (nextEmpty !== -1) {
                  const updated = [...otp];
                  updated[nextEmpty] = val;
                  setOtp(updated);
                }
              },
              () => {
                const lastFilled = otp.slice().reverse().findIndex((d) => d !== '');
                if (lastFilled !== -1) {
                  const updated = [...otp];
                  updated[5 - lastFilled] = '';
                  setOtp(updated);
                }
              }
            )}
          </View>
        )}

        {/* STEP 5: CREATE PASSWORD */}
        {step === 5 && (
          <ScrollView contentContainerStyle={styles.stepContainer}>
            <Text style={styles.screenHeading}>Create a password</Text>
            <Text style={styles.screenSubtext}>
              Your password keeps your account safe and secure.
            </Text>

            <View style={styles.inputCard}>
              <Text style={styles.inputLabel}>Password</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  style={styles.passwordInput}
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                />
                <Ionicons name="eye-outline" size={18} color="#64748B" />
              </View>
            </View>

            <View style={styles.inputCard}>
              <Text style={styles.inputLabel}>Confirm Password</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  style={styles.passwordInput}
                  secureTextEntry
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                />
                <Ionicons name="eye-outline" size={18} color="#64748B" />
              </View>
            </View>

            {/* Password Validation Checklist */}
            <View style={styles.checklistCard}>
              {[
                'At least 8 characters',
                'Include a number',
                'Include a special character',
                'Both passwords match',
              ].map((item, idx) => (
                <View key={idx} style={styles.checkItem}>
                  <Ionicons name="checkmark-circle" size={18} color="#0D5C3A" />
                  <Text style={styles.checkText}>{item}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={onClose}>
              <Text style={styles.primaryBtnText}>Finish & Return to Home Screen</Text>
            </TouchableOpacity>
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAF8',
  },
  topNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2EE',
  },
  backCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8E2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepIndicator: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0D5C3A',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  splashContainer: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 24,
    backgroundColor: '#0D5C3A',
  },
  splashContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoBadge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#86EFAC',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  splashBrand: {
    fontSize: 32,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  splashTagline: {
    fontSize: 18,
    fontWeight: '700',
    color: '#A7F3D0',
    marginTop: 12,
  },
  splashSubtext: {
    fontSize: 13,
    color: '#E2E8F0',
    marginTop: 6,
  },
  stepContainer: {
    flex: 1,
    padding: 20,
  },
  progressRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 24,
  },
  progressDash: {
    width: 28,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8E2',
  },
  progressActive: {
    backgroundColor: '#0D5C3A',
  },
  welcomeIllustration: {
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  cardGraphic: {
    width: 180,
    height: 120,
    borderRadius: 18,
    backgroundColor: '#E8F5EE',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#0D5C3A',
  },
  miniPill: {
    backgroundColor: '#0D5C3A',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginTop: 8,
  },
  miniPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  screenHeading: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  screenSubtext: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 8,
    marginBottom: 24,
    lineHeight: 18,
  },
  phoneInputRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  countryPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8E2',
    gap: 6,
  },
  countryCode: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  phoneTextInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8E2',
    fontSize: 16,
    fontWeight: '600',
    color: '#0F172A',
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  otpBox: {
    width: 46,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8E2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  otpBoxFilled: {
    borderColor: '#0D5C3A',
    backgroundColor: '#F0FDF4',
  },
  otpBoxActive: {
    borderWidth: 2,
    borderColor: '#0D5C3A',
  },
  otpDigit: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 24,
  },
  resendText: {
    fontSize: 12,
    color: '#64748B',
  },
  resendLink: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0D5C3A',
  },
  inputCard: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 6,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8E2',
    paddingHorizontal: 14,
  },
  passwordInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
  },
  checklistCard: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8E2',
    gap: 10,
    marginBottom: 24,
  },
  checkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  primaryBtn: {
    backgroundColor: '#0D5C3A', // Payora Green Button
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  keypad: {
    marginTop: 'auto',
    paddingTop: 10,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  keypadBtn: {
    flex: 1,
    height: 48,
    marginHorizontal: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8E2',
  },
  keypadBtnPlaceholder: {
    flex: 1,
    marginHorizontal: 4,
  },
  keypadText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
});
