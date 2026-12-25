import { Platform } from "react-native";
import { router } from "expo-router";
import RNRestart from "react-native-restart";

// Leaves every kiosk screen behind so nothing from the last session can be reached with Back.
export function returnToLogin() {
  if (Platform.OS === "web") return window.location.replace("/");
  if (router.canDismiss()) router.dismissAll();
  router.replace("/login");
}

export function restartApp() {
  if (Platform.OS === "web") window.location.replace("/");
  else RNRestart.Restart();
}
