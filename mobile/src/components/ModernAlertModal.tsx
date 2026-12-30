import React, { useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export interface ModernAlertConfig {
  visible: boolean;
  type?: 'danger' | 'info' | 'warning' | 'success';
  title: string;
  message: string;
  icon?: keyof typeof Ionicons.glyphMap;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}

interface ModernAlertModalProps extends ModernAlertConfig {
  onClose: () => void;
}

export const ModernAlertModal: React.FC<ModernAlertModalProps> = ({
  visible,
  type = 'info',
  title,
  message,
  icon,
  confirmText = 'OK',
  cancelText,
  onConfirm,
  onCancel,
  onClose,
}) => {
  const scaleAnim = useRef(new Animated.Value(0.85)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      scaleAnim.setValue(0.85);
      fadeAnim.setValue(0);
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 6,
          tension: 60,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  if (!visible) return null;

  // Icon and color mapping based on alert type
  const themeConfig = {
    danger: {
      defaultIcon: 'log-out-outline' as const,
      iconColor: '#E11D48',
      badgeBg: '#FFE4E6',
      primaryBtnBg: '#E11D48',
      primaryBtnText: '#FFFFFF',
    },
    warning: {
      defaultIcon: 'alert-circle-outline' as const,
      iconColor: '#D97706',
      badgeBg: '#FEF3C7',
      primaryBtnBg: '#D97706',
      primaryBtnText: '#FFFFFF',
    },
    info: {
      defaultIcon: 'information-circle-outline' as const,
      iconColor: '#064E3B',
      badgeBg: '#ECFDF5',
      primaryBtnBg: '#064E3B',
      primaryBtnText: '#FFFFFF',
    },
    success: {
      defaultIcon: 'checkmark-circle-outline' as const,
      iconColor: '#059669',
      badgeBg: '#D1FAE5',
      primaryBtnBg: '#059669',
      primaryBtnText: '#FFFFFF',
    },
  }[type];

  const activeIcon = icon || themeConfig.defaultIcon;
  const isTwoButton = Boolean(cancelText);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Animated.View
          style={[
            styles.card,
            {
              opacity: fadeAnim,
              transform: [{ scale: scaleAnim }],
            },
          ]}>
          {/* Top Decorative Icon Badge */}
          <View style={[styles.iconBadge, { backgroundColor: themeConfig.badgeBg }]}>
            <Ionicons name={activeIcon} size={32} color={themeConfig.iconColor} />
          </View>

          {/* Title & Message */}
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>

          {/* Action Buttons */}
          <View style={[styles.actionsRow, !isTwoButton && styles.actionsSingle]}>
            {isTwoButton && (
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  if (onCancel) onCancel();
                  onClose();
                }}
                activeOpacity={0.7}>
                <Text style={styles.cancelBtnText}>{cancelText}</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[
                styles.confirmBtn,
                { backgroundColor: themeConfig.primaryBtnBg },
                !isTwoButton && styles.confirmBtnFull,
              ]}
              onPress={() => {
                if (onConfirm) onConfirm();
                onClose();
              }}
              activeOpacity={0.85}>
              <Text style={[styles.confirmBtnText, { color: themeConfig.primaryBtnText }]}>
                {confirmText}
              </Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const { width } = Dimensions.get('window');

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: Math.min(width - 48, 330),
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingTop: 28,
    paddingBottom: 22,
    paddingHorizontal: 22,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 16,
  },
  iconBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  message: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 24,
    paddingHorizontal: 6,
  },
  actionsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 12,
  },
  actionsSingle: {
    justifyContent: 'center',
  },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#475569',
  },
  confirmBtn: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  confirmBtnFull: {
    flex: 1,
  },
  confirmBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
