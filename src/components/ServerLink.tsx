import React from "react";
import { Pressable, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { router } from "expo-router";
import { CachedData, ServerHelper } from "../helpers";
import { useAppTheme } from "../theme";
import PinEntryModal from "./PinEntryModal";

// Quiet way to the server screen while signed out. A station that still has a PIN asks for it first.
export default function ServerLink() {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const [askPin, setAskPin] = React.useState(false);
  const open = () => router.replace("/server");
  return (
    <>
      <Pressable testID="server-link" accessibilityRole="button" onPress={() => (CachedData.kioskPin ? setAskPin(true) : open())}
        style={{ minHeight: 44, alignSelf: "center", justifyContent: "center", paddingHorizontal: theme.spacing.lg }}>
        <Text style={{ fontSize: 13, fontFamily: theme.fonts.regular, color: theme.colors.textMuted, textAlign: "center" }}>
          {t("server.title")}{ServerHelper.address ? ": " + new URL(ServerHelper.address).host : ""}
        </Text>
      </Pressable>
      <PinEntryModal visible={askPin} mode="verify" onSuccess={open} onCancel={() => setAskPin(false)} />
    </>
  );
}
