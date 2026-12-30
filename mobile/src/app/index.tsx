import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  LayoutAnimation,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';

import { PinModal } from '../components/PinModal';
import { PaymentResultModal } from '../components/PaymentResultModal';
import { ReceiptModal } from '../components/ReceiptModal';
import { AddMoneyModal } from '../components/AddMoneyModal';

import { Transaction, SchoolInvoice, TransactionStatus } from '../types/wallet';
import {
  fetchWalletData,
  executeFeePayment,
  executeAddMoney,
  executeSendMoney,
} from '../services/walletService';
import { formatTaka } from '../utils/currency';

export default function HomeScreen() {
  const router = useRouter();
  const [userName, setUserName] = useState('Atul Paul');
  const [balancePoisha, setBalancePoisha] = useState(0);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<SchoolInvoice | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [balanceVisible, setBalanceVisible] = useState(false);
  const [showAllServices, setShowAllServices] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleToggleBalance = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (balanceVisible) {
      setBalanceVisible(false);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      return;
    }
    setBalanceVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setBalanceVisible(false);
    }, 5000);
  };

  const loadLiveWalletData = async () => {
    try {
      const data = await fetchWalletData();
      setBalancePoisha(data.balanceMinor);
      setUserName(data.userName);
      setTransactions(data.transactions);

      if (data.dueAmountMinor > 0) {
        setSelectedInvoice({
          id: 'live-fee-intent',
          studentId: 'BC-2024-089',
          studentName: 'Anirban Paul',
          grade: 'Class 8 - Section A',
          schoolName: 'Dhaka City Model School',
          feeType: 'Tuition Fee',
          month: 'Pending Due',
          amountPoisha: data.dueAmountMinor,
          dueDate: 'Due Soon',
          status: 'UNPAID',
        });
      } else {
        setSelectedInvoice(null);
      }
    } catch {
      // Keep existing state on network error
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadLiveWalletData();
    }, [])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadLiveWalletData();
    setRefreshing(false);
  };

  const [isPinModalVisible, setIsPinModalVisible] = useState(false);
  const [activePayment, setActivePayment] = useState<{
    recipientName: string;
    amountPoisha: number;
    feePoisha: number;
  } | null>(null);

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

  const [selectedTransactionForReceipt, setSelectedTransactionForReceipt] =
    useState<Transaction | null>(null);
  const [isAddMoneyOpen, setIsAddMoneyOpen] = useState(false);

  const handlePayFee = (invoice: SchoolInvoice) => {
    setActivePayment({
      recipientName: invoice.schoolName,
      amountPoisha: invoice.amountPoisha,
      feePoisha: 0,
    });
    setIsPinModalVisible(true);
  };

  const handleAddMoneySuccess = async (amountPoisha: number, source: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

    const result = await executeAddMoney(amountPoisha, source);
    if (!result.success) {
      setResultModal({
        visible: true,
        status: 'FAILED',
        amountPoisha,
        recipientName: source,
        transactionId: '',
        errorMessage: result.error || 'Add money failed',
      });
      return;
    }

    setBalancePoisha(result.newBalanceMinor);
    await loadLiveWalletData();

    setResultModal({
      visible: true,
      status: 'SUCCESS',
      amountPoisha,
      recipientName: source,
      transactionId: result.reference || `TXN-ADD-${Date.now().toString().slice(-6)}`,
    });
  };

  const handleConfirmPin = async (pin: string) => {
    setIsPinModalVisible(false);
    if (!activePayment) return;

    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

    const isP2P = activePayment.recipientName.includes('(P2P)');
    const newTxnId = `TXN-BC-${Math.floor(100000 + Math.random() * 900000)}`;

    let result;
    if (isP2P) {
      result = await executeSendMoney(
        activePayment.amountPoisha,
        '01700000001',
        activePayment.recipientName,
        pin
      );
    } else {
      result = await executeFeePayment(
        activePayment.amountPoisha,
        activePayment.recipientName,
        pin
      );
    }

    if (!result.success) {
      setResultModal({
        visible: true,
        status: 'FAILED',
        amountPoisha: activePayment.amountPoisha,
        recipientName: activePayment.recipientName,
        transactionId: '',
        errorMessage: result.error || 'Transaction failed',
      });
      return;
    }

    const txnReference = result.reference || newTxnId;
    setBalancePoisha(result.newBalanceMinor);
    if (!isP2P) {
      setSelectedInvoice(null);
    }
    await loadLiveWalletData();

    const newTxn: Transaction = {
      id: txnReference,
      type: isP2P ? 'SEND_MONEY' : 'SCHOOL_FEE',
      title: activePayment.recipientName,
      subtitle: isP2P ? 'Allowance to Anirban' : 'Tuition Fee Payment',
      amountPoisha: activePayment.amountPoisha,
      currency: 'BDT',
      status: 'SUCCESS',
      timestamp: 'Just now',
      referenceId: txnReference,
      feePoisha: activePayment.feePoisha,
    };
    setTransactions([newTxn, ...transactions]);

    setResultModal({
      visible: true,
      status: 'SUCCESS',
      amountPoisha: activePayment.amountPoisha,
      recipientName: activePayment.recipientName,
      transactionId: txnReference,
    });
  };

  const quickServices = [
    {
      label: 'Send Money',
      icon: 'paper-plane-outline' as const,
      tint: '#ECFDF5',
      onPress: () => router.push('/pay?mode=SEND_MONEY'),
    },
    {
      label: 'Cash Out',
      icon: 'cash-outline' as const,
      tint: '#F4F6F4',
      onPress: () => router.push('/services?tab=CASH_OUT' as any),
    },
    {
      label: 'Add Money',
      icon: 'card-outline' as const,
      tint: '#F4F6F4',
      onPress: () => setIsAddMoneyOpen(true),
    },
    {
      label: 'Payment',
      icon: 'storefront-outline' as const,
      tint: '#F4F6F4',
      onPress: () => router.push('/pay?mode=SCAN_QR'),
    },
    {
      label: 'To Bank',
      icon: 'business-outline' as const,
      tint: '#F4F6F4',
      onPress: () => router.push('/profile'),
    },
    {
      label: 'Recharge',
      icon: 'phone-portrait-outline' as const,
      tint: '#F4F6F4',
      onPress: () => router.push('/services?tab=RECHARGE' as any),
    },
    {
      label: 'Pay Bill',
      icon: 'receipt-outline' as const,
      tint: '#F4F6F4',
      onPress: () => router.push('/services?tab=PAY_BILL' as any),
    },
    {
      label: 'EduPay',
      icon: 'school-outline' as const,
      tint: '#ECFDF5',
      onPress: () => router.push('/pay?mode=SCHOOL_FEES'),
    },
  ];

  const extraServices = [
    { label: 'Savings', icon: 'trending-up-outline' as const, onPress: () => router.push('/services?tab=SAVINGS' as any) },
    { label: 'Nano Loan', icon: 'flash-outline' as const, onPress: () => router.push('/services?tab=LOAN' as any) },
    { label: 'Toll & Metro', icon: 'train-outline' as const, onPress: () => router.push('/pay') },
    { label: 'Donation', icon: 'heart-outline' as const, onPress: () => router.push('/pay') },
  ];

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Dark Forest Green Curved Top Header */}
      <SafeAreaView edges={['top']} style={styles.headerContainer}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={styles.profileRow}
            onPress={() => router.push('/profile')}
            activeOpacity={0.8}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarInitial}>{userName[0]}</Text>
            </View>
            <View>
              <Text style={styles.greetingText}>Good Morning,</Text>
              <Text style={styles.userNameText}>{userName}</Text>
            </View>
          </TouchableOpacity>

          <View style={styles.headerIcons}>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => router.push('/activity')}>
              <Ionicons name="search-outline" size={18} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => router.push('/inbox' as any)}>
              <Ionicons name="notifications-outline" size={18} color="#FFFFFF" />
              <View style={styles.bellDot} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Tap for Balance Lime Pill */}
        <TouchableOpacity
          style={styles.balancePill}
          onPress={handleToggleBalance}
          activeOpacity={0.85}>
          <Ionicons
            name={balanceVisible ? 'eye-off-outline' : 'eye-outline'}
            size={16}
            color="#0D3822"
          />
          <Text style={styles.balancePillText}>
            {balanceVisible
              ? formatTaka(balancePoisha)
              : 'Tap for Balance'}
          </Text>
        </TouchableOpacity>

        <Text style={styles.walletSubText}>
          EduPay Student & Parent Wallet • Verified e-KYC
        </Text>
      </SafeAreaView>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#0D3822']}
            tintColor="#0D3822"
          />
        }>
        {/* Quick Access Grid */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Quick Access</Text>
          <TouchableOpacity
            style={styles.seeMoreBtn}
            onPress={() => {
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              setShowAllServices((v) => !v);
            }}>
            <Text style={styles.seeMoreText}>
              {showAllServices ? 'Less' : 'See More'}
            </Text>
            <Ionicons
              name={showAllServices ? 'chevron-up' : 'chevron-down'}
              size={14}
              color="#0D3822"
            />
          </TouchableOpacity>
        </View>

        <View style={styles.quickCard}>
          <View style={styles.gridWrap}>
            {quickServices.map((svc) => (
              <TouchableOpacity
                key={svc.label}
                style={styles.gridItem}
                onPress={svc.onPress}
                activeOpacity={0.75}>
                <View style={[styles.gridIconBox, { backgroundColor: svc.tint }]}>
                  <Ionicons name={svc.icon} size={20} color="#0D3822" />
                </View>
                <Text style={styles.gridLabel} numberOfLines={1}>
                  {svc.label}
                </Text>
              </TouchableOpacity>
            ))}

            {showAllServices &&
              extraServices.map((svc) => (
                <TouchableOpacity
                  key={svc.label}
                  style={styles.gridItem}
                  onPress={svc.onPress}
                  activeOpacity={0.75}>
                  <View style={[styles.gridIconBox, { backgroundColor: '#F4F6F4' }]}>
                    <Ionicons name={svc.icon} size={20} color="#0D3822" />
                  </View>
                  <Text style={styles.gridLabel} numberOfLines={1}>
                    {svc.label}
                  </Text>
                </TouchableOpacity>
              ))}
          </View>
        </View>

        {/* Quick Send Contacts */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Quick Send</Text>
          <Text style={styles.hintText}>1-tap repeat</Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.contactsRow}>
          <TouchableOpacity
            style={styles.contactCol}
            onPress={() => router.push('/pay?mode=SEND_MONEY')}>
            <View style={styles.newContactCircle}>
              <Ionicons name="add" size={22} color="#0D3822" />
            </View>
            <Text style={styles.contactName}>New</Text>
          </TouchableOpacity>

          {[
            { name: 'Anirban', bg: '#DCFCE7', color: '#166534' },
            { name: 'Tanvir', bg: '#E0F2FE', color: '#075985' },
            { name: 'Nabila', bg: '#FEF3C7', color: '#92400E' },
            { name: 'Sadia', bg: '#FCE7F3', color: '#9D174D' },
          ].map((c) => (
            <TouchableOpacity
              key={c.name}
              style={styles.contactCol}
              onPress={() => {
                setActivePayment({
                  recipientName: `${c.name} (P2P)`,
                  amountPoisha: 20000,
                  feePoisha: 0,
                });
                setIsPinModalVisible(true);
              }}>
              <View style={[styles.contactAvatar, { backgroundColor: c.bg }]}>
                <Text style={[styles.contactInitial, { color: c.color }]}>
                  {c.name[0]}
                </Text>
              </View>
              <Text style={styles.contactName}>{c.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* My EduPay Outstanding Fee Card */}
        {selectedInvoice && (
          <View style={styles.eduPayCard}>
            <View style={styles.eduPayTop}>
              <View style={styles.eduPayIcon}>
                <Ionicons name="school-outline" size={18} color="#0D3822" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.eduPayTitle}>My EduPay</Text>
                <Text style={styles.eduPaySub} numberOfLines={1}>
                  {selectedInvoice.schoolName} • {selectedInvoice.feeType}
                </Text>
              </View>
              <View style={styles.duePill}>
                <Text style={styles.duePillText}>Due in 3d</Text>
              </View>
            </View>

            <View style={styles.eduPayBottom}>
              <View>
                <Text style={styles.pendingLabel}>Pending installment</Text>
                <Text style={styles.pendingAmount}>
                  {formatTaka(selectedInvoice.amountPoisha)}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.payFeeBtn}
                onPress={() => handlePayFee(selectedInvoice)}
                activeOpacity={0.85}>
                <Text style={styles.payFeeBtnText}>Pay Fee</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Offers & Cashback */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Offers & Cashback</Text>
          <TouchableOpacity onPress={() => router.push('/inbox' as any)}>
            <Text style={styles.seeMoreText}>View all</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.offersRow}>
          <TouchableOpacity
            style={styles.offerDarkCard}
            onPress={() => router.push('/pay?mode=SCAN_QR')}
            activeOpacity={0.9}>
            <View style={styles.offerBadge}>
              <Text style={styles.offerBadgeText}>20% Cashback</Text>
            </View>
            <Text style={styles.offerDarkTitle}>
              Scan BanglaQR{'\n'}at Campus Cafes
            </Text>
            <Text style={styles.offerDarkSub}>Up to ৳150 instant back</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.offerLightCard}
            onPress={() => setIsAddMoneyOpen(true)}
            activeOpacity={0.9}>
            <View style={styles.offerDarkBadge}>
              <Text style={styles.offerDarkBadgeText}>NPSB Zero Fee</Text>
            </View>
            <Text style={styles.offerLightTitle}>
              Instant Bank{'\n'}Add Money
            </Text>
            <Text style={styles.offerLightSub}>Top up via City & BRAC</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Partner Apps */}
        <Text style={[styles.sectionTitle, { marginBottom: 10 }]}>
          Partner Apps
        </Text>
        <View style={styles.partnerRow}>
          {[
            { name: 'Foodpanda', sub: '15% off', icon: 'fast-food-outline' as const, bg: '#FEE2E2', color: '#DC2626' },
            { name: 'Pathao', sub: 'Ride & Pay', icon: 'bicycle-outline' as const, bg: '#DCFCE7', color: '#16A34A' },
            { name: 'Shohoz', sub: 'Bus & Train', icon: 'ticket-outline' as const, bg: '#FEF9C3', color: '#CA8A04' },
          ].map((p) => (
            <TouchableOpacity
              key={p.name}
              style={styles.partnerCard}
              onPress={() => router.push('/pay?mode=SCAN_QR')}
              activeOpacity={0.8}>
              <View style={[styles.partnerIcon, { backgroundColor: p.bg }]}>
                <Ionicons name={p.icon} size={18} color={p.color} />
              </View>
              <Text style={styles.partnerName}>{p.name}</Text>
              <Text style={styles.partnerSub}>{p.sub}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Recent Transactions */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Transactions</Text>
          <TouchableOpacity onPress={() => router.push('/activity')}>
            <Text style={styles.seeMoreText}>See all</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.recentCard}>
          {transactions.slice(0, 3).map((txn, idx) => {
            const isCredit = txn.type === 'ADD_MONEY';
            return (
              <TouchableOpacity
                key={txn.id}
                style={[
                  styles.txnRow,
                  idx < Math.min(transactions.length, 3) - 1 && styles.txnDivider,
                ]}
                onPress={() => setSelectedTransactionForReceipt(txn)}
                activeOpacity={0.7}>
                <View style={styles.txnIconBox}>
                  <Ionicons
                    name={
                      isCredit
                        ? 'arrow-down-outline'
                        : txn.type === 'SCHOOL_FEE'
                        ? 'school-outline'
                        : 'qr-code-outline'
                    }
                    size={16}
                    color="#0D3822"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.txnTitle} numberOfLines={1}>
                    {txn.title}
                  </Text>
                  <Text style={styles.txnSub} numberOfLines={1}>
                    {txn.timestamp} • {txn.subtitle}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.txnAmount,
                    isCredit ? { color: '#059669' } : { color: '#0F172A' },
                  ]}>
                  {isCredit ? '+' : '-'}
                  {formatTaka(txn.amountPoisha)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {activePayment && (
        <PinModal
          visible={isPinModalVisible}
          recipientName={activePayment.recipientName}
          amountPoisha={activePayment.amountPoisha}
          onCancel={() => setIsPinModalVisible(false)}
          onConfirm={handleConfirmPin}
        />
      )}

      <PaymentResultModal
        visible={resultModal.visible}
        status={resultModal.status}
        amountPoisha={resultModal.amountPoisha}
        recipientName={resultModal.recipientName}
        transactionId={resultModal.transactionId}
        errorMessage={resultModal.errorMessage}
        onRetry={() => {
          setResultModal((prev) => ({ ...prev, visible: false }));
          setIsPinModalVisible(true);
        }}
        onClose={() => setResultModal((prev) => ({ ...prev, visible: false }))}
        onViewReceipt={() => {
          const t = transactions.find((x) => x.id === resultModal.transactionId);
          setResultModal((prev) => ({ ...prev, visible: false }));
          if (t) setSelectedTransactionForReceipt(t);
        }}
      />

      <ReceiptModal
        visible={!!selectedTransactionForReceipt}
        transaction={selectedTransactionForReceipt}
        onClose={() => setSelectedTransactionForReceipt(null)}
      />

      <AddMoneyModal
        visible={isAddMoneyOpen}
        onClose={() => setIsAddMoneyOpen(false)}
        onSuccess={handleAddMoneySuccess}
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
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingHorizontal: 20,
    paddingBottom: 20,
    paddingTop: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1E5236',
    borderWidth: 1.5,
    borderColor: '#A8F53B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitial: {
    fontSize: 17,
    fontWeight: '800',
    color: '#A8F53B',
  },
  greetingText: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.72)',
  },
  userNameText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  headerIcons: {
    flexDirection: 'row',
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bellDot: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#A8F53B',
  },
  balancePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#A8F53B',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 99,
    gap: 8,
  },
  balancePillText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0D3822',
  },
  walletSubText: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.68)',
    marginTop: 10,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  seeMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  seeMoreText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0D3822',
  },
  hintText: {
    fontSize: 11,
    color: '#64748B',
  },
  quickCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#E5EAE5',
    marginBottom: 20,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  gridItem: {
    width: '25%',
    alignItems: 'center',
    paddingVertical: 8,
  },
  gridIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  gridLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0F172A',
  },
  contactsRow: {
    gap: 14,
    paddingBottom: 20,
  },
  contactCol: {
    alignItems: 'center',
    width: 56,
  },
  newContactCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  contactAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  contactInitial: {
    fontSize: 18,
    fontWeight: '800',
  },
  contactName: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  eduPayCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5EAE5',
    marginBottom: 20,
  },
  eduPayTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  eduPayIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  eduPayTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  eduPaySub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  duePill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  duePillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B45309',
  },
  eduPayBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pendingLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  pendingAmount: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  payFeeBtn: {
    backgroundColor: '#A8F53B',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 99,
  },
  payFeeBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0D3822',
  },
  offersRow: {
    gap: 12,
    paddingBottom: 20,
  },
  offerDarkCard: {
    width: 240,
    backgroundColor: '#0D3822',
    borderRadius: 20,
    padding: 16,
  },
  offerBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#A8F53B',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 99,
    marginBottom: 10,
  },
  offerBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0D3822',
  },
  offerDarkTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 20,
  },
  offerDarkSub: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.72)',
    marginTop: 6,
  },
  offerLightCard: {
    width: 200,
    backgroundColor: '#ECFCCB',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#D9F99D',
  },
  offerDarkBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#0D3822',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 99,
    marginBottom: 10,
  },
  offerDarkBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#A8F53B',
  },
  offerLightTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0D3822',
    lineHeight: 20,
  },
  offerLightSub: {
    fontSize: 11,
    color: '#3F6212',
    marginTop: 6,
  },
  partnerRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  partnerCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  partnerIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  partnerName: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  partnerSub: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 1,
  },
  recentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  txnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  txnDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  txnIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#F1F5F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  txnTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  txnSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  txnAmount: {
    fontSize: 13,
    fontWeight: '800',
  },
});
