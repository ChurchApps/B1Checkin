import { useTranslation } from "react-i18next";
import React from "react";
import { ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { ApiHelper } from "../helpers/ApiHelper";
import { CachedData } from "../helpers/CachedData";
import { SessionHelper } from "../helpers/SessionHelper";
import { Arrival, arrivals, expiry } from "../helpers/Arrivals";
import { useAppTheme } from "../theme";
import { Button, Sheet, TextField } from "./ui";

interface Props { phone: string; failed: boolean; lookup: (digits: string) => void; }

export default function WaitingList({ phone, failed, lookup }: Props) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const [open, setOpen] = React.useState(false);
  const [digits, setDigits] = React.useState("");
  const [rows, setRows] = React.useState<Arrival[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState(false);
  const [reachable, setReachable] = React.useState<boolean>();
  const church = CachedData.userChurch?.church?.id;
  const service = CachedData.serviceId;
  const scope = SessionHelper.arrivalScope(service);

  useFocusEffect(React.useCallback(() => {
    let active = true;
    const refresh = async () => {
      try {
        if (!scope || SessionHelper.arrivalScope(service) !== scope) {
          setOpen(false);
          setRows([]);
          return;
        }
        const current = await arrivals(scope);
        if (!active) return;
        setRows(current);
        if (current.length || failed || open) {
          const result = await ApiHelper.getAnonymous("/settings/public/" + church, "MembershipApi").catch(() => null);
          if (active) setReachable(!!result && typeof result === "object");
        } else setReachable(undefined);
      } catch {
        if (active) setError(true);
      }
    };
    refresh();
    const interval = setInterval(refresh, 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [scope, church, failed, open, service]));

  async function change(action: string | Arrival) {
    if (busy || !scope || SessionHelper.arrivalScope(service) !== scope) return;
    setBusy(true);
    try {
      setRows(await arrivals(scope, action));
      setError(false);
      setDigits("");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (!scope) return null;
  const status = reachable === false ? t("arrivals.offline") : reachable ? t("arrivals.online") : failed ? t("arrivals.failed") : "";
  const title = rows.length ? t("arrivals.waiting", { count: rows.length }) : t("arrivals.title");
  return (
    <View style={{ alignItems: "center" }}>
      <Button size="md" variant={status || rows.length ? "secondary" : "ghost"} label={[status, title].filter(Boolean).join(" · ")}
        onPress={() => { setDigits(phone.slice(-4)); setOpen(true); }} />
      <Sheet visible={open} onClose={() => setOpen(false)} dismissible={!busy}>
        <ScrollView style={{ maxHeight: 480 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: theme.spacing.md }}>
          <Text style={{ ...theme.type.h1, color: theme.colors.textPrimary }}>{t("arrivals.heading")}</Text>
          <Text style={{ ...theme.type.body, color: theme.colors.textPrimary }}>
            {t("arrivals.instructions")}
          </Text>
          <TextField placeholder={t("arrivals.placeholder")} value={digits} keyboardType="number-pad" maxLength={4}
            onChangeText={value => setDigits(value.replace(/\D/g, "").slice(-4))} />
          <Button label={t("arrivals.add")} disabled={digits.length !== 4 || busy} onPress={() => change(digits)} />
          {error && <Text style={{ color: theme.colors.danger }}>{t("arrivals.storage")}</Text>}
          {!!rows.length && <Text style={{ ...theme.type.body, color: theme.colors.textMuted }}>
            {t("arrivals.review")}
          </Text>}
          {rows.map(row => (
            <View key={row.at} style={{ gap: theme.spacing.sm }}>
              <Text style={{ ...theme.type.bodyLg, color: theme.colors.textPrimary }}>{new Date(row.at).toLocaleTimeString()} · ••• {row.digits}</Text>
              <Text style={{ ...theme.type.body, color: theme.colors.textMuted }}>
                {t("arrivals.expires", { time: new Date(row.at + expiry).toLocaleTimeString() })}
              </Text>
              <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
                <Button label={t("arrivals.lookup")} size="md" variant="secondary" disabled={busy} onPress={() => { setOpen(false); lookup(row.digits); }} />
                <Button label={t("arrivals.remove")} size="md" variant="ghost" disabled={busy} onPress={() => change(row)} />
              </View>
            </View>
          ))}
        </ScrollView>
        <Button label={t("arrivals.close")} size="md" variant="ghost" disabled={busy} onPress={() => setOpen(false)} />
      </Sheet>
    </View>
  );
}
