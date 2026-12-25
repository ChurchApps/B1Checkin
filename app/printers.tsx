import React from "react";
import { ActivityIndicator, ScrollView, Share, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useTranslation } from "react-i18next";
import { MaterialIcons } from "@expo/vector-icons";
import * as PrinterHelper from "printer-helper";
import { AvailablePrinter, CachedData, FirebaseHelper, PrinterLog } from "../src/helpers";
import { isNoPrinter, MANUAL_MODELS, NO_PRINTER, printerName, scanPrinters, TEST_LABEL } from "../src/helpers/PrinterList";
import { restartApp } from "../src/helpers/restart";
import Header from "../src/components/Header";
import Subheader from "../src/components/Subheader";
import PrintUI from "../src/components/PrintUI";
import { useAppTheme } from "../src/theme";
import { Button, ListRow, Screen, Sheet, TextField } from "../src/components/ui";

const IPV4 = /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

const Printers = () => {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const [found, setFound] = React.useState<AvailablePrinter[]>([]);
  // The saved printer or one typed in by hand. Neither has to answer a scan, so it is listed on its own.
  const [kept, setKept] = React.useState<AvailablePrinter | null>(isNoPrinter(CachedData.printer) ? null : CachedData.printer);
  const [selectedPrinter, setSelectedPrinter] = React.useState<AvailablePrinter>(kept || NO_PRINTER);
  const [htmlLabels, setHtmlLabels] = React.useState<string[]>([]);
  const [isScanning, setIsScanning] = React.useState<boolean>(true);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = React.useState<boolean>(false);
  const [manualOpen, setManualOpen] = React.useState<boolean>(false);
  const [manualIp, setManualIp] = React.useState<string>("");
  const [manualModel, setManualModel] = React.useState<AvailablePrinter>(MANUAL_MODELS[0]);
  // Read from the persistent app-wide printer log so this panel also shows the
  // family-print flow that ran earlier on the checkin-complete screen.
  const [debugLog, setDebugLog] = React.useState<string[]>(PrinterLog.get());

  const printers = [...(kept ? [kept] : []), ...found.filter(p => p.ipAddress !== kept?.ipAddress), NO_PRINTER];
  const noneFound = !isScanning && printers.length === 1;

  const scan = () => {
    setIsScanning(true);
    scanPrinters()
      .then(setFound)
      .catch(error => {
        PrinterLog.add(`Scan failed: ${String(error)}`);
        setFound([]);
      })
      .finally(() => setIsScanning(false));
  };

  React.useEffect(() => {
    FirebaseHelper.addOpenScreenEvent("Printers");
    PrinterLog.attachNativeListeners();
    scan();
    return PrinterLog.subscribe(setDebugLog);
  }, []);

  const reversedLog = React.useMemo(() => debugLog.slice().reverse(), [debugLog]);

  const saveSelectedPrinter = async () => {
    CachedData.printer = selectedPrinter;
    await AsyncStorage.setItem("@Printer", JSON.stringify(selectedPrinter));
    PrinterHelper.checkInit(selectedPrinter.ipAddress, selectedPrinter.model, selectedPrinter.brand);
  };

  const getRadio = (isSelected: boolean) => (
    isSelected
      ? (
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" }}>
          <MaterialIcons name="check" size={18} color={theme.colors.onPrimary} />
        </View>
      )
      : <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: theme.colors.border }} />
  );

  const getPrinterRow = (item: AvailablePrinter) => {
    const isSelected = item.ipAddress === selectedPrinter.ipAddress;
    const noPrinter = isNoPrinter(item);

    return (
      <ListRow
        key={item.ipAddress || "none"}
        title={noPrinter ? t("printers.noPrinter") : printerName(item)}
        subtitle={noPrinter ? undefined : item.ipAddress}
        selected={isSelected}
        left={
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: noPrinter ? theme.colors.border : theme.colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
            <MaterialIcons name={noPrinter ? "print-disabled" : "print"} size={22} color={noPrinter ? theme.colors.textMuted : theme.colors.primary} />
          </View>
        }
        right={getRadio(isSelected)}
        onPress={() => { setSelectedPrinter(item); }}
        style={{ marginBottom: theme.spacing.sm }}
      />
    );
  };

  const openManual = () => {
    setManualIp("");
    setManualModel(MANUAL_MODELS[0]);
    setManualOpen(true);
  };

  const addManualPrinter = () => {
    const printer: AvailablePrinter = { ...manualModel, ipAddress: manualIp.trim(), manual: true };
    setKept(printer);
    setSelectedPrinter(printer);
    setManualOpen(false);
  };

  const getManualSheet = () => (
    <Sheet visible={manualOpen} onClose={() => setManualOpen(false)} maxWidth={520}>
      <View style={{ gap: theme.spacing.md }}>
        <Text style={{ fontSize: 22, fontFamily: theme.fonts.semibold, color: theme.colors.textPrimary }}>{t("printers.enterIp")}</Text>
        <TextField
          label={t("printers.ipAddress")}
          placeholder="192.168.1.50"
          value={manualIp}
          onChangeText={setManualIp}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="numbers-and-punctuation"
          testID="printer-ip-input"
        />
        <Text style={{ color: theme.colors.textPrimary, fontSize: 15, fontFamily: theme.fonts.medium }}>{t("printers.model")}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm }}>
          {MANUAL_MODELS.map(m => {
            const active = m.model === manualModel.model;
            return (
              <Button key={m.model} label={printerName(m)} variant={active ? "primary" : "outline"} size="md" icon={active ? "check" : undefined} onPress={() => setManualModel(m)} />
            );
          })}
        </View>
        <Text style={{ ...theme.type.body, color: theme.colors.textMuted }}>{t("printers.otherHint")}</Text>
        <View style={{ flexDirection: "row", gap: theme.spacing.md, marginTop: theme.spacing.sm }}>
          <Button label={t("common.cancel")} variant="ghost" onPress={() => setManualOpen(false)} style={{ flex: 1 }} />
          <Button label={t("printers.usePrinter")} disabled={!IPV4.test(manualIp.trim())} onPress={addManualPrinter} style={{ flex: 1.4 }} testID="printer-ip-confirm" />
        </View>
      </View>
    </Sheet>
  );

  const testPrint = async () => {
    PrinterLog.add(`--- Test print: ${printerName(selectedPrinter)} @ ${selectedPrinter.ipAddress} ---`);
    await saveSelectedPrinter();
    setHtmlLabels([TEST_LABEL]);
  };

  const saveAndRestart = async () => {
    setIsSaving(true);
    try {
      await saveSelectedPrinter();
    } finally {
      setTimeout(restartApp, 500);
    }
  };

  const shareLog = () => {
    Share.share({ message: PrinterLog.get().join("\n") || t("printers.logEmpty") }).catch(() => { /* user dismissed */ });
  };

  const getDiagnostics = () => (
    <View style={{ marginTop: theme.spacing.sm }}>
      <ListRow
        title={t("printers.diagnostics")}
        left={
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.border, alignItems: "center", justifyContent: "center" }}>
            <MaterialIcons name="terminal" size={22} color={theme.colors.textSecondary} />
          </View>
        }
        right={<MaterialIcons name={diagnosticsOpen ? "expand-less" : "expand-more"} size={28} color={theme.colors.textMuted} />}
        onPress={() => setDiagnosticsOpen(!diagnosticsOpen)}
      />
      {diagnosticsOpen && (
        <View style={{ backgroundColor: "#1E1E1E", borderRadius: theme.radius.lg, marginTop: theme.spacing.sm, maxHeight: 240, overflow: "hidden" }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: theme.spacing.sm, padding: theme.spacing.sm, backgroundColor: "#2D2D2D" }}>
            <Button label={t("printers.share")} variant="ghost" size="md" onPress={shareLog} />
            <Button label={t("printers.clear")} variant="ghost" size="md" onPress={() => PrinterLog.clear()} />
          </View>
          <ScrollView style={{ maxHeight: 180 }} contentContainerStyle={{ padding: theme.spacing.md }}>
            {reversedLog.length === 0
              ? <Text style={{ color: "#888888", fontSize: 13, fontStyle: "italic" }}>{t("printers.logEmpty")}</Text>
              : reversedLog.map((line, i) => (
                <Text key={i} style={{ color: "#D4D4D4", fontFamily: "monospace", fontSize: 12, marginBottom: 2 }} selectable>{line}</Text>
              ))}
          </ScrollView>
        </View>
      )}
    </View>
  );

  const footer = (
    <View style={{ flexDirection: "row", gap: theme.spacing.md }}>
      <Button label={t("printers.testPrint")} variant="outline" size="xl" icon="print" disabled={isNoPrinter(selectedPrinter)} onPress={testPrint} style={{ flex: 1 }} />
      <Button label={isSaving ? t("printers.saving") : t("printers.saveRestart")} size="xl" icon="check" loading={isSaving} onPress={saveAndRestart} style={{ flex: 1.4 }} />
    </View>
  );

  return (
    <Screen header={<Header />} footer={footer}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.md }}>
        <View style={{ flex: 1 }}>
          <Subheader compact title={t("printers.title")} subtitle={t("printers.subtitle")} />
        </View>
        <Button label={t("printers.rescan")} variant="ghost" size="md" icon="refresh" disabled={isScanning} onPress={scan} />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: theme.spacing.xl }} style={{ flex: 1 }}>
        {noneFound && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm, backgroundColor: theme.colors.warningBg, borderRadius: theme.radius.md, padding: theme.spacing.md, marginBottom: theme.spacing.md }}>
            <MaterialIcons name="wifi-find" size={20} color={theme.colors.warning} />
            <Text style={{ fontSize: 15, fontFamily: theme.fonts.medium, color: theme.colors.warning, flexShrink: 1 }}>{t("printers.noneFound")}</Text>
          </View>
        )}
        {printers.map(getPrinterRow)}
        {isScanning && (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: theme.spacing.sm, paddingVertical: theme.spacing.md }}>
            <ActivityIndicator color={theme.colors.primary} />
            <Text style={{ fontSize: 15, fontFamily: theme.fonts.regular, color: theme.colors.textMuted }}>{t("printers.scanning")}</Text>
          </View>
        )}
        <ListRow
          title={t("printers.enterIp")}
          subtitle={noneFound ? t("printers.enterIpHint") : undefined}
          left={
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="settings-ethernet" size={22} color={theme.colors.primary} />
            </View>
          }
          right="chevron"
          onPress={openManual}
          testID="printer-enter-ip"
          style={{ marginTop: theme.spacing.sm }}
        />
        {getDiagnostics()}
      </ScrollView>
      {htmlLabels.length > 0 && <PrintUI onSkip={() => setHtmlLabels([])} htmlLabels={htmlLabels} onLog={PrinterLog.add} onPrintComplete={() => setHtmlLabels([])} />}
      {getManualSheet()}
    </Screen>
  );
};

export default Printers;
