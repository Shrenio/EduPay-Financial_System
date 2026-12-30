import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  LayoutAnimation,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';

import { PinModal } from '../components/PinModal';
import { PaymentResultModal } from '../components/PaymentResultModal';
import { formatTaka, takaToPoisha } from '../utils/currency';
import { TransactionStatus } from '../types/wallet';
import {
  executeFeePayment,
  executeSendMoney,
  executeCampusQRPayment,
  fetchWalletData,
} from '../services/walletService';

type PayMode = 'SCAN_QR' | 'SEND_MONEY' | 'SCHOOL_FEES';

const QUICK_CONTACTS = [
  { name: 'Anirban', fullName: 'Anirban Paul', phone: '01700000001', bg: '#DCFCE7', color: '#166534' },
  { name: 'Tanvir', fullName: 'Tanvir Hasan', phone: '01712458920', bg: '#E0F2FE', color: '#075985' },
  { name: 'Nabila', fullName: 'Nabila Karim', phone: '01811223344', bg: '#FEF3C7', color: '#92400E' },
  { name: 'Sadia', fullName: 'Sadia Islam', phone: '01911556677', bg: '#FCE7F3', color: '#9D174D' },
];

export default function PayScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<PayMode>('SCAN_QR');
  const [qrTab, setQrTab] = useState<'MERCHANT' | 'AGENT' | 'PERSONAL'>('MERCHANT');
  const [liveBalancePoisha, setLiveBalancePoisha] = useState(0);
  const [dueFeePoisha, setDueFeePoisha] = useState(250000);

  useEffect(() => {
    if (params.mode === 'SEND_MONEY' || params.mode === 'SCAN_QR' || params.mode === 'SCHOOL_FEES') {
      setMode(params.mode);
    }
  }, [params.mode]);

  useEffect(() => {
    fetchWalletData()
      .then((d) => {
        setLiveBalancePoisha(d.balanceMinor);
        if (d.dueAmountMinor > 0) setDueFeePoisha(d.dueAmountMinor);
      })
      .catch(() => {});
  }, []);

  const switchMode = (newMode: PayMode) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setMode(newMode);
  };

  // Form states
  const [studentId, setStudentId] = useState('BC-2024-089');
  const [selectedContact, setSelectedContact] = useState(QUICK_CONTACTS[0]);
  const [recipientPhone, setRecipientPhone] = useState('01700000001');
  const [amountInput, setAmountInput] = useState('1500');
  const [note, setNote] = useState('');

  // Modal states
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [resultModal, setResultModal] = useState<{
    visible: boolean;
    status: TransactionStatus;
    amountPoisha: number;
    recipientName: string;
    transactionId: string;
    errorMessage?: string;
  }>({
    visible: false,
    status: 'SUCCESS',
    amountPoisha: 0,
    recipientName: '',
    transactionId: '',
  });

  const getRecipientName = () => {
    if (mode === 'SCHOOL_FEES') return 'Dhaka City Model School';
    if (mode === 'SCAN_QR') return 'Campus Canteen & Store';
    return selectedContact.fullName || recipientPhone || 'Recipient Wallet';
  };

  const getAmountPoisha = () => {
    if (mode === 'SCHOOL_FEES') return dueFeePoisha;
    return takaToPoisha(amountInput || '0');
  };

  const handleKeyPress = (key: string) => {
    if (key === 'BACK') {
      setAmountInput((prev) => (prev.length > 1 ? prev.slice(0, -1) : '0'));
      return;
    }
    if (key === '.') {
      if (!amountInput.includes('.')) setAmountInput((prev) => prev + '.');
      return;
    }
    setAmountInput((prev) => (prev === '0' ? key : prev.length < 7 ? prev + key : prev));
  };

  const handleConfirmPin = async (pin: string) => {
    setIsPinModalOpen(false);
    const amountPoisha = getAmountPoisha();
    const recipient = getRecipientName();
    let txnId = `TXN-EP-${Math.floor(100000 + Math.random() * 900000)}`;

    if (mode === 'SCHOOL_FEES') {
      const res = await executeFeePayment(amountPoisha, recipient, pin);
      if (!res.success) {
        setResultModal({
          visible: true,
          status: 'FAILED',
          amountPoisha,
          recipientName: recipient,
          transactionId: '',
          errorMessage: res.error || 'Fee payment failed',
        });
        return;
      }
      if (res.reference) txnId = res.reference;
    } else if (mode === 'SCAN_QR') {
      const res = await executeCampusQRPayment(
        amountPoisha,
        'BC-QR-CANTEEN-01',
        pin,
        note || 'Campus Canteen & Store'
      );
      if (!res.success) {
        setResultModal({
          visible: true,
          status: 'FAILED',
          amountPoisha,
          recipientName: recipient,
          transactionId: '',
          errorMessage: res.error || 'Canteen QR payment failed',
        });
        return;
      }
      if (res.reference) txnId = res.reference;
    } else {
      const res = await executeSendMoney(amountPoisha, recipientPhone || '01700000001', note, pin);
      if (!res.success) {
        setResultModal({
          visible: true,
          status: 'FAILED',
          amountPoisha,
          recipientName: recipient,
          transactionId: '',
          errorMessage: res.error || 'P2P transfer failed',
        });
        return;
      }
      if (res.reference) txnId = res.reference;
    }

    setResultModal({
      visible: true,
      status: 'SUCCESS',
      amountPoisha,
      recipientName: recipient,
      transactionId: txnId,
    });
  };

  // Dedicated Full-Screen Dark Green BanglaQR Scanner View (Screenshot 3)
  if (mode === 'SCAN_QR') {
    return (
      <View style={styles.qrScreen}>
        <StatusBar style="light" />
        <SafeAreaView edges={['top']} style={styles.qrSafe}>
          {/* Top Bar */}
          <View style={styles.qrTopBar}>
            <TouchableOpacity style={styles.circleBackBtn} onPress={() => router.back()}>
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
            <View style={{ alignItems: 'center' }}>
              <Text style={styles.qrHeaderTitle}>Scan BanglaQR</Text>
              <Text style={styles.qrHeaderSub}>Merchant • Agent • Personal</Text>
            </View>
            <TouchableOpacity
              style={styles.circleBackBtn}
              onPress={() => switchMode('SEND_MONEY')}>
              <Ionicons name="paper-plane-outline" size={18} color="#A8F53B" />
            </TouchableOpacity>
          </View>

          {/* QR Sub-Tabs */}
          <View style={styles.qrModeRow}>
            {[
              { key: 'MERCHANT', label: 'Merchant Pay' },
              { key: 'AGENT', label: 'Agent Cash Out' },
              { key: 'PERSONAL', label: 'Personal QR' },
            ].map((t) => {
              const active = qrTab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  style={[styles.qrModePill, active && styles.qrModePillActive]}
                  onPress={() => setQrTab(t.key as any)}>
                  <Text style={[styles.qrModeText, active && styles.qrModeTextActive]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Viewfinder Box */}
          <View style={styles.viewfinderWrap}>
            <View style={styles.viewfinder}>
              <Ionicons name="qr-code" size={46} color="#A8F53B" />
              <Text style={styles.viewfinderHint}>
                Align any BanglaQR code inside the{'\n'}frame to pay instantly
              </Text>
            </View>

            <TouchableOpacity
              style={styles.qrQuickPayPill}
              onPress={() => {
                setAmountInput('150');
                setIsPinModalOpen(true);
              }}
              activeOpacity={0.85}>
              <Ionicons name="scan-outline" size={16} color="#0D3822" />
              <Text style={styles.qrQuickPayText}>
                Pay Campus Canteen • ৳150
              </Text>
            </TouchableOpacity>
          </View>

          {/* Bottom White Sheet */}
          <View style={styles.qrBottomSheet}>
            <TouchableOpacity
              style={styles.qrSecondaryBtn}
              onPress={() => switchMode('SCHOOL_FEES')}>
              <Ionicons name="school-outline" size={18} color="#0D3822" />
              <Text style={styles.qrSecondaryBtnText}>School Fees</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.qrPrimaryBtn}
              onPress={() => switchMode('SEND_MONEY')}>
              <Ionicons name="paper-plane-outline" size={18} color="#FFFFFF" />
              <Text style={styles.qrPrimaryBtnText}>Send Money</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>

        <PinModal
          visible={isPinModalOpen}
          recipientName={getRecipientName()}
          amountPoisha={getAmountPoisha()}
          onCancel={() => setIsPinModalOpen(false)}
          onConfirm={handleConfirmPin}
        />

        <PaymentResultModal
          visible={resultModal.visible}
          status={resultModal.status}
          amountPoisha={resultModal.amountPoisha}
          recipientName={resultModal.recipientName}
          transactionId={resultModal.transactionId}
          errorMessage={resultModal.errorMessage}
          onRetry={() => {
            setResultModal((prev) => ({ ...prev, visible: false }));
            setIsPinModalOpen(true);
          }}
          onClose={() => {
            setResultModal((prev) => ({ ...prev, visible: false }));
            router.replace('/');
          }}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Dark Forest Green Curved Header */}
      <SafeAreaView edges={['top']} style={styles.darkHeader}>
        <View style={styles.headerTopRow}>
          <TouchableOpacity style={styles.circleBackBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {mode === 'SEND_MONEY' ? 'Send Money' : 'School Fees'}
          </Text>
          <View style={styles.balPill}>
            <Text style={styles.balPillText}>Bal: {formatTaka(liveBalancePoisha)}</Text>
          </View>
        </View>

        {/* Mode Switcher */}
        <View style={styles.modeSwitchRow}>
          {[
            { key: 'SEND_MONEY', label: 'Send Money' },
            { key: 'SCHOOL_FEES', label: 'School Fees' },
            { key: 'SCAN_QR', label: 'Scan QR' },
          ].map((m) => {
            const active = mode === m.key;
            return (
              <TouchableOpacity
                key={m.key}
                style={[styles.modePill, active && styles.modePillActive]}
                onPress={() => switchMode(m.key as PayMode)}>
                <Text style={[styles.modePillText, active && styles.modePillTextActive]}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>

      {mode === 'SEND_MONEY' ? (
        <View style={{ flex: 1 }}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sendScroll}>
            {/* Recipient Search */}
            <View style={styles.toHeader}>
              <Text style={styles.toTitle}>To</Text>
              <Text style={styles.freeBadge}>Free P2P transfer</Text>
            </View>

            <View style={styles.searchBar}>
              <Ionicons name="search-outline" size={18} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                value={recipientPhone}
                onChangeText={setRecipientPhone}
                placeholder="Enter name or 01XXXXXXXXX"
                placeholderTextColor="#94A3B8"
                keyboardType="phone-pad"
              />
            </View>

            {/* Quick Contact Avatars */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.avatarRow}>
              {QUICK_CONTACTS.map((c) => {
                const selected = selectedContact.phone === c.phone;
                return (
                  <TouchableOpacity
                    key={c.phone}
                    style={styles.avatarCol}
                    onPress={() => {
                      setSelectedContact(c);
                      setRecipientPhone(c.phone);
                    }}>
                    <View
                      style={[
                        styles.contactCircle,
                        { backgroundColor: c.bg },
                        selected && styles.contactCircleSelected,
                      ]}>
                      <Text style={[styles.contactInitial, { color: c.color }]}>
                        {c.name[0]}
                      </Text>
                      {selected && (
                        <View style={styles.checkBadge}>
                          <Ionicons name="checkmark" size={10} color="#0D3822" />
                        </View>
                      )}
                    </View>
                    <Text style={styles.contactLabel}>{c.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Selected Recipient Verified Card */}
            <View style={styles.verifiedCard}>
              <View style={[styles.verifiedAvatar, { backgroundColor: selectedContact.bg }]}>
                <Text style={{ fontWeight: '800', color: selectedContact.color }}>
                  {selectedContact.name[0]}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.verifiedName}>{selectedContact.fullName}</Text>
                <Text style={styles.verifiedPhone}>{recipientPhone}</Text>
              </View>
              <View style={styles.verifiedPill}>
                <Text style={styles.verifiedPillText}>Verified</Text>
              </View>
            </View>

            {/* Amount Box */}
            <View style={styles.amountCard}>
              <Text style={styles.enterAmountLabel}>Enter Amount</Text>
              <Text style={styles.amountBig}>
                ৳ {Number(amountInput || 0).toLocaleString('en-US')}
              </Text>
              <Text style={styles.noFeeText}>No fee • Instant delivery</Text>

              <View style={styles.quickChipsRow}>
                {['500', '1000', '1500', '2000'].map((amt) => {
                  const active = amountInput === amt;
                  return (
                    <TouchableOpacity
                      key={amt}
                      style={[styles.amtChip, active && styles.amtChipActive]}
                      onPress={() => setAmountInput(amt)}>
                      <Text style={[styles.amtChipText, active && styles.amtChipTextActive]}>
                        ৳{amt}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TextInput
                style={styles.noteInput}
                value={note}
                onChangeText={setNote}
                placeholder="Add a note (e.g., Allowance / Lunch)"
                placeholderTextColor="#94A3B8"
              />
            </View>

            {/* Custom Numeric Keypad (Screenshot 2) */}
            <View style={styles.keypadGrid}>
              {[
                ['1', '2', '3'],
                ['4', '5', '6'],
                ['7', '8', '9'],
                ['.', '0', 'BACK'],
              ].map((row, rIdx) => (
                <View key={rIdx} style={styles.keypadRow}>
                  {row.map((k) => (
                    <TouchableOpacity
                      key={k}
                      style={styles.keyBtn}
                      onPress={() => handleKeyPress(k)}
                      activeOpacity={0.7}>
                      {k === 'BACK' ? (
                        <Ionicons name="backspace-outline" size={22} color="#0F172A" />
                      ) : (
                        <Text style={styles.keyText}>{k}</Text>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              ))}
            </View>

            {/* Lime Primary CTA */}
            <TouchableOpacity
              style={styles.limeCtaBtn}
              onPress={() => setIsPinModalOpen(true)}
              activeOpacity={0.85}>
              <Text style={styles.limeCtaText}>
                Send ৳{Number(amountInput || 0).toLocaleString('en-US')} to {selectedContact.name} →
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.sendScroll}>
          <View style={styles.amountCard}>
            <Text style={styles.toTitle}>Student & Invoice Details</Text>
            <View style={[styles.searchBar, { marginTop: 10, marginBottom: 14 }]}>
              <Ionicons name="id-card-outline" size={18} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                value={studentId}
                onChangeText={setStudentId}
                placeholder="Student ID"
                placeholderTextColor="#94A3B8"
              />
            </View>

            <View style={styles.invoiceBox}>
              <Text style={styles.verifiedName}>Anirban Paul</Text>
              <Text style={styles.verifiedPhone}>
                Dhaka City Model School • Class 8 - Section A
              </Text>
              <Text style={[styles.amountBig, { marginTop: 12 }]}>
                {formatTaka(dueFeePoisha)}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.limeCtaBtn}
            onPress={() => setIsPinModalOpen(true)}
            activeOpacity={0.85}>
            <Text style={styles.limeCtaText}>
              Pay {formatTaka(dueFeePoisha)} Fee →
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      <PinModal
        visible={isPinModalOpen}
        recipientName={getRecipientName()}
        amountPoisha={getAmountPoisha()}
        onCancel={() => setIsPinModalOpen(false)}
        onConfirm={handleConfirmPin}
      />

      <PaymentResultModal
        visible={resultModal.visible}
        status={resultModal.status}
        amountPoisha={resultModal.amountPoisha}
        recipientName={resultModal.recipientName}
        transactionId={resultModal.transactionId}
        errorMessage={resultModal.errorMessage}
        onRetry={() => {
          setResultModal((prev) => ({ ...prev, visible: false }));
          setIsPinModalOpen(true);
        }}
        onClose={() => {
          setResultModal((prev) => ({ ...prev, visible: false }));
          router.replace('/');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6F4',
  },
  darkHeader: {
    backgroundColor: '#0D3822',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingHorizontal: 16,
    paddingBottom: 14,
    paddingTop: 8,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  circleBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.14)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  balPill: {
    backgroundColor: 'rgba(168,245,59,0.16)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
  },
  balPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#A8F53B',
  },
  modeSwitchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modePill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
  },
  modePillActive: {
    backgroundColor: '#A8F53B',
  },
  modePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.8)',
  },
  modePillTextActive: {
    color: '#0D3822',
  },
  sendScroll: {
    padding: 16,
    paddingBottom: 30,
  },
  toHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  toTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  freeBadge: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
    borderWidth: 1,
    borderColor: '#E5EAE5',
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    color: '#0F172A',
  },
  avatarRow: {
    gap: 16,
    marginBottom: 14,
  },
  avatarCol: {
    alignItems: 'center',
  },
  contactCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  contactCircleSelected: {
    borderWidth: 2.5,
    borderColor: '#84CC16',
  },
  contactInitial: {
    fontSize: 18,
    fontWeight: '800',
  },
  checkBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#A8F53B',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  contactLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  verifiedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: '#E5EAE5',
    marginBottom: 14,
  },
  verifiedAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  verifiedName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  verifiedPhone: {
    fontSize: 12,
    color: '#64748B',
  },
  verifiedPill: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  verifiedPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  amountCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5EAE5',
    marginBottom: 14,
  },
  enterAmountLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  amountBig: {
    fontSize: 32,
    fontWeight: '800',
    color: '#0F172A',
    marginVertical: 4,
  },
  noFeeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
    marginBottom: 12,
  },
  quickChipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  amtChip: {
    backgroundColor: '#F4F6F4',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  amtChipActive: {
    backgroundColor: '#ECFCCB',
    borderColor: '#84CC16',
  },
  amtChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  amtChipTextActive: {
    color: '#0D3822',
  },
  noteInput: {
    width: '100%',
    backgroundColor: '#F4F6F4',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
    fontSize: 12,
    color: '#0F172A',
  },
  keypadGrid: {
    gap: 8,
    marginBottom: 14,
  },
  keypadRow: {
    flexDirection: 'row',
    gap: 8,
  },
  keyBtn: {
    flex: 1,
    height: 48,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  keyText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  limeCtaBtn: {
    backgroundColor: '#A8F53B',
    borderRadius: 99,
    paddingVertical: 15,
    alignItems: 'center',
  },
  limeCtaText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0D3822',
  },
  invoiceBox: {
    width: '100%',
    backgroundColor: '#F4F6F4',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
  },
  // Scan QR Screen Styles
  qrScreen: {
    flex: 1,
    backgroundColor: '#0D3822',
  },
  qrSafe: {
    flex: 1,
    justifyContent: 'space-between',
  },
  qrTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  qrHeaderTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  qrHeaderSub: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.7)',
  },
  qrModeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 12,
  },
  qrModePill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  qrModePillActive: {
    backgroundColor: '#A8F53B',
  },
  qrModeText: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.8)',
  },
  qrModeTextActive: {
    color: '#0D3822',
  },
  viewfinderWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  viewfinder: {
    width: 240,
    height: 240,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#A8F53B',
    backgroundColor: 'rgba(0,0,0,0.22)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    marginBottom: 24,
  },
  viewfinderHint: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 17,
  },
  qrQuickPayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#A8F53B',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 99,
    gap: 8,
  },
  qrQuickPayText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0D3822',
  },
  qrBottomSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 18,
    flexDirection: 'row',
    gap: 12,
  },
  qrSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F6F4',
    paddingVertical: 14,
    borderRadius: 14,
    gap: 6,
  },
  qrSecondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0D3822',
  },
  qrPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0D3822',
    paddingVertical: 14,
    borderRadius: 14,
    gap: 6,
  },
  qrPrimaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
