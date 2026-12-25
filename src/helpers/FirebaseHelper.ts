import { Platform } from "react-native";
import analytics from "@react-native-firebase/analytics";
import { ServerHelper } from "./ServerHelper";

// Stations on a church's own server report nothing to ChurchApps analytics.
const enabled = () => Platform.OS !== "web" && !ServerHelper.isOwnServer;

export class FirebaseHelper {
  static async addAnalyticsEvent(eventName: string, dataBody: any) {
    if (!enabled()) return;
    try {
      await analytics().logEvent(eventName, dataBody);
    } catch (error) {
      console.error(`[FirebaseHelper] Error logging event ${eventName}:`, error);
    }
  }

  static async addOpenScreenEvent(screenName: string) {
    if (!enabled()) return;
    try {
      await analytics().logScreenView({ screen_name: screenName, screen_class: screenName });
    } catch (error) {
      console.error(`[FirebaseHelper] Error logging screen view ${screenName}:`, error);
    }
  }
}
