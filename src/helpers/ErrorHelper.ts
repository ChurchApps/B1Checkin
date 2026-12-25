import { FirebaseHelper } from "./FirebaseHelper";

export class ErrorHelper {
  static logError(source: string, message: string) {
    console.error(`[${source}] ${message}`);
    FirebaseHelper.addAnalyticsEvent("Error", { source, message });
  }
}
