import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SchoolInvoice } from '../types/wallet';
import { formatTaka } from '../utils/currency';

interface SchoolFeeBannerProps {
  invoice: SchoolInvoice;
  onPayPress: (invoice: SchoolInvoice) => void;
}

export const SchoolFeeBanner: React.FC<SchoolFeeBannerProps> = ({
  invoice,
  onPayPress,
}) => {
  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.tagBadge}>
          <Ionicons name="school" size={13} color="#064E3B" />
          <Text style={styles.tagText}>School Fee Due</Text>
        </View>
        <Text style={styles.dueDateText}>Due: {invoice.dueDate}</Text>
      </View>

      <Text style={styles.schoolName}>{invoice.schoolName}</Text>
      <Text style={styles.detailsText}>
        {invoice.studentName} • {invoice.grade}
      </Text>
      <Text style={styles.feeTypeText}>
        {invoice.feeType} ({invoice.month})
      </Text>

      <View style={styles.footerRow}>
        <View>
          <Text style={styles.amountLabel}>Total Payable</Text>
          <Text style={styles.amountText}>{formatTaka(invoice.amountPoisha)}</Text>
        </View>
        <TouchableOpacity
          style={styles.payBtn}
          onPress={() => onPayPress(invoice)}
          activeOpacity={0.8}>
          <Text style={styles.payBtnText}>Pay Now</Text>
          <Ionicons name="arrow-forward" size={15} color="#FFFFFF" style={{ marginLeft: 4 }} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8E2',
    shadowColor: '#064E3B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  tagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.25)',
  },
  tagText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#064E3B',
    marginLeft: 4,
  },
  dueDateText: {
    fontSize: 11,
    color: '#E03131',
    fontWeight: '600',
  },
  schoolName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  detailsText: {
    fontSize: 12,
    color: '#526058',
    marginTop: 2,
  },
  feeTypeText: {
    fontSize: 13,
    color: '#1E293B',
    fontWeight: '600',
    marginTop: 4,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F0F4F0',
  },
  amountLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  amountText: {
    fontSize: 19,
    fontWeight: '800',
    color: '#064E3B',
  },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#064E3B',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    shadowColor: '#064E3B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  payBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
});
