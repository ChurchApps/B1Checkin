import AsyncStorage from "@react-native-async-storage/async-storage";
import { forgetArrivals } from "./Arrivals";
import { CachedData } from "./CachedData";
import { ApiHelper } from "./ApiHelper";
import { LoginResponseInterface, LoginUserChurchInterface } from "./Interfaces";

const JWT_KEY = "userJwt";
// ponytail: store builds on runtime 2.1.0 predate expo-secure-store; a hard import crashes them at launch. Drop once runtimeVersion is bumped.
let SecureStore: typeof import("expo-secure-store") | null = null;
try { SecureStore = require("expo-secure-store"); } catch { SecureStore = null; }
const secure = async () => (SecureStore && (await SecureStore.isAvailableAsync())) ? SecureStore : null;
const LEFTOVER = ["@Password", "@Login", "@Email", "@UserChurches"];

export class SessionHelper {
  static churches: LoginUserChurchInterface[] = [];

  private static staffId = "";

  static arrivalScope(serviceId: string) {
    const church = CachedData.userChurch?.church?.id;
    const config = ApiHelper.getConfig("MembershipApi");
    if (CachedData.stationMode !== "manned" || !this.staffId || !church || !serviceId || !config?.jwt ||
        !config.url || ApiHelper.isJwtExpired(config.jwt)) return "";
    return JSON.stringify([config.url, this.staffId, church, serviceId]);
  }

  static filterChurches(churches?: LoginUserChurchInterface[]) {
    return churches?.filter(uc => uc.apis?.some(api => api.keyName === "AttendanceApi" && api.permissions?.some(p => p.contentType === "Attendance" && (p.action === "Checkin" || p.action === "Edit")))) || [];
  }

  static async save(userJwt: string, email: string, churches: LoginUserChurchInterface[], staffId = "") {
    this.staffId = staffId;
    this.churches = churches;
    await (await secure())?.setItemAsync(JWT_KEY, userJwt);
    await AsyncStorage.multiRemove(["@Password", "@UserChurches"]);
    await AsyncStorage.multiSet([["@Login", "true"], ["@Email", email]]);
  }

  static async clear() {
    const api = ApiHelper.getConfig("MembershipApi")?.url;
    const id = this.staffId;
    this.staffId = "";
    this.churches = [];
    ApiHelper.clearPermissions();
    CachedData.stationMode = "self";
    CachedData.householdMembers = [];
    CachedData.existingVisits = [];
    CachedData.pendingVisits = [];
    CachedData.userChurch = null;
    if (api && id) {
      await forgetArrivals(api, id).catch(() => {
      // A storage failure must never prevent credential revocation.
        console.warn("Unable to remove the local waiting list.");
      });
    }
    await (await secure())?.deleteItemAsync(JWT_KEY);
    await AsyncStorage.multiRemove([...LEFTOVER, "@StationMode"]);
  }

  static async restore(): Promise<LoginUserChurchInterface[] | null> {
    const jwt = await (await secure())?.getItemAsync(JWT_KEY);
    if (jwt) {
      const churches = await this.loginWithJwt(jwt);
      if (churches) return churches;
    }

    const leftover = await AsyncStorage.multiGet(["@Email", "@Password"]);
    const email = leftover[0][1];
    const password = leftover[1][1];
    await AsyncStorage.multiRemove(["@Password", "@UserChurches"]);
    if (email && password) {
      try {
        const data: LoginResponseInterface = await ApiHelper.postAnonymous("/users/login", { email, password }, "MembershipApi");
        if (!data.errors?.length && data.user?.jwt) {
          const churches = this.filterChurches(data.userChurches);
          await this.save(data.user.jwt, email, churches, data.user.id);
          return churches;
        }
      } catch {
        return null;
      }
    }
    return null;
  }

  private static async loginWithJwt(jwt: string): Promise<LoginUserChurchInterface[] | null> {
    try {
      const data: LoginResponseInterface = await ApiHelper.postAnonymous("/users/login", { jwt }, "MembershipApi");
      if (data.errors?.length || !data.user?.jwt) return null;
      const churches = this.filterChurches(data.userChurches);
      await this.save(data.user.jwt, data.user.email || (await AsyncStorage.getItem("@Email")) || "", churches, data.user.id);
      return churches;
    } catch {
      return null;
    }
  }
}
