import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';

import { ReceiptModal } from '../components/ReceiptModal';
import { fetchWalletData } from '../services/walletService';
import { Transaction, TransactionType } from '../types/wallet';
import { formatTaka } from '../utils/currency';

type FilterType = 'ALL' | TransactionType;

const MONTHLY_BARS = [
  { month: 'Jul', heightPct: 48, active: false },
  { month: 'Aug', heightPct: 58, active: false },
  { month: 'Sep', heightPct: 45, active: false },
  { month: 'Oct', heightPct: 68, active: false },
  { month: 'Nov', heightPct: 54, active: false },
  { month: 'Dec', heightPct: 92, active: true },
];

export default function ActivityScreen() {
  const [filter, setFilter] = useState<FilterType>('ALL');
  const [selectedTxn, setSelectedTxn] = useState<Transaction | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    const data = await fetchWalletData();
    setTransactions(data.transactions);
  };

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const totalCashInPoisha = transactions
    .filter((t) => t.type === 'ADD_MONEY')
    .reduce((acc, t) => acc + t.amountPoisha, 0);

  const totalSpentPoisha = transactions
    .filter((t) => t.type !== 'ADD_MONEY')
    .reduce((acc, t) => acc + t.amountPoisha, 0);

  const filteredTransactions = transactions.filter(
    (txn) => filter === 'ALL' || txn.type === filter
  );

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Dark Forest Green Curved Analytics Header */}
      <SafeAreaView edges={['top']} style={styles.headerContainer}>
        <View style={styles.headerTop}>
          <Text style={styles.headerTitle}>Activity</Text>
          <View style={styles.monthBadge}>
            <Text style={styles.monthBadgeText}>December 2026</Text>
          </View>
        </View>

        {/* Cash In vs Spent Summary Cards */}
        <View style={styles.summaryRow}>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>Total Cash In</Text>
            <Text style={styles.summaryIn}>+{formatTaka(totalCashInPoisha)}</Text>
          </View>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>Total Spent</Text>
            <Text style={styles.summaryOut}>-{formatTaka(totalSpentPoisha)}</Text>
          </View>
        </View>

        {/* 6-Month Bar Chart */}
        <View style={styles.chartRow}>
          {MONTHLY_BARS.map((bar) => (
            <View key={bar.month} style={styles.barCol}>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    { height: `${bar.heightPct}%` },
                    bar.active && styles.barFillActive,
                  ]}
                />
              </View>
              <Text style={[styles.barLabel, bar.active && styles.barLabelActive]}>
                {bar.month}
              </Text>
            </View>
          ))}
        </View>
      </SafeAreaView>

      {/* Filter Pills */}
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}>
          {[
            { key: 'ALL', label: 'All' },
            { key: 'ADD_MONEY', label: 'Cash In' },
            { key: 'SEND_MONEY', label: 'Cash Out' },
            { key: 'SCHOOL_FEE', label: 'Bills & QR' },
          ].map((item) => {
            const active = filter === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setFilter(item.key as FilterType)}
                activeOpacity={0.8}>
                <Text
                  style={[
                    styles.filterChipText,
                    active && styles.filterChipTextActive,
                  ]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Statements Card List */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#0D3822']}
            tintColor="#0D3822"
          />
        }>
        <Text style={styles.sectionLabel}>Statements</Text>
        <View style={styles.statementsCard}>
          {filteredTransactions.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="receipt-outline" size={40} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>No transactions found</Text>
            </View>
          ) : (
            filteredTransactions.map((txn, idx) => {
              const isCredit = txn.type === 'ADD_MONEY';
              return (
                <TouchableOpacity
                  key={txn.id}
                  style={[
                    styles.stmtRow,
                    idx < filteredTransactions.length - 1 && styles.stmtDivider,
                  ]}
                  onPress={() => setSelectedTxn(txn)}
                  activeOpacity={0.7}>
                  <View style={styles.stmtIcon}>
                    <Ionicons
                      name={
                        txn.type === 'ADD_MONEY'
                          ? 'business-outline'
                          : txn.type === 'SCHOOL_FEE'
                          ? 'school-outline'
                          : txn.type === 'MERCHANT_PAY'
                          ? 'qr-code-outline'
                          : 'paper-plane-outline'
                      }
                      size={18}
                      color="#0D3822"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stmtTitle} numberOfLines={1}>
                      {txn.title}
                    </Text>
                    <Text style={styles.stmtSub} numberOfLines={1}>
                      {txn.timestamp} • {txn.subtitle}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.stmtAmount,
                      isCredit ? { color: '#059669' } : { color: '#0F172A' },
                    ]}>
                    {isCredit ? '+' : '-'}
                    {formatTaka(txn.amountPoisha)}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>

      <ReceiptModal
        visible={!!selectedTxn}
        transaction={selectedTxn}
        onClose={() => setSelectedTxn(null)}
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
    paddingBottom: 18,
    paddingTop: 8,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  monthBadge: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
  },
  monthBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#E2E8F0',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  summaryBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 12,
  },
  summaryLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.7)',
    fontWeight: '600',
  },
  summaryIn: {
    fontSize: 18,
    fontWeight: '800',
    color: '#A8F53B',
    marginTop: 4,
  },
  summaryOut: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 4,
  },
  chartRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 76,
    paddingHorizontal: 4,
  },
  barCol: {
    alignItems: 'center',
    flex: 1,
  },
  barTrack: {
    width: 28,
    height: 56,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barFill: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  barFillActive: {
    backgroundColor: '#A8F53B',
  },
  barLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.6)',
    marginTop: 6,
  },
  barLabelActive: {
    color: '#A8F53B',
    fontWeight: '800',
  },
  filterScroll: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 99,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  filterChipActive: {
    backgroundColor: '#0D3822',
    borderColor: '#0D3822',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 10,
  },
  statementsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  stmtRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  stmtDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  stmtIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F1F5F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stmtTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  stmtSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  stmtAmount: {
    fontSize: 14,
    fontWeight: '800',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 8,
  },
});
