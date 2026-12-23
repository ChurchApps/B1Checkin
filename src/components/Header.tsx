import React from "react";
import { useTranslation } from "react-i18next";
import { Platform, Image, Pressable, StatusBar, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CachedData, screenNavigationProps } from "../helpers";
import { router, useFocusEffect, usePathname } from "expo-router";
import PinEntryModal from "./PinEntryModal";
import { useAppTheme } from "../theme";
import * as PrinterHelper from "printer-helper";

interface Props {
  navigation?: screenNavigationProps,
  logo?: boolean,
  prominentLogo?: boolean,
  title?: string,
  subtitle?: string
}

const Header = (props: Props) => {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = React.useState("");
  const [logoTapCount, setLogoTapCount] = React.useState(0);
  const logoTapTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showPinModal, setShowPinModal] = React.useState(false);
  const pendingAdminAction = React.useRef<"settings" | "printers">("settings");

  const handlePrinterTap = () => {
    if (CachedData.kioskPin) {
      pendingAdminAction.current = "printers";
      setShowPinModal(true);
    } else {
      router.navigate("/printers");
    }
  };

  const handlePinSuccess = () => {
    setShowPinModal(false);
    if (pendingAdminAction.current === "printers") {
      router.navigate("/printers");
    } else {
      router.navigate("/adminSettings");
    }
    pendingAdminAction.current = "settings";
  };

  const handleLogoTap = () => {
    if (logoTapTimeoutRef.current) clearTimeout(logoTapTimeoutRef.current);
    const newTapCount = logoTapCount + 1;
    setLogoTapCount(newTapCount);

    if (newTapCount >= 7 && CachedData.userChurch) {
      setLogoTapCount(0);
      if (CachedData.kioskPin) {
        pendingAdminAction.current = "settings";
        setShowPinModal(true);
      } else {
        router.navigate("/adminSettings");
      }
    } else {
      logoTapTimeoutRef.current = setTimeout(() => {
        setLogoTapCount(0);
      }, 2000);
    }
  };

  const path = usePathname();
  useFocusEffect(React.useCallback(() => {
    const ip = CachedData.printer?.ipAddress;
    if (Platform.OS === "web" || !ip || path !== CachedData.home) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const probe = async () => {
      try {
        const devices = await PrinterHelper.scan();
        if (active) setStatus(devices.split(",").some(d => d.split("~")[2] === ip) ? "Detected" : "Not detected");
      } catch {
        if (active) setStatus("Scan failed");
      }
      if (active) timer = setTimeout(probe, 60000);
    };
    probe();
    return () => { active = false; clearTimeout(timer); };
  }, [path]));

  const init = () => {
    try {
      PrinterHelper.checkInit(CachedData.printer?.ipAddress || "", CachedData.printer?.model || "", CachedData.printer?.brand || "");
      const subscription = PrinterHelper.addStatusListener((event) => {
        setStatus(event.status);
      });
      const error = PrinterHelper.addErrorListener(() => setStatus("Error"));
      const printed = PrinterHelper.addEventLogger(e => {
        if (e.eventType === "Print" && e.message.startsWith("Success")) setStatus("Ready");
      });
      return () => { subscription.remove(); error.remove(); printed.remove(); };
    } catch {
      // PrinterHelper not available on this platform
    }
  };

  React.useEffect(init, []);

  const getLogoUrl = () => {
    if (CachedData.churchAppearance?.logoLight) return { uri: CachedData.churchAppearance?.logoLight };
    else return require("../images/logo1.png");
  };

  const getPrinterDotColor = () => {
    const s = status.toLowerCase();
    if (s === "ready" || s === "detected") return theme.colors.success;
    if (s.indexOf("error") > -1 || s.indexOf("fail") > -1) return theme.colors.danger;
    return theme.colors.gold;
  };

  const barStyle = theme.colors.onHeader === "#FFFFFF" ? "light-content" : "dark-content";

  const pinModal = (
    <PinEntryModal
      visible={showPinModal}
      mode="verify"
      onSuccess={handlePinSuccess}
      onCancel={() => setShowPinModal(false)}
    />
  );

  const indicator = CachedData.serviceId && !props.title ? (
    <Pressable accessibilityRole="button" accessibilityLabel={t("a11y.printerStatus")} onPress={handlePrinterTap}
      style={{ position: "absolute", right: 8, bottom: 4, minHeight: 44, justifyContent: "center", alignItems: "center", paddingHorizontal: 8, borderRadius: 10, backgroundColor: theme.colors.surface }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: getPrinterDotColor() }} />
      <Text style={{ fontSize: 12, color: theme.colors.textSecondary }}>
        {Platform.OS === "web" ? t("printerStatus.web") : !CachedData.printer?.ipAddress ? t("printerStatus.none") : status === "Ready" ? t("printerStatus.lastOk") : status === "Error" ? t("printerStatus.error") : status === "Detected" ? t("printerStatus.detected") : status === "Not detected" ? t("printerStatus.notDetected") : status === "Scan failed" ? t("printerStatus.scanFailed") : t("printerStatus.configured")}
      </Text>
    </Pressable>
  ) : null;

  if (props.prominentLogo) {
    return (
      <View>
        <StatusBar backgroundColor={theme.colors.header} barStyle={barStyle} />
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
            <Image source={getLogoUrl()} style={{ width: 232, height: 40, resizeMode: "contain" }} />
          </Pressable>
          {indicator}
        </View>
        {pinModal}
      </View>
    );
  }

  return (
    <View>
      <StatusBar backgroundColor={theme.colors.surface} barStyle="dark-content" />
      <View style={{
        backgroundColor: theme.colors.surface,
        paddingTop: insets.top,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
        ...theme.elevation.e2
      }}>
        <View style={{ height: 64, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: theme.spacing.lg }}>
          <Pressable testID="header-logo" onPress={handleLogoTap} style={{ alignItems: "center", justifyContent: "center", height: 64, paddingHorizontal: theme.spacing.lg }}>
            <Image source={getLogoUrl()} style={{ width: 160, height: 36, resizeMode: "contain" }} />
          </Pressable>
          {indicator}
          {!!props.title && <Text style={{ position: "absolute", right: theme.spacing.lg, color: theme.colors.textMuted, fontSize: 15, fontFamily: theme.fonts.medium }}>{props.title}</Text>}
        </View>
      </View>
      {pinModal}
    </View>
  );
};

export default Header;
