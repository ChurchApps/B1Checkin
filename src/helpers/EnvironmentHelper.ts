import { roots } from "./SelfHost";
import { ApiHelper } from "./ApiHelper";
import { ServerHelper } from "./ServerHelper";

interface Server { api: string; content: string; }

// None of these values are secret.
const PROD: Server = { api: "https://api.churchapps.org", content: "https://content.churchapps.org" };
const STAGING: Server = { api: "https://api.staging.churchapps.org", content: "https://content.staging.churchapps.org" };
// 127.0.0.1 (not localhost): browsers may resolve localhost to ::1 while the Api listens on IPv4 only
const DEV: Server = { api: "http://127.0.0.1:8084", content: STAGING.content };

export class EnvironmentHelper {
  static ContentRoot = "";

  static builtIn(): Server {
    switch (process.env.EXPO_PUBLIC_STAGE) {
      case "selfhost": return roots();
      case "dev": return DEV;
      case "staging": return STAGING;
      default: return PROD;
    }
  }

  static async init() {
    await ServerHelper.load();
    this.connect();
  }

  // A self-hosted API serves its own files under /content.
  static connect() {
    const own = ServerHelper.address;
    const { api, content } = !own ? this.builtIn() : own === PROD.api ? PROD : { api: own, content: own + "/content" };
    this.ContentRoot = content;
    ApiHelper.apiConfigs = [
      { keyName: "MembershipApi", url: api + "/membership", jwt: "", permissions: [] },
      { keyName: "AttendanceApi", url: api + "/attendance", jwt: "", permissions: [] }
    ];
  }
}
