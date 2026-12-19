import { SessionHelper } from "../helpers/SessionHelper";
import React from "react";
import { useIsFocused } from "@react-navigation/native";
import { useNavigation, usePathname } from "expo-router";
import { AppState, Platform } from "react-native";
import { CachedData } from "../helpers/CachedData";

const privateRoutes = [
  "/lookup", "/household", "/checkout", "/selectGroup", "/addGuest", "/guestRegister", "/scan", "/checkinComplete"
];
let deadline = 0;
export const recordActivity = () => { deadline = Date.now() + 120000; };

export function usePrivacyTimer() {
  const navigation = useNavigation();
  const path = usePathname();
  const focused = useIsFocused();
  React.useEffect(() => {
    if (!focused) return;
    if (privateRoutes.includes(path) && ((CachedData.stationMode === "checkout" && path !== "/checkout") ||
        (CachedData.stationMode === "self" && path === "/checkout"))) {
      CachedData.clearFamily();
      navigation.reset({ index: 0, routes: [{ name: CachedData.home.slice(1) as never }] });
      return;
    }
    if (!CachedData.device) return;
    let active = true;
    let busy = false;
    const refresh = async () => {
      if (busy || !CachedData.device) return;
      busy = true;
      try {
        const changed = await SessionHelper.refreshDevice(() => active);
        if (changed && active) {
          CachedData.clearFamily();
          navigation.reset({ index: 0, routes: [{ name: (CachedData.serviceId ? CachedData.home.slice(1) : "services") as never }] });
        }
      } catch (e) {
        if (active && /HTTP 40[13]/.test(String(e))) {
          await SessionHelper.clear();
          navigation.reset({ index: 0, routes: [{ name: "login" as never }] });
        }
      } finally { busy = false; }
    };
    const timer = setInterval(refresh, 15000);
    return () => { active = false; clearInterval(timer); };
  }, [focused, navigation, path]);
  const [remaining, setRemaining] = React.useState(0);
  React.useEffect(() => {
    if (!focused || !privateRoutes.includes(path)) return;
    recordActivity();
    setRemaining(0);
    let expired = false;
    const tick = () => {
      if (expired) return;
      const seconds = Math.ceil((deadline - Date.now()) / 1000);
      if (seconds > 0) {
        setRemaining(seconds <= 15 ? seconds : 0);
        return;
      }
      expired = true;
      CachedData.clearFamily();
      navigation.reset({ index: 0, routes: [{ name: CachedData.home.slice(1) as never }] });
    };
    const timer = setInterval(tick, 500);
    const subscription = AppState.addEventListener("change", tick);
    const web = Platform.OS === "web";
    if (web) {
      document.addEventListener("pointerdown", recordActivity, true);
      document.addEventListener("keydown", recordActivity, true);
      document.addEventListener("input", recordActivity, true);
    }
    return () => {
      clearInterval(timer);
      subscription.remove();
      if (web) {
        document.removeEventListener("pointerdown", recordActivity, true);
        document.removeEventListener("keydown", recordActivity, true);
        document.removeEventListener("input", recordActivity, true);
      }
    };
  }, [focused, path, navigation]);
  return focused ? remaining : 0;
}
