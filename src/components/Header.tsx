import React from "react";
import { useTranslation } from "react-i18next";
import { Platform, Image, Pressable, StatusBar, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CachedData } from "../helpers";
import { scanPrinters } from "../helpers/PrinterList";
import { router, useFocusEffect, usePathname } from "expo-router";
import PinEntryModal from "./PinEntryModal";
import { useAppTheme } from "../theme";
import * as PrinterHelper from "printer-helper";

type PrinterStatus = "configured" | "detected" | "notDetected" | "scanFailed" | "lastOk" | "error";
type AdminScreen = "/adminSettings" | "/printers";

const SCAN_INTERVAL_MS = 60000;
const ADMIN_TAPS = 7;
const TAP_RESET_MS = 2000;

const Header = () => {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const [status, setStatus] = React.useState<PrinterStatus>("configured");
  const [pinFor, setPinFor] = React.useState<AdminScreen | null>(null);
  const taps = React.useRef({ count: 0, at: 0 });

  const openAdmin = (screen: AdminScreen) => {
    if (CachedData.kioskPin) setPinFor(screen);
    else router.navigate(screen);
  };

  const handlePinSuccess = () => {
    setPinFor(null);
    if (pinFor) router.navigate(pinFor);
  };

  const handleLogoTap = () => {
    const now = Date.now();
    const count = now - taps.current.at < TAP_RESET_MS ? taps.current.count + 1 : 1;
    taps.current = { count, at: now };
    if (count >= ADMIN_TAPS && CachedData.userChurch) {
      taps.current.count = 0;
      openAdmin("/adminSettings");
    }
  };

  useFocusEffect(React.useCallback(() => {
    const { ipAddress, manual } = CachedData.printer;
    // A printer entered by IP may never answer a scan, so a scan says nothing about it.
    if (Platform.OS === "web" || !ipAddress || manual || path !== CachedData.home) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const probe = async () => {
      const next: PrinterStatus = await scanPrinters().then(found => (found.some(p => p.ipAddress === ipAddress) ? "detected" : "notDetected"), () => "scanFailed");
      if (!active) return;
      setStatus(next);
      timer = setTimeout(probe, SCAN_INTERVAL_MS);
    };
    probe();
    return () => { active = false; clearTimeout(timer); };
  }, [path]));

  React.useEffect(() => {
    const { ipAddress, model, brand } = CachedData.printer;
    PrinterHelper.checkInit(ipAddress, model, brand);
    const subscriptions = [
      PrinterHelper.addStatusListener(() => setStatus("configured")),
      PrinterHelper.addErrorListener(() => setStatus("error")),
      PrinterHelper.addEventLogger(e => { if (e.eventType === "Print" && e.message.startsWith("Success")) setStatus("lastOk"); })
    ];
    return () => subscriptions.forEach(s => s.remove());
  }, []);

  const logo = CachedData.churchAppearance?.logoLight ? { uri: CachedData.churchAppearance.logoLight } : require("../images/logo1.png");
  const dotColor = status === "lastOk" || status === "detected" ? theme.colors.success : status === "error" || status === "scanFailed" ? theme.colors.danger : theme.colors.gold;
  const statusLabel = Platform.OS === "web" ? t("printerStatus.web") : !CachedData.printer.ipAddress ? t("printerStatus.none") : t(`printerStatus.${status}`);

  return (
    <View>
      <StatusBar backgroundColor={theme.colors.header} barStyle={theme.colors.onHeader === "#FFFFFF" ? "light-content" : "dark-content"} />
      <View style={{ backgroundColor: theme.colors.header, paddingTop: insets.top + theme.spacing.md, paddingBottom: theme.spacing.lg, paddingHorizontal: theme.spacing.xl, alignItems: "center" }}>
        <Pressable
          testID="header-logo"
          onPress={handleLogoTap}
          style={{
            backgroundColor: theme.colors.surface,
            borderRadius: theme.radius.md + 2,
            height: 56,
            width: "100%",
            maxWidth: 280,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: theme.spacing.xl,
            ...theme.elevation.e1
          }}>
          <Image source={logo} style={{ width: 232, height: 40, resizeMode: "contain" }} />
        </Pressable>
        {!!CachedData.serviceId && (
          <Pressable accessibilityRole="button" accessibilityLabel={t("a11y.printerStatus")} onPress={() => openAdmin("/printers")}
            style={{ position: "absolute", right: 8, bottom: 4, minHeight: 44, justifyContent: "center", alignItems: "center", paddingHorizontal: 8, borderRadius: 10, backgroundColor: theme.colors.surface }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dotColor }} />
            <Text style={{ fontSize: 12, fontFamily: theme.fonts.regular, color: theme.colors.textSecondary }}>{statusLabel}</Text>
          </Pressable>
        )}
      </View>
      <PinEntryModal visible={!!pinFor} mode="verify" onSuccess={handlePinSuccess} onCancel={() => setPinFor(null)} />
    </View>
  );
};

export default Header;
