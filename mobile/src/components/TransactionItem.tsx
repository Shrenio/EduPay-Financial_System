import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Transaction } from '../types/wallet';
import { formatTaka } from '../utils/currency';

interface TransactionItemProps {
  transaction: Transaction;
  onPress: (transaction: Transaction) => void;
}

export const TransactionItem: React.FC<TransactionItemProps> = ({
  transaction,
  onPress,
}) => {
  // Payora-style solid colored square badges
  const getBadgeConfig = () => {
    switch (transaction.type) {
      case 'SCHOOL_FEE':
        return { name: 'school' as const, bg: '#0D5C3A', label: 'EduPay' };
      case 'ADD_MONEY':
        return { name: 'wallet' as const, bg: '#06B6D4', label: 'Top Up' };
      case 'MERCHANT_PAY':
        return { name: 'cart' as const, bg: '#22C55E', label: 'Store' };
      case 'RECEIVE_MONEY':
        return { name: 'arrow-down' as const, bg: '#10B981', label: 'Receive' };
      case 'SEND_MONEY':
      default:
        return { name: 'business' as const, bg: '#2563EB', label: 'Bank' };
    }
  };

  const isIncome =
    transaction.type === 'ADD_MONEY' || transaction.type === 'RECEIVE_MONEY';
  const badgeConfig = getBadgeConfig();

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={() => onPress(transaction)}
      activeOpacity={0.7}>
      {/* Payora Square Brand Badge */}
      <View style={[styles.badgeBox, { backgroundColor: badgeConfig.bg }]}>
        <Ionicons name={badgeConfig.name} size={20} color="#FFFFFF" />
      </View>

      <View style={styles.content}>
        <Text style={styles.title} numberOfLines={1}>
          {transaction.title}
        </Text>
        <Text style={styles.time}>
          {transaction.timestamp}
        </Text>
      </View>

      <View style={styles.amountContainer}>
        <Text
          style={[
            styles.amount,
            { color: isIncome ? '#10B981' : '#0F172A' },
          ]}>
          {isIncome ? '+ ' : '- '}
          {formatTaka(transaction.amountPoisha)}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  badgeBox: {
    width: 44,
    height: 44,
    borderRadius: 12, // Payora Rounded Square
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  content: {
    flex: 1,
    marginRight: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  time: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  amountContainer: {
    alignItems: 'flex-end',
  },
  amount: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
});

