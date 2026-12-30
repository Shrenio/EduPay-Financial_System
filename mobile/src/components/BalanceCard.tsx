import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  LayoutAnimation,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatTaka } from '../utils/currency';

interface BalanceCardProps {
  userName: string;
  availableBalancePoisha: number;
  onHoldBalancePoisha?: number;
  onPayFeesPress: () => void;
  onSendPress: () => void;
  onAddMoneyPress: () => void;
}

export const BalanceCard: React.FC<BalanceCardProps> = ({
  userName,
  availableBalancePoisha,
  onHoldBalancePoisha = 0,
  onPayFeesPress,
  onSendPress,
  onAddMoneyPress,
}) => {
  const [isVisible, setIsVisible] = useState(true);

  const toggleVisibility = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setIsVisible(!isVisible);
  };

  return (
    <View style={styles.container}>
      {/* Payora Emerald Balance Card */}
      <View style={styles.card}>
        <View style={styles.balanceInfo}>
          <Text style={styles.balanceLabel}>Total Balance</Text>
          <TouchableOpacity
            style={styles.amountRow}
            onPress={toggleVisibility}
            activeOpacity={0.8}>
            <Text style={styles.balanceAmount}>
              {isVisible ? formatTaka(availableBalancePoisha) : '৳ ••••••••'}
            </Text>
            <Ionicons
              name={isVisible ? 'eye-outline' : 'eye-off-outline'}
              size={18}
              color="rgba(255, 255, 255, 0.75)"
              style={styles.eyeIcon}
            />
          </TouchableOpacity>
          {onHoldBalancePoisha > 0 && isVisible && (
            <Text style={styles.onHoldText}>
              On hold: {formatTaka(onHoldBalancePoisha)}
            </Text>
          )}
        </View>

        {/* Payora Mint Circular Plus Button */}
        <TouchableOpacity
          style={styles.addCircleBtn}
          onPress={onAddMoneyPress}
          activeOpacity={0.8}
          accessibilityLabel="Add Money">
          <Ionicons name="add" size={24} color="#0D5C3A" />
        </TouchableOpacity>
      </View>

      {/* Payora 4 Action Circles Card */}
      <View style={styles.actionsCard}>
        {/* Send */}
        <TouchableOpacity
          style={styles.actionCol}
          onPress={onSendPress}
          activeOpacity={0.7}>
          <View style={styles.actionCircle}>
            <Ionicons name="paper-plane" size={20} color="#0D5C3A" />
          </View>
          <Text style={styles.actionLabel}>Send</Text>
        </TouchableOpacity>

        {/* Top Up */}
        <TouchableOpacity
          style={styles.actionCol}
          onPress={onAddMoneyPress}
          activeOpacity={0.7}>
          <View style={styles.actionCircle}>
            <Ionicons name="add-circle-outline" size={22} color="#0D5C3A" />
          </View>
          <Text style={styles.actionLabel}>Top Up</Text>
        </TouchableOpacity>

        {/* Pay Bills / Fees */}
        <TouchableOpacity
          style={styles.actionCol}
          onPress={onPayFeesPress}
          activeOpacity={0.7}>
          <View style={styles.actionCircle}>
            <Ionicons name="receipt-outline" size={20} color="#0D5C3A" />
          </View>
          <Text style={styles.actionLabel}>Pay Bills</Text>
        </TouchableOpacity>

        {/* More */}
        <TouchableOpacity
          style={styles.actionCol}
          onPress={onPayFeesPress}
          activeOpacity={0.7}>
          <View style={styles.actionCircle}>
            <Ionicons name="ellipsis-horizontal" size={20} color="#0D5C3A" />
          </View>
          <Text style={styles.actionLabel}>More</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E6ECE8',
    shadowColor: '#0D5C3A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 3,
    overflow: 'hidden',
  },
  card: {
    backgroundColor: '#0D5C3A', // Payora Signature Deep Emerald
    paddingHorizontal: 20,
    paddingVertical: 22,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceInfo: {
    flex: 1,
  },
  balanceLabel: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.75)',
    fontWeight: '500',
    marginBottom: 4,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  balanceAmount: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  eyeIcon: {
    marginTop: 2,
  },
  onHoldText: {
    fontSize: 11,
    color: '#FEF08A',
    marginTop: 4,
    fontWeight: '500',
  },
  addCircleBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#86EFAC', // Payora Soft Mint Circular Plus
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  actionsCard: {
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 18,
    paddingHorizontal: 14,
  },
  actionCol: {
    alignItems: 'center',
    flex: 1,
  },
  actionCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#E8F5EE', // Payora Soft Pastel Mint
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
});


