import React from "react";
import { useTranslation } from "react-i18next";
import { Platform, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { ApiHelper, CachedData, PrinterLog } from "../src/helpers";
import { isNoPrinter, printerName, TEST_LABEL } from "../src/helpers/PrinterList";
import { Button, Screen } from "../src/components/ui";
import Header from "../src/components/Header";
import Subheader from "../src/components/Subheader";
import PrintUI from "../src/components/PrintUI";
import { useAppTheme } from "../src/theme";

export default function Diagnostics() {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const [permission, ask] = useCameraPermissions();
  const [camera, setCamera] = React.useState<"notTested" | "starting" | "previewOpened" | "cameraUnavailable" | "permissionDenied">("notTested");
  const [printer, setPrinter] = React.useState<"notTested" | "unconfirmed" | "driverConfirmed">("notTested");
  const [printing, setPrinting] = React.useState(false);
  const [results, setResults] = React.useState<boolean[]>([]);
  const [run, setRun] = React.useState(0);
  const native = Platform.OS !== "web";
  const configured = !isNoPrinter(CachedData.printer);
  React.useEffect(() => {
    let active = true;
    setResults([]);
    Promise.allSettled([
      ApiHelper.getAnonymous("/settings/public/" + CachedData.userChurch?.church?.id, "MembershipApi"),
      ApiHelper.get("/services", "AttendanceApi")
    ]).then(values => {
      if (active) setResults(values.map(v => v.status === "fulfilled" && !!v.value));
    });
    return () => { active = false; };
  }, [run]);
  const connection = (ok?: boolean) => ok === undefined ? t("diagnostics.checking") : ok ? t("diagnostics.connected") : t("diagnostics.checkConnection");
  const row = (label: string, value: string) => <View style={{ padding: 18, gap: 6, backgroundColor: theme.colors.surface, borderRadius: 16 }}>
    <Text style={{ ...theme.type.h2, color: theme.colors.textPrimary }}>{label}</Text>
    <Text style={{ ...theme.type.bodyLg, color: theme.colors.textSecondary }}>{value}</Text>
  </View>;
  return <Screen scroll header={<Header />}>
    <Subheader title={t("diagnostics.title")} subtitle={t("diagnostics.subtitle")} onBack={() => router.back()} />
    <View style={{ gap: 12, paddingBottom: 24 }}>
      {row("Membership API", connection(results[0]))}
      {row("Attendance API", connection(results[1]))}
      {row(t("diagnostics.service"), CachedData.serviceTimes.map(st => st.name).join(" · ") || t("diagnostics.selectService"))}
      <Button label={t("diagnostics.runAgain")} variant="outline" onPress={() => setRun(v => v + 1)} />
      {row(t("diagnostics.camera"), t(`diagnostics.${camera}`))}
      {camera === "starting" && <CameraView style={{ height: 180 }} facing={CachedData.camera} onCameraReady={() => setCamera("previewOpened")} onMountError={() => setCamera("cameraUnavailable")} />}
      <Button label={t("diagnostics.testCamera")} variant="outline" onPress={async () => {
        try { setCamera((permission?.granted || (await ask()).granted) ? "starting" : "permissionDenied"); } catch { setCamera("cameraUnavailable"); }
      }} />
      {row(t("diagnostics.labelPrinter"), !native ? t("diagnostics.nativeOnly") : configured ? printerName(CachedData.printer) + " · " + t(`diagnostics.${printer}`) : t("diagnostics.noPrinter"))}
      {native && configured && <Button label={t("diagnostics.printTest")} loading={printing} onPress={() => setPrinting(true)} />}
      {printing && <PrintUI htmlLabels={[TEST_LABEL]} onLog={PrinterLog.add}
        onSkip={() => { setPrinter("unconfirmed"); setPrinting(false); }}
        onPrintComplete={() => { setPrinter("driverConfirmed"); setPrinting(false); }} />}
    </View>
  </Screen>;
}
