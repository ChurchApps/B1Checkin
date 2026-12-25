import { recordActivity } from "../../hooks/usePrivacyTimer";
import React from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useAppTheme } from "../../theme";

interface Props {
  visible: boolean;
  onClose?: () => void;
  dismissible?: boolean;
  maxWidth?: number;
  children: React.ReactNode;
}

export const Sheet: React.FC<Props> = ({ visible, onClose, dismissible = true, maxWidth = 440, children }) => {
  const theme = useAppTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={() => dismissible && onClose?.()}>
      <KeyboardAvoidingView onTouchStart={recordActivity} behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Pressable
          style={{ flex: 1, backgroundColor: theme.colors.overlay, alignItems: "center", justifyContent: "center", padding: theme.spacing.xl }}
          onPress={() => dismissible && onClose?.()}>
          <Animated.View entering={FadeInDown.duration(220)} style={{ width: "100%", maxWidth, maxHeight: "100%" }}>
            <Pressable onPress={() => {}} style={{ flexShrink: 1, backgroundColor: theme.colors.surface, borderRadius: theme.radius.xl, ...theme.elevation.e3 }}>
              {/* Taller than the room above the keyboard: scroll, so the buttons at the end stay reachable. */}
              <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ padding: theme.spacing.xl }}>
                {children}
              </ScrollView>
            </Pressable>
          </Animated.View>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
};
