import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { ReceiptModal } from '../components/ReceiptModal';
import { fetchWalletData } from '../services/walletService';
import { Transaction } from '../types/wallet';
import { formatTaka } from '../utils/currency';

type InboxFilter = 'ALL' | 'OFFERS' | 'RECEIPTS';

interface InboxItem {
  id: string;
  category: 'OFFER' | 'RECEIPT' | 'REMINDER';
  title: string;
  body: string;
  amountText?: string;
  amountPositive?: boolean;
  meta: string;
  badgeText?: string;
  txn?: Transaction;
}

const STATIC_OFFER: InboxItem = {
  id: 'offer-cashback',
  category: 'OFFER',
  title: '20% Cashback Unlocked',
  body: 'Scan BanglaQR at Campus Canteen for up to ৳150 instant cashback.',
  meta: 'Active Offer',
  badgeText: 'Cashback',
};

export default function InboxScreen() {
  const [filter, setFilter] = useState<InboxFilter>('ALL');
  const [selectedTxn, setSelectedTxn] = useState<Transaction | null>(null);
  const [items, setItems] = useState<InboxItem[]>([STATIC_OFFER]);

  useFocusEffect(
    useCallback(() => {
      fetchWalletData().then((data) => {
        const next: InboxItem[] = [STATIC_OFFER];

        if (data.dueAmountMinor > 0) {
          next.push({
            id: 'fee-reminder',
            category: 'REMINDER',
            title: 'Dhaka City Model School Fee Due',
            body: `Pending installment • ${formatTaka(data.dueAmountMinor)}`,
            meta: 'Due Soon',
            badgeText: 'Due',
          });
        }

        data.transactions.forEach((t) => {
          const isCredit = t.type === 'ADD_MONEY';
          next.push({
            id: `rcpt-${t.id}`,
            category: 'RECEIPT',
            title: t.title,
            body: `Ref: ${t.referenceId}`,
            amountText: `${isCredit ? '+' : '-'}${formatTaka(t.amountPoisha)}`,
            amountPositive: isCredit,
            meta: t.timestamp,
            txn: t,
          });
        });

        setItems(next);
      });
    }, [])
  );

  const visibleItems = items.filter((item) => {
    if (filter === 'ALL') return true;
    if (filter === 'OFFERS') return item.category === 'OFFER';
    return item.category === 'RECEIPT';
  });

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Dark Forest Green Curved Header */}
      <SafeAreaView edges={['top']} style={styles.headerContainer}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.headerTitle}>Inbox</Text>
            <Text style={styles.headerSub}>Offers, cashback alerts & e-receipts</Text>
          </View>
          <View style={styles.newBadge}>
            <Text style={styles.newBadgeText}>{items.length} Items</Text>
          </View>
        </View>

        <View style={styles.filterRow}>
          {[
            { key: 'ALL', label: 'All' },
            { key: 'OFFERS', label: 'Offers' },
            { key: 'RECEIPTS', label: 'Receipts' },
          ].map((tab) => {
            const active = filter === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setFilter(tab.key as InboxFilter)}
                activeOpacity={0.8}>
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}>
        {visibleItems.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.cardRow}>
              <View
                style={[
                  styles.iconCircle,
                  item.category === 'OFFER'
                    ? { backgroundColor: '#ECFDF5' }
                    : item.category === 'REMINDER'
                    ? { backgroundColor: '#FEF3C7' }
                    : { backgroundColor: '#0D3822' },
                ]}>
                <Ionicons
                  name={
                    item.category === 'OFFER'
                      ? 'pricetag-outline'
                      : item.category === 'REMINDER'
                      ? 'school-outline'
                      : 'receipt-outline'
                  }
                  size={18}
                  color={
                    item.category === 'OFFER'
                      ? '#059669'
                      : item.category === 'REMINDER'
                      ? '#D97706'
                      : '#A8F53B'
                  }
                />
              </View>

              <View style={styles.cardBody}>
                <View style={styles.cardTitleRow}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  {item.badgeText && (
                    <View
                      style={[
                        styles.tagPill,
                        item.category === 'REMINDER' && { backgroundColor: '#FEF3C7' },
                      ]}>
                      <Text
                        style={[
                          styles.tagText,
                          item.category === 'REMINDER' && { color: '#B45309' },
                        ]}>
                        {item.badgeText}
                      </Text>
                    </View>
                  )}
                  {item.amountText && (
                    <Text
                      style={[
                        styles.amountText,
                        item.amountPositive ? { color: '#059669' } : { color: '#0F172A' },
                      ]}>
                      {item.amountText}
                    </Text>
                  )}
                </View>

                <Text style={styles.cardDesc}>{item.body}</Text>

                <View style={styles.cardFooter}>
                  <Text style={styles.metaText}>{item.meta}</Text>
                  {item.txn && (
                    <TouchableOpacity onPress={() => setSelectedTxn(item.txn!)}>
                      <Text style={styles.receiptLink}>View Receipt</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          </View>
        ))}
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
    marginBottom: 16,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  headerSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 2,
  },
  newBadge: {
    backgroundColor: '#A8F53B',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
  },
  newBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0D3822',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  filterPillActive: {
    backgroundColor: '#A8F53B',
  },
  filterText: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.85)',
  },
  filterTextActive: {
    color: '#0D3822',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  cardRow: {
    flexDirection: 'row',
    gap: 12,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  cardBody: {
    flex: 1,
  },
  cardTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  tagPill: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#059669',
  },
  amountText: {
    fontSize: 14,
    fontWeight: '800',
  },
  cardDesc: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 17,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  metaText: {
    fontSize: 11,
    color: '#94A3B8',
  },
  receiptLink: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0D3822',
  },
});
