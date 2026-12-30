import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';

import { PinModal } from '../components/PinModal';
import { PaymentResultModal } from '../components/PaymentResultModal';
import { formatTaka } from '../utils/currency';
import { TransactionStatus } from '../types/wallet';
import {
  executeCampusQRPayment,
  executeAddMoney,
  fetchWalletData,
} from '../services/walletService';

type ServiceTab = 'RECHARGE' | 'PAY_BILL' | 'CASH_OUT' | 'SAVINGS' | 'LOAN';

const RECHARGE_PACKS = [
  { id: '1', title: '10 GB Internet', sub: '7 Days Validity • All-day 4G', badge: 'Best Value', amount: 199 },
  { id: '2', title: '25 GB + 300 Min', sub: '30 Days Validity • +৳20 Cashback', amount: 399 },
  { id: '3', title: '3 GB Campus Pack', sub: '7 Days Validity', amount: 98 },
];

const BILLERS = [
  { name: 'DESCO', sub: 'Prepaid & Post', cat: 'Electricity', icon: 'flash-outline' as const },
  { name: 'DPDC', sub: 'Electricity', cat: 'Electricity', icon: 'bulb-outline' as const },
  { name: 'Titas Gas', sub: 'Metered & Non', cat: 'Gas', icon: 'flame-outline' as const },
  { name: 'Dhaka WASA', sub: 'Water Bill', cat: 'Water', icon: 'water-outline' as const },
  { name: 'Link3', sub: 'Broadband', cat: 'Internet', icon: 'wifi-outline' as const },
  { name: 'Amber IT', sub: 'Broadband', cat: 'Internet', icon: 'globe-outline' as const },
];

export default function ServicesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<ServiceTab>('RECHARGE');
  const [liveBalancePoisha, setLiveBalancePoisha] = useState(0);

  // Recharge state
  const [phone, setPhone] = useState('01711-000842');
  const [operator, setOperator] = useState('GP');
  const [packTab, setPackTab] = useState<'Internet' | 'Bundles' | 'Amount'>('Internet');
  const [selectedPack, setSelectedPack] = useState(RECHARGE_PACKS[0]);

  // Pay Bill state
  const [billSearch, setBillSearch] = useState('');
  const [billCat, setBillCat] = useState('All');

  // Cash Out state
  const [cashOutMode, setCashOutMode] = useState<'AGENT' | 'ATM'>('AGENT');
  const [agentNumber, setAgentNumber] = useState('01715-229901');
  const [cashOutAmount, setCashOutAmount] = useState('2000');

  // DPS & Savings state
  const [dpsTab, setDpsTab] = useState<'NEW' | 'MY'>('NEW');
  const [dpsFreq, setDpsFreq] = useState<'Monthly' | 'Weekly'>('Monthly');
  const [dpsBank, setDpsBank] = useState({ name: 'IDLC Finance PLC', rate: 0.095 });
  const [dpsAmount, setDpsAmount] = useState('1000');
  const [dpsMonths, setDpsMonths] = useState(12);

  // Nano Loan state
  const [loanAmount, setLoanAmount] = useState('10000');
  const [loanMonths, setLoanMonths] = useState(3);
  const [loanPurpose, setLoanPurpose] = useState('Education');

  // Payment execution state
  const [isPinOpen, setIsPinOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    title: string;
    amountPoisha: number;
    isCredit?: boolean;
  }>({
    title: 'GP Recharge',
    amountPoisha: 19900,
  });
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

  useEffect(() => {
    if (
      params.tab === 'RECHARGE' ||
      params.tab === 'PAY_BILL' ||
      params.tab === 'CASH_OUT' ||
      params.tab === 'SAVINGS' ||
      params.tab === 'LOAN'
    ) {
      setTab(params.tab);
    }
  }, [params.tab]);

  useEffect(() => {
    fetchWalletData()
      .then((d) => setLiveBalancePoisha(d.balanceMinor))
      .catch(() => {});
  }, []);

  const startPayment = (title: string, amountTaka: number, isCredit = false) => {
    if (amountTaka <= 0) return;
    setPendingAction({ title, amountPoisha: Math.round(amountTaka * 100), isCredit });
    setIsPinOpen(true);
  };

  const handleConfirmPin = async (pin: string) => {
    setIsPinOpen(false);
    if (pendingAction.isCredit) {
      const creditRes = await executeAddMoney(pendingAction.amountPoisha, pendingAction.title);
      setLiveBalancePoisha(creditRes.newBalanceMinor);
      setResultModal({
        visible: true,
        status: 'SUCCESS',
        amountPoisha: pendingAction.amountPoisha,
        recipientName: pendingAction.title,
        transactionId: `TXN-LOAN-${Date.now().toString().slice(-6)}`,
      });
      return;
    }
    // shortcut: routes Recharge/Bill/CashOut/DPS through executeCampusQRPayment ledger debit until dedicated biller/agent RPCs are added
    const res = await executeCampusQRPayment(
      pendingAction.amountPoisha,
      'BC-QR-CANTEEN-01',
      pin,
      pendingAction.title
    );

    if (!res.success) {
      setResultModal({
        visible: true,
        status: 'FAILED',
        amountPoisha: pendingAction.amountPoisha,
        recipientName: pendingAction.title,
        transactionId: '',
        errorMessage: res.error || 'Transaction failed',
      });
      return;
    }

    setLiveBalancePoisha(res.newBalanceMinor);
    setResultModal({
      visible: true,
      status: 'SUCCESS',
      amountPoisha: pendingAction.amountPoisha,
      recipientName: pendingAction.title,
      transactionId: res.reference || `TXN-${Date.now().toString().slice(-6)}`,
    });
  };

  const cashOutVal = Number(cashOutAmount || 0);
  const cashOutFee = Math.round(cashOutVal * 0.0149 * 100) / 100;
  const cashOutTotal = cashOutVal + cashOutFee;

  // DPS math
  const dpsMonthlyVal = Number(dpsAmount || 0);
  const dpsTotalDeposited = dpsMonthlyVal * dpsMonths;
  const dpsProfit = Math.round(dpsTotalDeposited * dpsBank.rate * (dpsMonths / 12) * 0.54);
  const dpsMaturity = dpsTotalDeposited + dpsProfit;

  // Loan math
  const loanPrincipal = Number(loanAmount || 0);
  const loanFee = Math.round(loanPrincipal * 0.005);
  const loanInterest = Math.round(loanPrincipal * 0.09 * (loanMonths / 12) * 0.67);
  const loanEmi = Math.round((loanPrincipal + loanInterest) / loanMonths);
  const loanNetCredit = loanPrincipal - loanFee;

  const filteredBillers = BILLERS.filter(
    (b) =>
      (billCat === 'All' || b.cat === billCat) &&
      b.name.toLowerCase().includes(billSearch.toLowerCase())
  );

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Dark Forest Green Header */}
      <SafeAreaView edges={['top']} style={styles.darkHeader}>
        <View style={styles.headerTopRow}>
          <TouchableOpacity style={styles.circleBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {tab === 'RECHARGE'
              ? 'Mobile Recharge'
              : tab === 'PAY_BILL'
              ? 'Pay Bill'
              : tab === 'SAVINGS'
              ? 'DPS & Savings'
              : tab === 'LOAN'
              ? 'Nano Loan'
              : 'Cash Out'}
          </Text>
          {tab === 'PAY_BILL' ? (
            <TouchableOpacity onPress={() => router.push('/activity')}>
              <Text style={styles.receiptsLink}>Receipts</Text>
            </TouchableOpacity>
          ) : tab === 'SAVINGS' ? (
            <View style={styles.balPill}>
              <Text style={styles.balPillText}>Up to 9.5% p.a.</Text>
            </View>
          ) : tab === 'LOAN' ? (
            <View style={styles.balPill}>
              <Text style={styles.balPillText}>9% p.a.</Text>
            </View>
          ) : (
            <View style={styles.balPill}>
              <Text style={styles.balPillText}>Bal: {formatTaka(liveBalancePoisha)}</Text>
            </View>
          )}
        </View>

        {tab === 'SAVINGS' ? (
          <View style={styles.segRow}>
            {[
              { key: 'NEW', label: 'Open New DPS' },
              { key: 'MY', label: 'My Savings (1)' },
            ].map((m) => {
              const active = dpsTab === m.key;
              return (
                <TouchableOpacity
                  key={m.key}
                  style={[styles.segPill, active && styles.segPillActive]}
                  onPress={() => setDpsTab(m.key as 'NEW' | 'MY')}>
                  <Text style={[styles.segText, active && styles.segTextActive]}>
                    {m.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : tab === 'LOAN' ? (
          <View style={styles.loanLimitBox}>
            <View>
              <Text style={styles.mutedLight}>Eligible Instant Limit</Text>
              <Text style={styles.loanLimitVal}>৳20,000</Text>
              <Text style={styles.mutedLight}>City Bank • e-KYC Verified</Text>
            </View>
            <View style={styles.boltCircle}>
              <Ionicons name="flash" size={20} color="#0D3822" />
            </View>
          </View>
        ) : tab === 'PAY_BILL' ? (
          <View style={styles.headerSearch}>
            <Ionicons name="search-outline" size={16} color="#64748B" />
            <TextInput
              style={styles.headerSearchInput}
              value={billSearch}
              onChangeText={setBillSearch}
              placeholder="Search DESCO, Titas, WASA, Link3..."
              placeholderTextColor="#94A3B8"
            />
          </View>
        ) : tab === 'CASH_OUT' ? (
          <View style={styles.segRow}>
            {[
              { key: 'AGENT', label: 'Agent Point' },
              { key: 'ATM', label: 'ATM Booth' },
            ].map((m) => {
              const active = cashOutMode === m.key;
              return (
                <TouchableOpacity
                  key={m.key}
                  style={[styles.segPill, active && styles.segPillActive]}
                  onPress={() => setCashOutMode(m.key as 'AGENT' | 'ATM')}>
                  <Text style={[styles.segText, active && styles.segTextActive]}>
                    {m.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}
      </SafeAreaView>

      {/* BODY BY TAB */}
      {tab === 'RECHARGE' && (
        <View style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={styles.rowBetween}>
              <Text style={styles.label}>Phone Number</Text>
              <TouchableOpacity onPress={() => setPhone('01700-000000')}>
                <Text style={styles.actionText}>Use My Number</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.inputBox}>
              <Ionicons name="phone-portrait-outline" size={18} color="#64748B" />
              <TextInput
                style={styles.textInput}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
              />
              <View style={styles.prepaidBadge}>
                <Text style={styles.prepaidText}>Prepaid</Text>
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
              {['GP', 'Robi', 'Banglalink', 'Airtel', 'Teletalk'].map((op) => {
                const active = operator === op;
                return (
                  <TouchableOpacity
                    key={op}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setOperator(op)}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{op}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.rowBetween}>
              <Text style={styles.label}>Popular Packs</Text>
              <Text style={styles.greenHint}>Instant activation</Text>
            </View>

            <View style={styles.subTabRow}>
              {(['Internet', 'Bundles', 'Amount'] as const).map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.subTab, packTab === t && styles.subTabActive]}
                  onPress={() => setPackTab(t)}>
                  <Text style={[styles.subTabText, packTab === t && styles.subTabTextActive]}>
                    {t}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {RECHARGE_PACKS.map((p) => {
              const active = selectedPack.id === p.id;
              return (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.packCard, active && styles.packCardActive]}
                  onPress={() => setSelectedPack(p)}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={styles.packTitle}>{p.title}</Text>
                      {p.badge && (
                        <View style={styles.bestBadge}>
                          <Text style={styles.bestBadgeText}>{p.badge}</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.packSub}>{p.sub}</Text>
                  </View>
                  <Text style={styles.packPrice}>৳{p.amount}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
            <TouchableOpacity
              style={styles.ctaBtn}
              onPress={() => startPayment(`${operator} Recharge (${phone})`, selectedPack.amount)}>
              <Text style={styles.ctaText}>Recharge ৳{selectedPack.amount} →</Text>
            </TouchableOpacity>
          </SafeAreaView>
        </View>
      )}

      {tab === 'PAY_BILL' && (
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Due & Saved Bills</Text>
            <Text style={styles.mutedHint}>Auto-fetch enabled</Text>
          </View>

          <View style={styles.savedBillCard}>
            <View style={[styles.billIcon, { backgroundColor: '#FEF3C7' }]}>
              <Ionicons name="flash-outline" size={18} color="#D97706" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.packTitle}>DESCO Postpaid</Text>
              <Text style={styles.packSub}>Meter 440192 • ৳1,420</Text>
            </View>
            <TouchableOpacity
              style={styles.limeSmallBtn}
              onPress={() => startPayment('DESCO Postpaid Bill', 1420)}>
              <Text style={styles.limeSmallText}>Pay</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.savedBillCard}>
            <View style={[styles.billIcon, { backgroundColor: '#ECFDF5' }]}>
              <Ionicons name="wifi-outline" size={18} color="#059669" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.packTitle}>Link3 Home Fiber</Text>
              <Text style={styles.packSub}>ID L3-88291 • ৳1,200</Text>
            </View>
            <TouchableOpacity
              style={styles.darkSmallBtn}
              onPress={() => startPayment('Link3 Home Fiber Bill', 1200)}>
              <Text style={styles.darkSmallText}>Pay</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.label, { marginTop: 8 }]}>All Billers</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
            {['All', 'Electricity', 'Gas', 'Water', 'Internet'].map((cat) => {
              const active = billCat === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setBillCat(cat)}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.billerGrid}>
            {filteredBillers.map((b) => (
              <TouchableOpacity
                key={b.name}
                style={styles.billerTile}
                onPress={() => startPayment(`${b.name} Bill`, 1000)}>
                <View style={styles.billerTileIcon}>
                  <Ionicons name={b.icon} size={18} color="#0D3822" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.billerName}>{b.name}</Text>
                  <Text style={styles.billerSub}>{b.sub}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      )}

      {tab === 'CASH_OUT' && (
        <View style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={styles.rowBetween}>
              <Text style={styles.label}>
                {cashOutMode === 'AGENT' ? 'Agent Number' : 'ATM Booth Code'}
              </Text>
              <TouchableOpacity onPress={() => router.push('/pay?mode=SCAN_QR')}>
                <Text style={styles.actionText}>Scan Agent QR</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.inputBox}>
              <Ionicons name="storefront-outline" size={18} color="#64748B" />
              <TextInput
                style={styles.textInput}
                value={agentNumber}
                onChangeText={setAgentNumber}
                keyboardType="phone-pad"
              />
            </View>

            <View style={styles.priyoCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.packTitle}>Dhanmondi 27 Telecom</Text>
                <Text style={styles.packSub}>Priyo Agent • Reduced fee ৳14.90 / ৳1,000</Text>
              </View>
              <View style={styles.priyoPill}>
                <Text style={styles.priyoText}>Priyo</Text>
              </View>
            </View>

            <View style={styles.cashOutAmountCard}>
              <Text style={styles.mutedHint}>Cash Out Amount</Text>
              <View style={styles.amountInputRow}>
                <Text style={styles.takaSign}>৳</Text>
                <TextInput
                  style={styles.amountInput}
                  value={cashOutAmount}
                  onChangeText={(t) => setCashOutAmount(t.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                />
              </View>
              <Text style={styles.mutedHint}>
                Fee: ৳{cashOutFee.toFixed(2)} • Total: ৳{cashOutTotal.toFixed(2)}
              </Text>

              <View style={[styles.chipsRow, { marginTop: 14, marginBottom: 0 }]}>
                {['1000', '2000', '5000', '10000'].map((c) => {
                  const active = cashOutAmount === c;
                  return (
                    <TouchableOpacity
                      key={c}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setCashOutAmount(c)}>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        ৳{Number(c).toLocaleString('en-US')}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
            <TouchableOpacity
              style={styles.ctaBtn}
              onPress={() => startPayment(`Cash Out (${agentNumber})`, cashOutVal)}>
              <Text style={styles.ctaText}>
                Cash Out ৳{cashOutVal.toLocaleString('en-US')} →
              </Text>
            </TouchableOpacity>
          </SafeAreaView>
        </View>
      )}

      {tab === 'SAVINGS' && (
        <View style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={styles.rowBetween}>
              <Text style={styles.label}>Deposit Frequency</Text>
              <Text style={styles.mutedHint}>Auto-debit</Text>
            </View>
            <View style={styles.subTabRow}>
              {(['Monthly', 'Weekly'] as const).map((f) => (
                <TouchableOpacity
                  key={f}
                  style={[styles.subTab, dpsFreq === f && styles.subTabActive]}
                  onPress={() => setDpsFreq(f)}>
                  <Text style={[styles.subTabText, dpsFreq === f && styles.subTabTextActive]}>
                    {f}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Select Partner Bank</Text>
            {[
              { name: 'IDLC Finance PLC', sub: '9.5% p.a. • Conventional DPS', rate: 0.095 },
              { name: 'City Bank Islamic DPS', sub: '8.75% p.a. • Shariah-compliant', rate: 0.0875 },
              { name: 'BRAC Bank PLC', sub: '8.5% p.a. • Zero break fee', rate: 0.085 },
            ].map((b) => {
              const active = dpsBank.name === b.name;
              return (
                <TouchableOpacity
                  key={b.name}
                  style={[styles.packCard, active && styles.packCardActive]}
                  onPress={() => setDpsBank({ name: b.name, rate: b.rate })}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.packTitle}>{b.name}</Text>
                    <Text style={styles.packSub}>{b.sub}</Text>
                  </View>
                  <Ionicons
                    name={active ? 'checkmark-circle' : 'ellipse-outline'}
                    size={20}
                    color={active ? '#0D3822' : '#94A3B8'}
                  />
                </TouchableOpacity>
              );
            })}

            <View style={styles.cashOutAmountCard}>
              <Text style={styles.mutedHint}>Installment Amount</Text>
              <Text style={styles.amountBigText}>
                ৳{dpsMonthlyVal.toLocaleString('en-US')} /mo
              </Text>
              <View style={[styles.chipsRow, { marginTop: 8 }]}>
                {['500', '1000', '2000', '5000'].map((c) => {
                  const active = dpsAmount === c;
                  return (
                    <TouchableOpacity
                      key={c}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setDpsAmount(c)}>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>৳{c}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.mutedHint, { alignSelf: 'flex-start', marginTop: 10 }]}>
                Tenure
              </Text>
              <View style={[styles.chipsRow, { marginTop: 6 }]}>
                {[
                  { m: 6, label: '6 Months' },
                  { m: 12, label: '1 Year' },
                  { m: 24, label: '2 Years' },
                ].map((t) => {
                  const active = dpsMonths === t.m;
                  return (
                    <TouchableOpacity
                      key={t.m}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setDpsMonths(t.m)}>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.summaryBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.mutedHint}>Total Deposited</Text>
                  <Text style={styles.summaryVal}>৳{dpsTotalDeposited.toLocaleString('en-US')}</Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.mutedHint}>Estimated Profit</Text>
                  <Text style={[styles.summaryVal, { color: '#059669' }]}>
                    +৳{dpsProfit.toLocaleString('en-US')}
                  </Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.packTitle}>Maturity Value</Text>
                  <Text style={styles.packPrice}>৳{dpsMaturity.toLocaleString('en-US')}</Text>
                </View>
              </View>
            </View>
          </ScrollView>

          <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
            <TouchableOpacity
              style={styles.ctaBtn}
              onPress={() => startPayment(`${dpsBank.name} DPS`, dpsMonthlyVal)}>
              <Text style={styles.ctaText}>
                Start ৳{dpsMonthlyVal.toLocaleString('en-US')}/mo DPS →
              </Text>
            </TouchableOpacity>
          </SafeAreaView>
        </View>
      )}

      {tab === 'LOAN' && (
        <View style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={styles.cashOutAmountCard}>
              <Text style={styles.mutedHint}>Select Loan Amount</Text>
              <Text style={styles.amountBigText}>
                ৳{loanPrincipal.toLocaleString('en-US')}
              </Text>
              <View style={[styles.chipsRow, { marginTop: 10, marginBottom: 0 }]}>
                {['2000', '5000', '10000', '20000'].map((c) => {
                  const active = loanAmount === c;
                  return (
                    <TouchableOpacity
                      key={c}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setLoanAmount(c)}>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        ৳{Number(c).toLocaleString('en-US')}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <Text style={styles.label}>Repayment Tenure</Text>
            <View style={styles.tenureRow}>
              {[
                { m: 1, label: '1 Month', sub: '1 EMI' },
                { m: 3, label: '3 Months', sub: '3 EMIs' },
                { m: 6, label: '6 Months', sub: '6 EMIs' },
              ].map((t) => {
                const active = loanMonths === t.m;
                return (
                  <TouchableOpacity
                    key={t.m}
                    style={[styles.tenureCard, active && styles.tenureCardActive]}
                    onPress={() => setLoanMonths(t.m)}>
                    <Text style={styles.packTitle}>{t.label}</Text>
                    <Text style={styles.packSub}>{t.sub}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.loanSummaryCard}>
              <Text style={styles.label}>Repayment Summary</Text>
              <View style={styles.rowBetween}>
                <Text style={styles.mutedHint}>Principal Amount</Text>
                <Text style={styles.summaryVal}>৳{loanPrincipal.toLocaleString('en-US')}</Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={styles.mutedHint}>Processing Fee (0.5%)</Text>
                <Text style={styles.summaryVal}>-৳{loanFee}</Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={styles.mutedHint}>Interest (9% p.a.)</Text>
                <Text style={styles.summaryVal}>৳{loanInterest}</Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={styles.packTitle}>Monthly Installment (EMI)</Text>
                <Text style={styles.packPrice}>৳{loanEmi.toLocaleString('en-US')} / mo</Text>
              </View>
              <View style={styles.instantCreditRow}>
                <Text style={styles.greenHint}>Instant Wallet Credit</Text>
                <Text style={styles.greenHint}>৳{loanNetCredit.toLocaleString('en-US')}</Text>
              </View>
            </View>

            <Text style={styles.label}>Loan Purpose</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {['Education', 'Gadget', 'Emergency', 'Business'].map((p) => {
                const active = loanPurpose === p;
                return (
                  <TouchableOpacity
                    key={p}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setLoanPurpose(p)}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{p}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
            <TouchableOpacity
              style={styles.ctaBtn}
              onPress={() => startPayment(`Nano Loan (${loanPurpose})`, loanNetCredit, true)}>
              <Text style={styles.ctaText}>
                Get ৳{loanNetCredit.toLocaleString('en-US')} Instant →
              </Text>
            </TouchableOpacity>
          </SafeAreaView>
        </View>
      )}

      <PinModal
        visible={isPinOpen}
        recipientName={pendingAction.title}
        amountPoisha={pendingAction.amountPoisha}
        onCancel={() => setIsPinOpen(false)}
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
          setIsPinOpen(true);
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
  container: { flex: 1, backgroundColor: '#F4F6F4' },
  darkHeader: {
    backgroundColor: '#0D3822',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 8,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.14)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  balPill: {
    backgroundColor: 'rgba(168,245,59,0.16)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
  },
  balPillText: { fontSize: 11, fontWeight: '800', color: '#A8F53B' },
  receiptsLink: { fontSize: 12, fontWeight: '700', color: '#A8F53B' },
  headerSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 99,
    paddingHorizontal: 14,
    height: 42,
    marginTop: 14,
    gap: 8,
  },
  headerSearchInput: { flex: 1, fontSize: 13, color: '#0F172A' },
  segRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 99,
    padding: 3,
    marginTop: 14,
  },
  segPill: { flex: 1, paddingVertical: 8, borderRadius: 99, alignItems: 'center' },
  segPillActive: { backgroundColor: '#A8F53B' },
  segText: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.8)' },
  segTextActive: { color: '#0D3822' },
  scroll: { padding: 16, gap: 12, paddingBottom: 32 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  actionText: { fontSize: 12, fontWeight: '700', color: '#0D3822' },
  greenHint: { fontSize: 11, fontWeight: '700', color: '#059669' },
  mutedHint: { fontSize: 11, color: '#64748B' },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: '#E5EAE5',
    gap: 8,
  },
  textInput: { flex: 1, fontSize: 15, fontWeight: '700', color: '#0F172A' },
  prepaidBadge: { backgroundColor: '#ECFCCB', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  prepaidText: { fontSize: 11, fontWeight: '700', color: '#0D3822' },
  chipsRow: { gap: 8, marginBottom: 4 },
  chip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  chipActive: { backgroundColor: '#A8F53B', borderColor: '#84CC16' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  chipTextActive: { color: '#0D3822' },
  subTabRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 99,
    padding: 3,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  subTab: { flex: 1, paddingVertical: 7, borderRadius: 99, alignItems: 'center' },
  subTabActive: { backgroundColor: '#F4F6F4' },
  subTabText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  subTabTextActive: { color: '#0F172A', fontWeight: '800' },
  packCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  packCardActive: { backgroundColor: '#ECFCCB', borderColor: '#84CC16', borderWidth: 1.5 },
  packTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  packSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  packPrice: { fontSize: 16, fontWeight: '800', color: '#0D3822' },
  bestBadge: { backgroundColor: '#0D3822', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99 },
  bestBadgeText: { fontSize: 10, fontWeight: '800', color: '#A8F53B' },
  savedBillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  billIcon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  limeSmallBtn: { backgroundColor: '#A8F53B', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 99 },
  limeSmallText: { fontSize: 12, fontWeight: '800', color: '#0D3822' },
  darkSmallBtn: { backgroundColor: '#0D3822', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 99 },
  darkSmallText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  billerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  billerTile: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  billerTileIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F4F6F4',
    justifyContent: 'center',
    alignItems: 'center',
  },
  billerName: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  billerSub: { fontSize: 10, color: '#64748B' },
  priyoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFCCB',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#84CC16',
  },
  priyoPill: { backgroundColor: '#0D3822', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  priyoText: { fontSize: 11, fontWeight: '800', color: '#A8F53B' },
  cashOutAmountCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  amountInputRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 4 },
  takaSign: { fontSize: 28, fontWeight: '800', color: '#0F172A', marginRight: 4 },
  amountInput: { fontSize: 34, fontWeight: '800', color: '#0F172A', minWidth: 60, textAlign: 'center' },
  bottomBar: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5EAE5',
  },
  ctaBtn: { backgroundColor: '#A8F53B', borderRadius: 99, paddingVertical: 15, alignItems: 'center' },
  ctaText: { fontSize: 15, fontWeight: '800', color: '#0D3822' },
  loanLimitBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    padding: 14,
    marginTop: 14,
  },
  mutedLight: { fontSize: 11, color: 'rgba(255,255,255,0.72)' },
  loanLimitVal: { fontSize: 26, fontWeight: '800', color: '#FFFFFF', marginVertical: 2 },
  boltCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#A8F53B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  amountBigText: { fontSize: 28, fontWeight: '800', color: '#0F172A', marginTop: 4 },
  summaryBox: {
    width: '100%',
    backgroundColor: '#F4F6F4',
    borderRadius: 14,
    padding: 12,
    gap: 8,
    marginTop: 14,
  },
  summaryVal: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  tenureRow: { flexDirection: 'row', gap: 8 },
  tenureCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  tenureCardActive: { backgroundColor: '#ECFCCB', borderColor: '#84CC16', borderWidth: 1.5 },
  loanSummaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  instantCreditRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 4,
  },
});
