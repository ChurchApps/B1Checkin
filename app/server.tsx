import React from "react";
import { KeyboardAvoidingView, Platform, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { router } from "expo-router";
import { ApiHelper, CachedData, EnvironmentHelper, FirebaseHelper, ServerError, ServerHelper, SessionHelper } from "../src/helpers";
import { returnToLogin } from "../src/helpers/restart";
import Header from "../src/components/Header";
import Subheader from "../src/components/Subheader";
import { useAppTheme } from "../src/theme";
import { Button, Card, Screen, Sheet, TextField } from "../src/components/ui";

export default function ServerScreen() {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const [address, setAddress] = React.useState(ServerHelper.address);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  // The checked address waiting for confirmation; "" is the standard server.
  const [pending, setPending] = React.useState<string>();

  React.useEffect(() => { FirebaseHelper.addOpenScreenEvent("Server"); }, []);

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const change = async (next: string) => {
    setPending(undefined);
    setBusy(true);
    try {
      // A sign-in belongs to one server, so it is gone before the new address is used.
      await SessionHelper.signOut();
      await ServerHelper.save(next);
      EnvironmentHelper.connect();
      returnToLogin();
    } catch {
      setError(t("server.saveFailed"));
      setBusy(false);
    }
  };

  const propose = (next: string) => {
    if (next === ServerHelper.address) back();
    else if (ApiHelper.isAuthenticated || CachedData.kioskPin) setPending(next);
    else change(next);
  };

  const connect = async () => {
    if (busy || !address.trim()) return;
    setBusy(true);
    setError("");
    try {
      const found = await ServerHelper.find(address);
      setBusy(false);
      propose(found === EnvironmentHelper.builtIn().api ? "" : found);
    } catch (e) {
      setError(t(`server.${e instanceof ServerError ? e.problem : "saveFailed"}`));
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Screen header={<Header />} scroll>
        <Subheader title={t("server.title")} subtitle={t("server.subtitle")} onBack={back} />
        <Card padding="xl">
          <View style={{ gap: theme.spacing.lg }}>
            <TextField
              label={t("server.address")}
              placeholder="https://church.example.org/api"
              value={address}
              onChangeText={value => { setAddress(value); setError(""); }}
              error={error}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="done"
              onSubmitEditing={connect}
              testID="server-address"
            />
            <Button label={t("server.connect")} loading={busy} disabled={!address.trim()} onPress={connect} testID="server-connect" />
            {!!ServerHelper.address && <Button label={t("server.useStandard")} variant="ghost" disabled={busy} onPress={() => propose("")} testID="server-standard" />}
          </View>
        </Card>
      </Screen>
      <Sheet visible={pending !== undefined} onClose={() => setPending(undefined)}>
        <View style={{ gap: theme.spacing.md }}>
          <Text style={{ ...theme.type.h2, color: theme.colors.textPrimary }}>{t("server.confirmTitle")}</Text>
          <Text style={{ ...theme.type.body, color: theme.colors.textSecondary }}>{t("server.confirmMessage")}</Text>
          <Button label={t("server.confirm")} variant="danger" onPress={() => pending !== undefined && change(pending)} testID="server-confirm" />
          <Button label={t("common.cancel")} variant="ghost" onPress={() => setPending(undefined)} />
        </View>
      </Sheet>
    </KeyboardAvoidingView>
  );
}
