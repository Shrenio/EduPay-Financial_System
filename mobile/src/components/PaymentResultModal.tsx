import React, { useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TransactionStatus } from '../types/wallet';
import { formatTaka } from '../utils/currency';

interface PaymentResultModalProps {
  visible: boolean;
  status: TransactionStatus;
  amountPoisha: number;
  recipientName: string;
  transactionId?: string;
  feePoisha?: number;
  errorMessage?: string;
  onClose: () => void;
  onViewReceipt?: () => void;
  onRetry?: () => void;
}

export const PaymentResultModal: React.FC<PaymentResultModalProps> = ({
  visible,
  status,
  amountPoisha,
  recipientName,
  transactionId,
  feePoisha = 0,
  errorMessage,
  onClose,
  onViewReceipt,
  onRetry,
}) => {
  const isSuccess = status === 'SUCCESS';
  const isPending = status === 'PENDING';
  const isFailed = status === 'FAILED';

  // Animation values
  const scaleAnim = useRef(new Animated.Value(0.3)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    if (visible) {
      scaleAnim.setValue(0.3);
      fadeAnim.setValue(0);
      slideAnim.setValue(30);

      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 6,
          tension: 50,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          friction: 6,
          tension: 50,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.overlay}>
        <Animated.View
          style={[
            styles.card,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }, { scale: scaleAnim }],
            },
          ]}>
          {/* Status Animated Icon Circle */}
          <Animated.View
            style={[
              styles.iconCircle,
              isSuccess
                ? styles.bgSuccess
                : isPending
                ? styles.bgPending
                : styles.bgFailed,
              { transform: [{ scale: scaleAnim }] },
            ]}>
            <Ionicons
              name={
                isSuccess
                  ? 'checkmark-outline'
                  : isPending
                  ? 'time-outline'
                  : 'alert-circle-outline'
              }
              size={38}
              color={
                isSuccess
                  ? '#059669'
                  : isPending
                  ? '#D97706'
                  : '#DC2626'
              }
            />
          </Animated.View>

          {/* Status Title & Message */}
          <Text style={styles.title}>
            {isSuccess
              ? 'Payment Successful!'
              : isPending
              ? 'Payment Pending'
              : 'Payment Failed'}
          </Text>

          <Text style={styles.message}>
            {isSuccess
              ? `You have successfully paid ${recipientName}.`
              : isPending
              ? 'Bank/MFS network is processing your request. Please wait a moment.'
              : 'Transaction could not be completed. Your account has not been charged.'}
          </Text>

          {/* Amount Box */}
          <View style={[styles.amountBox, isFailed && styles.amountBoxFailed]}>
            <Text style={styles.amountLabel}>
              {isSuccess ? 'Total Amount Paid' : 'Attempted Amount'}
            </Text>
            <Text
              style={[
                styles.amountValue,
                isFailed && styles.amountValueFailed,
              ]}>
              {formatTaka(amountPoisha)}
            </Text>
            {feePoisha > 0 && isSuccess && (
              <Text style={styles.feeText}>
                Includes Fee: {formatTaka(feePoisha)}
              </Text>
            )}
          </View>

          {/* Transaction Metadata */}
          <View style={styles.metadataContainer}>
            {isSuccess && transactionId && (
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Transaction ID</Text>
                <Text style={styles.metaValue}>{transactionId}</Text>
              </View>
            )}

            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>
                {isSuccess ? 'Paid To' : 'Payee'}
              </Text>
              <Text style={styles.metaValue} numberOfLines={1}>
                {recipientName}
              </Text>
            </View>

            {isFailed && errorMessage && (
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Failure Reason</Text>
                <Text style={styles.metaErrorText} numberOfLines={2}>
                  {errorMessage}
                </Text>
              </View>
            )}

            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Time</Text>
              <Text style={styles.metaValue}>Just now</Text>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.buttonContainer}>
            {isFailed && onRetry && (
              <TouchableOpacity
                style={styles.retryBtn}
                onPress={onRetry}
                activeOpacity={0.8}>
                <Ionicons name="refresh-outline" size={18} color="#FFFFFF" />
                <Text style={styles.retryBtnText}>Try Again</Text>
              </TouchableOpacity>
            )}

            {isSuccess && onViewReceipt && (
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={onViewReceipt}
                activeOpacity={0.8}>
                <Ionicons name="receipt-outline" size={18} color="#064E3B" />
                <Text style={styles.secondaryBtnText}>View Receipt</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[
                isFailed && onRetry ? styles.secondaryBtn : styles.primaryBtn,
                isPending && { backgroundColor: '#D97706' },
              ]}
              onPress={onClose}
              activeOpacity={0.8}>
              <Text
                style={
                  isFailed && onRetry
                    ? styles.secondaryBtnText
                    : styles.primaryBtnText
                }>
                {isSuccess ? 'Done' : 'Back to Home'}
              </Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
    elevation: 12,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  bgSuccess: {
    backgroundColor: '#ECFDF5',
  },
  bgPending: {
    backgroundColor: '#FEF3C7',
  },
  bgFailed: {
    backgroundColor: '#FEF2F2',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  message: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 8,
    marginBottom: 18,
  },
  amountBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: 'center',
    width: '100%',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  amountBoxFailed: {
    backgroundColor: '#FFF5F5',
    borderColor: '#FED7D7',
  },
  amountLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  amountValue: {
    fontSize: 26,
    fontWeight: '800',
    color: '#064E3B',
    marginTop: 4,
    letterSpacing: -0.5,
  },
  amountValueFailed: {
    color: '#0F172A',
  },
  feeText: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  metadataContainer: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    gap: 8,
    marginBottom: 20,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  metaLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  metaValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
    maxWidth: '65%',
    textAlign: 'right',
  },
  metaErrorText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
    maxWidth: '65%',
    textAlign: 'right',
  },
  buttonContainer: {
    width: '100%',
    gap: 10,
  },
  primaryBtn: {
    backgroundColor: '#064E3B',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    width: '100%',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  retryBtn: {
    backgroundColor: '#064E3B',
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    gap: 8,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  secondaryBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 14,
    paddingVertical: 13,
    width: '100%',
    gap: 6,
  },
  secondaryBtnText: {
    color: '#0F172A',
    fontWeight: '600',
    fontSize: 14,
  },
});
