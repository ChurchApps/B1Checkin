import React from "react";
import { Platform, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { ApiHelper, CachedData, PrinterLog } from "../src/helpers";
import { Button, Screen } from "../src/components/ui";
import Header from "../src/components/Header";
import Subheader from "../src/components/Subheader";
import PrintUI from "../src/components/PrintUI";
import { useAppTheme } from "../src/theme";

export default function Diagnostics() {
  const theme = useAppTheme();
  const [permission, ask] = useCameraPermissions();
  const [camera, setCamera] = React.useState("Not tested");
  const [printer, setPrinter] = React.useState("Not tested");
  const [printing, setPrinting] = React.useState(false);
  const [results, setResults] = React.useState<string[]>([]);
  const [run, setRun] = React.useState(0);
  const native = Platform.OS !== "web";
  const configured = !!CachedData.printer?.ipAddress;
  React.useEffect(() => {
    let active = true;
    setResults([]);
    Promise.allSettled([
      ApiHelper.getAnonymous("/settings/public/" + CachedData.userChurch?.church?.id, "MembershipApi"),
      ApiHelper.get("/services", "AttendanceApi")
    ]).then(values => {
      if (active) setResults(values.map(v => v.status === "fulfilled" && v.value ? "Connected" : "Check connection or permissions"));
    });
    return () => { active = false; };
  }, [run]);
  const row = (label: string, value: string) => <View style={{ padding: 18, gap: 6, backgroundColor: theme.colors.surface, borderRadius: 16 }}>
    <Text style={{ ...theme.type.h2, color: theme.colors.textPrimary }}>{label}</Text>
    <Text style={{ ...theme.type.bodyLg, color: theme.colors.textSecondary }}>{value}</Text>
  </View>;
  return <Screen scroll header={<Header />}>
    <Subheader title="Station diagnostics" subtitle="Test this station before opening check-in." onBack={() => router.back()} />
    <View style={{ gap: 12, paddingBottom: 24 }}>
      {row("Membership API", results[0] || "Checking…")}
      {row("Attendance API", results[1] || "Checking…")}
      {row("Service", CachedData.serviceTimes.map(t => t.name).join(" · ") || "Select a service")}
      <Button label="Run checks again" variant="outline" onPress={() => setRun(v => v + 1)} />
      {row("Camera", camera)}
      {camera === "Starting…" && <CameraView style={{ height: 180 }} facing={CachedData.camera} onCameraReady={() => setCamera("Preview opened")} onMountError={() => setCamera("Camera unavailable")} />}
      <Button label="Test camera" variant="outline" onPress={async () => {
        try { setCamera((permission?.granted || (await ask()).granted) ? "Starting…" : "Permission denied"); } catch { setCamera("Camera unavailable"); }
      }} />
      {row("Label printer", !native ? "Requires the native app" : configured ? CachedData.printer.model + " · " + printer : "No printer selected")}
      {native && configured && <Button label="Print test label" loading={printing} onPress={() => setPrinting(true)} />}
      {printing && <PrintUI htmlLabels={["<h1>Station test 2345</h1><p>Check alignment and legibility</p>"]} onLog={PrinterLog.add}
        onSkip={() => { setPrinter("Unconfirmed"); setPrinting(false); }}
        onPrintComplete={() => { setPrinter("Driver confirmed · check label"); setPrinting(false); }} />}
    </View>
  </Screen>;
}
