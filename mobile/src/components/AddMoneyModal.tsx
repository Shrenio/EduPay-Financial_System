import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

interface AddMoneyModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: (amountPoisha: number, source: string) => void;
}

type SourceTab = 'BANK' | 'CARD';

const SOURCES = [
  {
    id: 'city_bank',
    tab: 'BANK' as SourceTab,
    title: 'City Bank PLC',
    subtitle: 'A/C •••• 4821 • Instant NPSB',
    icon: 'business-outline' as const,
  },
  {
    id: 'brac_visa',
    tab: 'CARD' as SourceTab,
    title: 'BRAC Bank Visa',
    subtitle: 'Card •••• 9104 • Debit',
    icon: 'card-outline' as const,
  },
  {
    id: 'bkash_mfs',
    tab: 'BANK' as SourceTab,
    title: 'bKash / Nagad',
    subtitle: 'Instant MFS Transfer',
    icon: 'phone-portrait-outline' as const,
  },
];

export function AddMoneyModal({ visible, onClose, onSuccess }: AddMoneyModalProps) {
  const [sourceTab, setSourceTab] = useState<SourceTab>('BANK');
  const [selectedSource, setSelectedSource] = useState(SOURCES[0]);
  const [amountInput, setAmountInput] = useState('5000');
  const [isProcessing, setIsProcessing] = useState(false);

  const chips = ['1000', '2500', '5000', '10000'];

  const handleAdd = () => {
    const val = parseFloat(amountInput) || 0;
    if (val <= 0 || isProcessing) return;

    setIsProcessing(true);
    setTimeout(() => {
      setIsProcessing(false);
      onSuccess(Math.round(val * 100), selectedSource.title);
      onClose();
    }, 450);
  };

  const parsedAmount = Number(amountInput || 0);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        {/* Dark Forest Green Curved Header */}
        <SafeAreaView edges={['top']} style={styles.darkHeader}>
          <View style={styles.headerTopRow}>
            <TouchableOpacity style={styles.backBtn} onPress={onClose}>
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Add Money</Text>
            <View style={styles.feePill}>
              <Text style={styles.feePillText}>৳0 Fee</Text>
            </View>
          </View>

          <View style={styles.tabRow}>
            {[
              { key: 'BANK', label: 'Bank (NPSB)' },
              { key: 'CARD', label: 'Card to Wallet' },
            ].map((t) => {
              const active = sourceTab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  style={[styles.tabPill, active && styles.tabPillActive]}
                  onPress={() => {
                    setSourceTab(t.key as SourceTab);
                    const match = SOURCES.find((s) => s.tab === t.key);
                    if (match) setSelectedSource(match);
                  }}>
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </SafeAreaView>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Select Source</Text>
            <Text style={styles.linkText}>+ Link Bank</Text>
          </View>

          {SOURCES.map((src) => {
            const active = selectedSource.id === src.id;
            return (
              <TouchableOpacity
                key={src.id}
                style={[styles.sourceCard, active && styles.sourceCardActive]}
                onPress={() => setSelectedSource(src)}
                activeOpacity={0.8}>
                <View style={[styles.sourceIcon, active && styles.sourceIconActive]}>
                  <Ionicons
                    name={src.icon}
                    size={18}
                    color={active ? '#A8F53B' : '#0D3822'}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sourceTitle}>{src.title}</Text>
                  <Text style={styles.sourceSub}>{src.subtitle}</Text>
                </View>
                <Ionicons
                  name={active ? 'checkmark-circle' : 'ellipse-outline'}
                  size={20}
                  color={active ? '#0D3822' : '#94A3B8'}
                />
              </TouchableOpacity>
            );
          })}

          {/* Amount Box */}
          <View style={styles.amountCard}>
            <Text style={styles.amountLabel}>Amount to Add</Text>
            <View style={styles.amountInputRow}>
              <Text style={styles.takaSign}>৳</Text>
              <TextInput
                style={styles.amountInput}
                value={amountInput}
                onChangeText={(t) => setAmountInput(t.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor="#94A3B8"
              />
            </View>
            <Text style={styles.instantText}>Instant credit to EduPay Wallet</Text>

            <View style={styles.chipsRow}>
              {chips.map((c) => {
                const active = amountInput === c;
                return (
                  <TouchableOpacity
                    key={c}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setAmountInput(c)}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      ৳{Number(c).toLocaleString('en-US')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </ScrollView>

        {/* Bottom Lime CTA */}
        <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
          <TouchableOpacity
            style={[styles.ctaBtn, parsedAmount <= 0 && { opacity: 0.5 }]}
            onPress={handleAdd}
            disabled={parsedAmount <= 0 || isProcessing}
            activeOpacity={0.85}>
            <Text style={styles.ctaText}>
              {isProcessing
                ? 'Processing...'
                : `Add ৳${parsedAmount.toLocaleString('en-US')} Now →`}
            </Text>
          </TouchableOpacity>
        </SafeAreaView>
      </View>
    </Modal>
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
    paddingBottom: 16,
    paddingTop: 8,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  backBtn: {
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
  feePill: {
    backgroundColor: '#D9F99D',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
  },
  feePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0D3822',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 99,
    padding: 3,
  },
  tabPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 99,
    alignItems: 'center',
  },
  tabPillActive: {
    backgroundColor: '#A8F53B',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.8)',
  },
  tabTextActive: {
    color: '#0D3822',
  },
  scrollContent: {
    padding: 16,
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  linkText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0D3822',
  },
  sourceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  sourceCardActive: {
    backgroundColor: '#ECFCCB',
    borderColor: '#84CC16',
    borderWidth: 1.5,
  },
  sourceIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F4F6F4',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sourceIconActive: {
    backgroundColor: '#0D3822',
  },
  sourceTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  sourceSub: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  amountCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5EAE5',
    marginTop: 6,
  },
  amountLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
  },
  takaSign: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0F172A',
    marginRight: 4,
  },
  amountInput: {
    fontSize: 34,
    fontWeight: '800',
    color: '#0F172A',
    minWidth: 60,
    textAlign: 'center',
  },
  instantText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
    marginBottom: 14,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    backgroundColor: '#F4F6F4',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#E5EAE5',
  },
  chipActive: {
    backgroundColor: '#ECFCCB',
    borderColor: '#84CC16',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  chipTextActive: {
    color: '#0D3822',
  },
  bottomBar: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5EAE5',
  },
  ctaBtn: {
    backgroundColor: '#A8F53B',
    borderRadius: 99,
    paddingVertical: 15,
    alignItems: 'center',
  },
  ctaText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0D3822',
  },
});
