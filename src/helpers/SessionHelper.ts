import AsyncStorage from "@react-native-async-storage/async-storage";
import { forgetArrivals } from "./Arrivals";
import { CachedData } from "./CachedData";
import { ApiHelper } from "./ApiHelper";
import { LoginResponseInterface, LoginUserChurchInterface } from "./Interfaces";

const DEVICE_KEY = "stationCredentials";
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
    await (await secure())?.deleteItemAsync(DEVICE_KEY);
    this.staffId = staffId;
    this.churches = churches;
    await (await secure())?.setItemAsync(JWT_KEY, userJwt);
    await AsyncStorage.multiRemove(["@Password", "@UserChurches"]);
    await AsyncStorage.multiSet([["@Login", "true"], ["@Email", email]]);
  }

  // Exchange the operator session for a revocable station identity. Never store
  // a device credential in AsyncStorage or browser local storage.
  static async enroll(name: string) {
    const store = await secure();
    const church = CachedData.userChurch?.church;
    const api = ApiHelper.getConfig("MembershipApi")?.url;
    if (!church?.id || !api) throw new Error("Select a church first");
    const registration = await ApiHelper.post("/apiKeys/stations", { name, mode: CachedData.stationMode }, "MembershipApi");
    if (!registration?.key || !registration.id) throw new Error("Registration failed");
    if (store) {
      await store.deleteItemAsync(JWT_KEY);
      await store.setItemAsync(DEVICE_KEY, JSON.stringify({ api, church, key: registration.key, id: registration.id }));
    }
    await AsyncStorage.multiRemove(LEFTOVER);
    this.useDevice(church, registration.key, registration);
  }

  private static useDevice(church: NonNullable<LoginUserChurchInterface["church"]>, key: string, device: { id: string; name: string; mode: typeof CachedData.stationMode }) {
    ApiHelper.clearPermissions();
    ApiHelper.setDefaultPermissions(key);
    CachedData.device = { id: device.id, name: device.name };
    CachedData.stationMode = device.mode;
    CachedData.userChurch = { church };
    this.staffId = device.id;
    this.churches = [CachedData.userChurch];
    CachedData.clearFamily();
  }

  static async refreshDevice(current = () => true) {
    const device = CachedData.device;
    if (!device) return false;
    const info = await ApiHelper.get("/apiKeys/station", "MembershipApi");
    if (!current() || CachedData.device !== device) return false;
    if (info?.id !== device.id || info.churchId !== CachedData.userChurch?.church?.id) throw new Error("Station unavailable");
    const changed = info.mode !== CachedData.stationMode;
    CachedData.stationMode = info.mode;
    CachedData.device.name = info.name;
    return changed;
  }

  static async clear() {
    const api = ApiHelper.getConfig("MembershipApi")?.url;
    const id = this.staffId;
    this.staffId = "";
    this.churches = [];
    ApiHelper.clearPermissions();
    CachedData.stationMode = "self";
    CachedData.clearFamily();
    CachedData.device = undefined;
    CachedData.serviceId = "";
    CachedData.userChurch = null;
    if (api && id) {
      await forgetArrivals(api, id).catch(() => {
      // A storage failure must never prevent credential revocation.
        console.warn("Unable to remove the local waiting list.");
      });
    }
    await (await secure())?.deleteItemAsync(JWT_KEY);
    await (await secure())?.deleteItemAsync(DEVICE_KEY);
    await AsyncStorage.multiRemove([...LEFTOVER, "@StationMode"]);
  }

  // Signing out hands the station over: the next account must not inherit this church's PIN, look or selection.
  static async signOut() {
    await this.clear();
    CachedData.churchAppearance = null;
    CachedData.kioskPin = "";
    await AsyncStorage.multiRemove(["@SelectedChurchId", "@ChurchAppearance", "@CheckinTheme", "@KioskPIN"]);
  }

  // Only an answer from the Api can end a saved session. "offline" means nothing was decided and the
  // saved credential is untouched: signing in would erase a station's registration.
  static async restore(): Promise<LoginUserChurchInterface[] | null | "offline"> {
    const store = await secure();
    const raw = await store?.getItemAsync(DEVICE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved.api !== ApiHelper.getConfig("MembershipApi")?.url) return null;
      ApiHelper.setDefaultPermissions(saved.key);
      try {
        const info = await ApiHelper.get("/apiKeys/station", "MembershipApi");
        // A Wi-Fi sign-in page also answers with success, but not with a station.
        if (!info?.id) throw new Error("Unexpected response");
        if (info.id !== saved.id || info.churchId !== saved.church.id) throw new Error("Station unavailable");
        this.useDevice(saved.church, saved.key, info);
        return this.churches;
      } catch (e) {
        ApiHelper.clearPermissions();
        if (/HTTP 40[13]/.test(String(e))) await store?.deleteItemAsync(DEVICE_KEY);
        else if (!/Station unavailable/.test(String(e))) return "offline";
        return null;
      }
    }
    const jwt = await store?.getItemAsync(JWT_KEY);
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

  private static async loginWithJwt(jwt: string): Promise<LoginUserChurchInterface[] | null | "offline"> {
    let data: LoginResponseInterface;
    try {
      data = await ApiHelper.postAnonymous("/users/login", { jwt }, "MembershipApi");
    } catch (e) {
      return /HTTP 4\d\d/.test(String(e)) ? null : "offline";
    }
    if (typeof data !== "object") return "offline";
    try {
      if (data.errors?.length || !data.user?.jwt) return null;
      const churches = this.filterChurches(data.userChurches);
      await this.save(data.user.jwt, data.user.email || (await AsyncStorage.getItem("@Email")) || "", churches, data.user.id);
      return churches;
    } catch {
      return null;
    }
  }
}
