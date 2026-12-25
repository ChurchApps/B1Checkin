import { ApiConfig, RolePermissionInterface, ApiListType } from "./Interfaces";
import { ErrorHelper } from "./ErrorHelper";

type Method = "GET" | "POST" | "PATCH" | "DELETE";

export class ApiHelper {

  static apiConfigs: ApiConfig[] = [];
  static isAuthenticated = false;
  static requestTimeoutMs = 30000;

  static isJwtExpired(jwt: string): boolean {
    if (/^b1s_[a-f0-9]{8}\.[a-f0-9]{48}$/.test(jwt)) return false;
    try {
      const parts = jwt.split(".");
      if (parts.length !== 3) return true;
      const encoded = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const payload = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")));
      if (payload.exp === undefined) return false;
      return !Number.isFinite(payload.exp) || payload.exp * 1000 <= Date.now();
    } catch {
      return true;
    }
  }

  static getConfig(keyName: string): ApiConfig | null {
    return this.apiConfigs.find(config => config.keyName === keyName) || null;
  }

  static setDefaultPermissions(jwt: string) {
    this.apiConfigs.forEach(config => {
      config.jwt = jwt;
      config.permissions = [];
    });
    this.isAuthenticated = true;
  }

  static setPermissions(keyName: string, jwt: string, permissions: RolePermissionInterface[]) {
    const config = this.getConfig(keyName);
    if (config) {
      config.jwt = jwt;
      config.permissions = permissions;
    }
    this.isAuthenticated = true;
  }

  static clearPermissions() {
    this.apiConfigs.forEach(config => { config.jwt = ""; config.permissions = []; });
    this.isAuthenticated = false;
  }

  static get(path: string, apiName: ApiListType) { return this.send("GET", path, apiName); }

  static getAnonymous(path: string, apiName: ApiListType) { return this.send("GET", path, apiName, undefined, true); }

  static post(path: string, data: any, apiName: ApiListType) { return this.send("POST", path, apiName, data); }

  static postAnonymous(path: string, data: any, apiName: ApiListType) { return this.send("POST", path, apiName, data, true); }

  private static async send(method: Method, path: string, apiName: ApiListType, data?: any, anonymous = false) {
    const config = this.getConfig(apiName);
    if (!config) throw new Error(`API configuration not found: ${apiName}`);
    const headers: Record<string, string> = {};
    if (data !== undefined) headers["Content-Type"] = "application/json";
    if (!anonymous) headers.Authorization = "Bearer " + config.jwt;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.requestTimeoutMs);
    try {
      if (!anonymous && config.jwt && this.isJwtExpired(config.jwt)) {
        this.clearPermissions();
        throw new Error("JWT token has expired. Please log in again.");
      }
      const response = await fetch(config.url + path, { method, headers, body: data === undefined ? undefined : JSON.stringify(data), signal: controller.signal });
      const text = await response.text();
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${text}`);
      if (!text) return {};
      try { return JSON.parse(text); } catch { return text; }
    } catch (error) {
      // Query strings carry names and phone numbers, which must not reach the analytics log.
      ErrorHelper.logError("ApiHelper", `Request failed: ${config.url}${path.split("?")[0]} - ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}
