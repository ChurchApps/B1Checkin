import React from "react";
import { Platform, Pressable, Switch, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useNavigation } from "expo-router";
import { useTranslation } from "react-i18next";
import Header from "../src/components/Header";
import Subheader from "../src/components/Subheader";
import PinEntryModal from "../src/components/PinEntryModal";
import { CachedData, screenNavigationProps, SessionHelper } from "../src/helpers";
import { useAppTheme } from "../src/theme";
import { Button, IconName, ListRow, Screen, Sheet, TextField, Toast } from "../src/components/ui";
import { MaterialIcons } from "@expo/vector-icons";

interface Props { navigation: screenNavigationProps; }

const getVersion = () => {
  const pkg = require("../package.json");
  return "v" + pkg.version;
};

const AdminSettings = (props: Props) => {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const [showChangePinModal, setShowChangePinModal] = React.useState(false);
  const navigation = useNavigation();
  const [mode, setMode] = React.useState(CachedData.stationMode);
  const [camera, setCamera] = React.useState(CachedData.camera);
  const [enrollOpen, setEnrollOpen] = React.useState(false);
  const [deviceName, setDeviceName] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const modes = [
    { value: "self", title: "Self Check-in", detail: "Families check themselves in and print labels." },
    { value: "manned", title: "Assisted Check-in", detail: "Help families, manage waiting arrivals and handle pickups." },
    { value: "checkout", title: "Checkout", detail: "Verify pickups and return to the code keypad." }
  ] as const;
  const [startOnScanner, setStartOnScanner] = React.useState(CachedData.startOnScanner);
  const leave = () => {
    CachedData.clearFamily();
    const name = CachedData.serviceId ? CachedData.home.slice(1) : "services";
    navigation.reset({ index: 0, routes: [{ name: name as never }] });
  };

  const changeMode = async (next: typeof mode) => {
    if (CachedData.device || saving) return;
    setSaving(true);
    try {
      await AsyncStorage.setItem("@StationMode", next);
      CachedData.stationMode = next;
      setMode(next);
    } catch { Toast.show("Could not save station mode", "error"); } finally { setSaving(false); }
  };

  const enroll = async () => {
    if (saving || !deviceName.trim()) return;
    setSaving(true);
    setFailed(false);
    try {
      await SessionHelper.enroll(deviceName.trim());
      setEnrollOpen(false);
      leave();
    } catch { setFailed(true); } finally { setSaving(false); }
  };

  const toggleStartOnScanner = (value: boolean) => {
    setStartOnScanner(value);
    CachedData.startOnScanner = value;
    AsyncStorage.setItem("@StartOnScanner", value ? "true" : "false").catch(() => {});
  };

  const [confirmLogout, setConfirmLogout] = React.useState(false);
  const [loggingOut, setLoggingOut] = React.useState(false);
  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await SessionHelper.clear();
      await AsyncStorage.multiRemove(["@SelectedChurchId", "@ChurchAppearance", "@KioskPIN", "@KioskLocked"]);
    } finally {
      CachedData.churchAppearance = null;
      CachedData.kioskPin = "";
      CachedData.kioskLocked = false;
      if (Platform.OS === "web") window.location.replace("/");
      else {
        router.dismissAll();
        router.replace("/login");
      }
    }
  };

  const menuItems: { icon: IconName; label: string; onPress: () => void; destructive?: boolean }[] = [
    { icon: "swap-horiz", label: t("admin.changeService"), onPress: () => router.replace("/services") },
    { icon: "print", label: t("admin.changePrinter"), onPress: () => router.navigate("/printers") },
    { icon: "fact-check", label: "Station diagnostics", onPress: () => router.navigate("/diagnostics") },
    { icon: "lock-outline", label: CachedData.kioskPin ? t("admin.changePin") : t("admin.setPin"), onPress: () => setShowChangePinModal(true) }
  ];

  const getIconCircle = (icon: IconName, destructive?: boolean) => (
    <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: destructive ? theme.colors.dangerBg : theme.colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
      <MaterialIcons name={icon} size={22} color={destructive ? theme.colors.danger : theme.colors.primary} />
    </View>
  );

  const footer = <Button label={t("admin.backToKiosk")} size="xl" icon="arrow-back" fullWidth disabled={saving} onPress={leave} />;

  return (
    <>
      <Screen header={<Header navigation={props.navigation} prominentLogo={true} />} footer={footer} scroll>
        <Subheader compact title={t("admin.title")} subtitle={t("admin.subtitle")} />
        <Text style={{ ...theme.type.h2, marginBottom: theme.spacing.md }}>Station mode</Text>
        {modes.map(item => <Pressable key={item.value} accessibilityRole="radio" accessibilityLabel={item.title}
          accessibilityState={{ checked: item.value === mode }} disabled={!!CachedData.device || saving}
          onPress={() => changeMode(item.value)}
          style={{ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: mode === item.value ? theme.colors.primary : theme.colors.border, backgroundColor: mode === item.value ? theme.colors.primarySoft : theme.colors.surface, flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 8 }}>
          <MaterialIcons name={mode === item.value ? "radio-button-checked" : "radio-button-unchecked"} size={26} color={theme.colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ ...theme.type.bodyLg, fontFamily: theme.fonts.semibold }}>{item.title}</Text>
            <Text style={{ ...theme.type.body, color: theme.colors.textSecondary }}>{item.detail}</Text>
          </View>
        </Pressable>)}
        {!!CachedData.device && <Text style={theme.type.body}>Managed in B1Admin · {CachedData.device.name}</Text>}
        <Text style={{ ...theme.type.h2, marginVertical: theme.spacing.md }}>Device settings</Text>
        {menuItems.map((item, index) => (
          <ListRow
            key={index}
            title={item.label}
            left={getIconCircle(item.icon, item.destructive)}
            right="chevron"
            onPress={item.onPress}
            style={{ marginBottom: theme.spacing.sm }}
          />
        ))}
        <ListRow title="Scanner camera" subtitle={camera === "front" ? "Front" : "Rear"} left={getIconCircle("photo-camera")}
          right="chevron" style={{ marginBottom: 8 }}
          onPress={async () => {
            const next = camera === "front" ? "back" : "front";
            await AsyncStorage.setItem("@Camera", next);
            CachedData.camera = next;
            setCamera(next);
          }} />
        {mode !== "checkout" && <ListRow
          title={t("admin.startOnScanner")}
          subtitle={t("admin.startOnScannerHint")}
          left={getIconCircle("qr-code-scanner")}
          right={<Switch value={startOnScanner} onValueChange={toggleStartOnScanner} trackColor={{ true: theme.colors.primary }} />}
          onPress={() => toggleStartOnScanner(!startOnScanner)}
          style={{ marginBottom: theme.spacing.sm }}
        />}
        {!CachedData.device && <ListRow title="Register station" subtitle="Replace this staff session with a managed device." left={getIconCircle("devices")}
          right="chevron" onPress={() => setEnrollOpen(true)} />}
        <View style={{ height: theme.spacing.lg }} />
        <ListRow
          title={t("common.logout")}
          left={getIconCircle("logout", true)}
          right={<MaterialIcons name="chevron-right" size={28} color={theme.colors.danger} />}
          onPress={() => setConfirmLogout(true)}
        />
        <Text style={{ textAlign: "center", fontSize: 13, fontFamily: theme.fonts.regular, color: theme.colors.textMuted, marginTop: theme.spacing.xl }}>{getVersion()}</Text>
      </Screen>

      <Sheet visible={confirmLogout} dismissible={!loggingOut} onClose={() => setConfirmLogout(false)}>
        <View style={{ gap: theme.spacing.md }}>
          <Text style={{ ...theme.type.h1, color: theme.colors.textPrimary }}>{t("header.logoutConfirm")}</Text>
          <Text style={{ ...theme.type.body, color: theme.colors.textSecondary }}>{t("arrivals.signOut")}</Text>
          <Button label={t("common.logout")} variant="danger" loading={loggingOut} onPress={handleLogout} testID="confirm-logout" />
          <Button label={t("common.cancel")} variant="ghost" disabled={loggingOut} onPress={() => setConfirmLogout(false)} />
        </View>
      </Sheet>
      <PinEntryModal
        visible={showChangePinModal}
        mode={CachedData.kioskPin ? "change" : "setup"}
        onSuccess={() => setShowChangePinModal(false)}
        onCancel={() => setShowChangePinModal(false)}
      />

      <Sheet visible={enrollOpen} onClose={() => setEnrollOpen(false)} dismissible={!saving}>
        <View style={{ gap: 16 }}>
          <Text style={theme.type.h2}>Register station</Text>
          <Text style={theme.type.bodyLg}>Use this mode with a separate device identity. Manage its mode and access in B1Admin. Finish any waiting arrivals first.</Text>
          {Platform.OS === "web" && <Text>Browser registration lasts until reload. Use the native app for persistent registration.</Text>}
          <TextField placeholder="Station name" maxLength={60} value={deviceName} onChangeText={setDeviceName} />
          {failed && <Text style={{ color: theme.colors.danger }}>Registration failed. Check the connection and Settings Edit permission.</Text>}
          <Button label="Register device" loading={saving} disabled={!deviceName.trim()} onPress={enroll} />
          <Button label={t("common.cancel")} variant="ghost" disabled={saving} onPress={() => setEnrollOpen(false)} />
        </View>
      </Sheet>
    </>
  );
};

export default AdminSettings;
