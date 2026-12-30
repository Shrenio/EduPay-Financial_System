import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Share,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Transaction } from '../types/wallet';
import { formatTaka } from '../utils/currency';

interface ReceiptModalProps {
  visible: boolean;
  transaction: Transaction | null;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  visible,
  transaction,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  if (!transaction) return null;

  const handleShare = async () => {
    try {
      await Share.share({
        message: `EduPay Receipt: ${transaction.title}\nAmount: ${formatTaka(
          transaction.amountPoisha
        )}\nTxn ID: ${transaction.id}\nReference: ${transaction.referenceId}`,
      });
    } catch {
      // Ignore share cancellation
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
          <View style={styles.dragHandle} />

          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Digital Receipt</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#475569" />
            </TouchableOpacity>
          </View>

          {/* Receipt Card */}
          <View style={styles.receiptCard}>
            <View style={styles.badgeRow}>
              <View style={styles.statusBadge}>
                <Ionicons name="checkmark-circle" size={14} color="#059669" />
                <Text style={styles.statusText}>VERIFIED PAYMENT</Text>
              </View>
              <Text style={styles.brandTitle}>EduPay</Text>
            </View>

            <Text style={styles.receiptAmount}>
              {formatTaka(transaction.amountPoisha)}
            </Text>
            <Text style={styles.transactionTitle}>{transaction.title}</Text>
            <Text style={styles.transactionSubtitle}>{transaction.subtitle}</Text>

            <View style={styles.divider} />

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Transaction ID</Text>
              <Text style={styles.detailValue} numberOfLines={1} ellipsizeMode="middle">
                {transaction.id}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Reference No</Text>
              <Text style={styles.detailValue} numberOfLines={1} ellipsizeMode="middle">
                {transaction.referenceId}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Date & Time</Text>
              <Text style={styles.detailValue}>{transaction.timestamp}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Payment Method</Text>
              <Text style={styles.detailValue}>EduPay Core Wallet</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Convenience Fee</Text>
              <Text style={styles.detailValue}>
                {formatTaka(transaction.feePoisha ?? 0)}
              </Text>
            </View>

            <View style={styles.securitySeal}>
              <Ionicons name="shield-checkmark" size={15} color="#0D3822" />
              <Text style={styles.sealText}>
                Secured by BrainCampus Double-Entry Ledger
              </Text>
            </View>
          </View>

          {/* Actions */}
          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.shareBtn}
              onPress={handleShare}
              activeOpacity={0.85}>
              <Ionicons name="share-social-outline" size={18} color="#0D3822" />
              <Text style={styles.shareBtnText}>Share Receipt</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={onClose}
              activeOpacity={0.8}>
              <Text style={styles.closeModalBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(13, 56, 34, 0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#F4F6F4',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  dragHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    marginBottom: 6,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#E5EAE5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  receiptCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    gap: 4,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.4,
  },
  brandTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0D3822',
  },
  receiptAmount: {
    fontSize: 32,
    fontWeight: '800',
    color: '#0D3822',
    textAlign: 'center',
    marginBottom: 4,
  },
  transactionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  transactionSubtitle: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 16,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    gap: 16,
  },
  detailLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  detailValue: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
    textAlign: 'right',
  },
  securitySeal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F6F4',
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 14,
    gap: 6,
  },
  sealText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#0D3822',
  },
  actions: {
    marginTop: 16,
    gap: 8,
  },
  shareBtn: {
    flexDirection: 'row',
    backgroundColor: '#A8F53B',
    borderRadius: 99,
    paddingVertical: 15,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  shareBtnText: {
    color: '#0D3822',
    fontSize: 15,
    fontWeight: '800',
  },
  closeModalBtn: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  closeModalBtnText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '700',
  },
});
