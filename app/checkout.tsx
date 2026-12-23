import { usePickupReview } from "../src/hooks/usePickupReview";
import { useReprint } from "../src/hooks/useReprint";
import { useCheckoutLookup } from "../src/hooks/useCheckoutLookup";
import React from "react";
import { ActivityIndicator, Pressable, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";
import { MaterialIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, useNavigation } from "expo-router";
import Header from "../src/components/Header";
import Subheader from "../src/components/Subheader";
import PrintUI from "../src/components/PrintUI";
import CodeScanner from "../src/components/CodeScanner";
import HouseholdSearch from "../src/components/HouseholdSearch";
import { CachedData, EnvironmentHelper, FirebaseHelper, PrinterLog, screenNavigationProps, VisitSessionHelper } from "../src/helpers";
import { useAppTheme } from "../src/theme";
import { Avatar, Badge, Button, Screen, Sheet, TextField, Toast } from "../src/components/ui";

interface Props { navigation: screenNavigationProps }

const KEY_ROWS = ["234567", "89BCDF", "GHJKLM", "NPQRST", "VWXYZ"];

const Checkout = (props: Props) => {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const { height: windowHeight } = useWindowDimensions();
  const inputRef = React.useRef<TextInput>(null);
  const { code, looking, error, visits, children, adults, pickupPeople, loadingPersonId, selectedPersonIds, setSelectedPersonIds, lookupCode, lookupPerson, handleCode, cancelLookup } = useCheckoutLookup(inputRef);
  const [otherMode, setOtherMode] = React.useState(false);
  const [otherName, setOtherName] = React.useState("");
  const [scanOpen, setScanOpen] = React.useState(false);
  const [entryMode, setEntryMode] = React.useState<"code" | "search">("code");
  const navigation = useNavigation();
  const dedicated = CachedData.stationMode === "checkout";
  const keyHeight = windowHeight < 1000 ? 52 : 64;
  const trusted = pickupPeople.filter(p => p.status === "trusted");
  const barred = pickupPeople.filter(p => p.status === "notAuthorized");
  const selectedVisits = visits.filter(v => selectedPersonIds.includes(v.personId || ""));
  const selectedVisitIds = selectedVisits.map(v => v.id!);
  const noneSelected = selectedVisitIds.length === 0;

  const selectedChildren = children.filter(c => selectedPersonIds.includes(c.id || ""));
  const names = selectedChildren.map(c => c.name?.display || c.displayName).join(", ");
  const { blocked, setBlocked, pending, setPending, review, submitting, checkout } = usePickupReview(selectedVisitIds, pickupPeople);
  const { printGroups, reprint, reprinting, reprintLabels, setReprintLabels, setReprinting } = useReprint(selectedVisits, selectedChildren);

  const toggleChild = (personId: string) => {
    setSelectedPersonIds(ids => ids.includes(personId) ? ids.filter(id => id !== personId) : [...ids, personId]);
  };

  React.useEffect(() => { FirebaseHelper.addOpenScreenEvent("Checkout"); }, []);

  if (CachedData.stationMode === "self") return null;

  const getKey = (char: string) => (
    <Pressable
      key={char}
      accessibilityRole="button"
      accessibilityLabel={char}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        handleCode(code + char);
      }}
      style={({ pressed }) => ({
        flex: 1,
        height: keyHeight,
        borderRadius: theme.radius.lg,
        backgroundColor: pressed ? theme.colors.primarySoft : theme.colors.surface,
        alignItems: "center",
        justifyContent: "center",
        ...theme.elevation.e1
      })}>
      <Text style={{ fontSize: 26, fontFamily: theme.fonts.medium, color: theme.colors.textPrimary }}>{char}</Text>
    </Pressable>
  );

  const codeEntry = (
    <>
      <View style={{ height: 80, alignItems: "center", justifyContent: "center" }}>
        {looking
          ? <ActivityIndicator size="large" color={theme.colors.primary} />
          : (
            <TextInput
              ref={inputRef}
              value={code}
              onChangeText={handleCode}
              onSubmitEditing={() => { if (code.length === 4) lookupCode(code); }}
              autoFocus
              autoCorrect={false}
              autoCapitalize="characters"
              showSoftInputOnFocus={false}
              caretHidden
              placeholder="____"
              placeholderTextColor={theme.colors.textMuted}
              style={{ ...theme.type.display, color: theme.colors.textPrimary, textAlign: "center", letterSpacing: 8, minWidth: 240, padding: 0 }}
            />
          )}
      </View>
      {!!error && <Text style={{ fontSize: 16, fontFamily: theme.fonts.medium, color: theme.colors.danger, textAlign: "center" }}>{error}</Text>}
      {!looking && (
        <View style={{ flexDirection: "row", justifyContent: "center", gap: theme.spacing.md, marginTop: theme.spacing.md }}>
          <Button label={t("checkout.scan")} variant="outline" size="md" icon="qr-code-scanner" testID="checkout-scan-button" onPress={() => setScanOpen(true)} />
          <Button label={t("checkout.searchByName")} variant="outline" size="md" icon="search" testID="checkout-search-button" onPress={() => { cancelLookup(); setEntryMode("search"); }} />
        </View>
      )}
      <View style={{ flex: 1 }} />
      <View style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
        {KEY_ROWS.map(row => (
          <View key={row} style={{ flexDirection: "row", gap: theme.spacing.md }}>
            {row.split("").map(getKey)}
            {row === KEY_ROWS[KEY_ROWS.length - 1] && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="backspace"
                onPress={() => handleCode(code.slice(0, -1))}
                style={{ flex: 1, height: keyHeight, alignItems: "center", justifyContent: "center" }}>
                <MaterialIcons name="backspace" size={26} color={theme.colors.textSecondary} />
              </Pressable>
            )}
          </View>
        ))}
      </View>
    </>
  );

  const searchEntry = (
    <>
      {!!error && <Text style={{ fontSize: 16, fontFamily: theme.fonts.medium, color: theme.colors.danger, textAlign: "center", marginTop: theme.spacing.md }}>{error}</Text>}
      <HouseholdSearch onReset={cancelLookup} onSelect={lookupPerson} loadingPersonId={loadingPersonId} />
      <Button label={t("checkout.backToCode")} variant="ghost" size="md" icon="dialpad" testID="checkout-back-to-code" onPress={() => { cancelLookup(); setEntryMode("code"); }} style={{ alignSelf: "center", marginVertical: theme.spacing.md }} />
    </>
  );

  const personCard = (name: string, opts: { photoUri?: string; personId?: string; trustedBadge?: boolean }) => (
    <Pressable
      key={opts.personId || name}
      accessibilityRole="button"
      accessibilityState={{ disabled: noneSelected }}
      disabled={noneSelected}
      onPress={() => review(name, opts.personId)}
      style={({ pressed }) => ({
        opacity: noneSelected ? 0.5 : 1,
        width: 150,
        alignItems: "center",
        gap: theme.spacing.sm,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.lg,
        backgroundColor: pressed ? theme.colors.primarySoft : theme.colors.surface,
        ...theme.elevation.e1
      })}>
      <Avatar name={name} photoUri={opts.photoUri} size={72} />
      <Text numberOfLines={1} style={{ fontSize: 16, fontFamily: theme.fonts.medium, color: theme.colors.textPrimary }}>{name}</Text>
      {opts.trustedBadge && <Badge label={t("checkout.trusted")} tone="success" icon="verified-user" />}
    </Pressable>
  );

  const pickup = (
    <>
      <Button label={t("checkout.reprint")} variant="outline" size="md" icon="print" disabled={!printGroups.size || submitting} loading={reprinting} onPress={reprint} style={{ marginBottom: theme.spacing.md }} />
      <Text style={{ ...theme.type.overline, color: theme.colors.textMuted, marginBottom: theme.spacing.sm }}>{t("checkout.checkingOut")}</Text>
      {children.map(child => {
        const visit = visits.find(v => v.personId === child.id);
        const childName = child.name?.display || child.displayName || "";
        const checked = selectedPersonIds.includes(child.id || "");
        return (
          <View key={child.id}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={childName}
              aria-checked={checked}
              disabled={submitting}
              onPress={() => toggleChild(child.id || "")}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: theme.spacing.md, backgroundColor: pressed ? theme.colors.primarySoft : theme.colors.surface, borderRadius: theme.radius.lg, padding: theme.spacing.md, marginBottom: theme.spacing.sm, ...theme.elevation.e1 })}>
              <MaterialIcons name={checked ? "check-box" : "check-box-outline-blank"} size={32} color={checked ? theme.colors.primary : theme.colors.textMuted} />
              <Avatar name={childName} photoUri={child.photo ? EnvironmentHelper.ContentRoot + child.photo : undefined} size={48} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 18, fontFamily: theme.fonts.semibold, color: checked ? theme.colors.textPrimary : theme.colors.textMuted }}>{childName}</Text>
                <Text numberOfLines={1} style={{ fontSize: 14, fontFamily: theme.fonts.regular, color: theme.colors.textMuted }}>
                  {VisitSessionHelper.getDisplaySessions(visit?.visitSessions || [])}
                </Text>
              </View>
            </Pressable>
          </View>
        );
      })}
      {noneSelected && <Text style={{ fontSize: 16, fontFamily: theme.fonts.medium, color: theme.colors.danger, marginTop: theme.spacing.sm }}>{t("checkout.selectChild")}</Text>}
      {barred.length > 0 && (
        <View testID="checkout-do-not-release" style={{ gap: theme.spacing.md, padding: theme.spacing.lg, marginTop: theme.spacing.lg, borderRadius: theme.radius.lg, backgroundColor: theme.colors.dangerBg }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.sm }}>
            <MaterialIcons name="gpp-bad" size={24} color={theme.colors.danger} />
            <Text style={{ flex: 1, fontSize: 18, fontFamily: theme.fonts.semibold, color: theme.colors.danger }}>{t("checkout.doNotRelease")}</Text>
          </View>
          {barred.map((p, i) => (
            <View key={p.id || i} style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.md }}>
              <Avatar name={p.name} photoUri={p.photoUrl || undefined} size={48} />
              <Text style={{ flex: 1, fontSize: 18, fontFamily: theme.fonts.medium, color: theme.colors.textPrimary }}>{[p.name, p.relationship].filter(Boolean).join(" · ")}</Text>
            </View>
          ))}
        </View>
      )}
      <Text style={{ ...theme.type.h2, color: theme.colors.textPrimary, marginTop: theme.spacing.xl, marginBottom: theme.spacing.lg }}>{t("checkout.whoPickingUp")}</Text>
      {submitting
        ? <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: theme.spacing.xl }} />
        : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.md }}>
            {adults.map(a => personCard(a.name?.display || a.displayName || "", { photoUri: a.photo ? EnvironmentHelper.ContentRoot + a.photo : undefined, personId: a.id }))}
            {trusted.map(p => personCard(p.name, { photoUri: p.photoUrl || undefined, personId: p.personId, trustedBadge: true }))}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: noneSelected }}
              disabled={noneSelected}
              onPress={() => setOtherMode(true)}
              style={({ pressed }) => ({
                opacity: noneSelected ? 0.5 : 1,
                width: 150,
                alignItems: "center",
                justifyContent: "center",
                gap: theme.spacing.sm,
                padding: theme.spacing.lg,
                borderRadius: theme.radius.lg,
                borderWidth: 2,
                borderStyle: "dashed",
                borderColor: theme.colors.primaryBorder,
                backgroundColor: pressed ? theme.colors.primarySoft : "transparent"
              })}>
              <MaterialIcons name="person-outline" size={48} color={theme.colors.primary} />
              <Text style={{ fontSize: 16, fontFamily: theme.fonts.medium, color: theme.colors.primary }}>{t("checkout.other")}</Text>
            </Pressable>
          </View>
        )}
      {otherMode && !submitting && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.md, marginTop: theme.spacing.lg }}>
          <TextField
            placeholder={String(t("checkout.otherNamePlaceholder"))}
            maxLength={180}
            value={otherName}
            onChangeText={setOtherName}
            autoCapitalize="words"
            autoFocus
            containerStyle={{ flex: 1 }}
          />
          <Button label={t("checkout.confirm")} disabled={otherName.trim().length < 2 || noneSelected} onPress={() => review(otherName.trim())} />
        </View>
      )}
    </>
  );

  const cancelReview = () => { setBlocked(null); setPending(undefined); };

  return (
    <>
      <Screen header={<Header navigation={props.navigation} prominentLogo={true} />} scroll={visits.length > 0}>
        <Subheader title={t("checkout.title")} subtitle={visits.length === 0 ? (entryMode === "search" ? t("checkout.searchSubtitle") : t("checkout.subtitle")) : undefined} onBack={dedicated ? (visits.length ? () => navigation.reset({ index: 0, routes: [{ name: "checkout" as never }] }) : undefined) : () => router.back()} />
        {visits.length > 0 ? pickup : entryMode === "search" ? searchEntry : codeEntry}
      </Screen>

      <Sheet visible={!!pending && !blocked} onClose={cancelReview}>
        <View style={{ gap: theme.spacing.md }}>
          <Text style={{ ...theme.type.h2, color: theme.colors.textPrimary }}>Confirm pickup</Text>
          <Text style={{ ...theme.type.bodyLg, color: theme.colors.textPrimary }}>{names}</Text>
          <Text style={{ ...theme.type.bodyLg, color: pending?.override ? theme.colors.danger : theme.colors.textSecondary }}>
            {pending?.override ? "Override • " : ""}Picking up — {pending?.name}
          </Text>
          <Button label="Confirm checkout" variant={pending?.override ? "danger" : "primary"} onPress={() => pending && checkout((pending.override ? "OVERRIDE: " : "") + pending.name, pending.personId)} />
          <Button label={t("common.cancel")} variant="ghost" onPress={cancelReview} />
        </View>
      </Sheet>
      <Sheet visible={!!blocked} onClose={cancelReview} maxWidth={440}>
        <View style={{ alignItems: "center", gap: theme.spacing.lg }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: theme.colors.dangerBg, alignItems: "center", justifyContent: "center" }}>
            <MaterialIcons name="gpp-bad" size={36} color={theme.colors.danger} />
          </View>
          <Text style={{ fontSize: 22, fontFamily: theme.fonts.semibold, color: theme.colors.danger, textAlign: "center" }}>{t("checkout.notAuthorizedTitle")}</Text>
          <Text style={{ fontSize: 16, lineHeight: 23, fontFamily: theme.fonts.medium, color: theme.colors.textSecondary, textAlign: "center" }}>
            {t("checkout.notAuthorizedMessage", { name: blocked?.name })}
          </Text>
          <View style={{ flexDirection: "row", gap: theme.spacing.md, alignSelf: "stretch" }}>
            <Button label={t("common.cancel")} onPress={cancelReview} style={{ flex: 1.4 }} />
            <Button label={t("checkout.override")} variant="danger" onPress={() => setBlocked(null)} style={{ flex: 1 }} />
          </View>
        </View>
      </Sheet>

      <Sheet visible={scanOpen} onClose={() => setScanOpen(false)} maxWidth={560}>
        <View style={{ gap: theme.spacing.md }}>
          <Text style={{ fontSize: 22, fontFamily: theme.fonts.semibold, color: theme.colors.textPrimary }}>{t("checkout.scanTitle")}</Text>
          {scanOpen && (
            <View style={{ height: 360 }}>
              <CodeScanner barcodeTypes={["qr", "code128", "code39"]} initialFacing={CachedData.camera} onCode={c => { setScanOpen(false); handleCode(c); }} />
            </View>
          )}
          <Button label={t("common.cancel")} variant="ghost" fullWidth onPress={() => setScanOpen(false)} />
        </View>
      </Sheet>

      {reprintLabels.length > 0 && (
        <PrintUI onSkip={() => { setReprintLabels([]); setReprinting(false); }} htmlLabels={reprintLabels} onLog={PrinterLog.add} onPrintComplete={() => { setReprintLabels([]); setReprinting(false); Toast.show(t("checkout.reprinted"), "success"); }} />
      )}
    </>
  );
};

export default Checkout;
