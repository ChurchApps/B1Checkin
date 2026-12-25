import { arrivals, arrivalCounts } from "../Arrivals";
import { CachedData } from "../CachedData";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { SessionHelper } from "../SessionHelper";
import { ApiHelper } from "../ApiHelper";

jest.mock("../ApiHelper", () => ({ ApiHelper: { get: jest.fn(), setDefaultPermissions: jest.fn(), postAnonymous: jest.fn(), getConfig: jest.fn(() => ({ url: "local", jwt: "active" })), isJwtExpired: jest.fn(() => false), clearPermissions: jest.fn() } }));

const church = { church: { id: "1", name: "Demo" }, apis: [{ keyName: "MembershipApi", jwt: "church.jwt", permissions: [] }, { keyName: "AttendanceApi", jwt: "attendance.jwt", permissions: [{ contentType: "Attendance", action: "Checkin" }] }] };
const withAttendance = (id: string, action: string) => ({ church: { id, name: id }, apis: [{ keyName: "AttendanceApi", jwt: "a.jwt", permissions: [{ contentType: "Attendance", action }] }] });

beforeEach(async () => {
  SessionHelper.churches = [];
  await AsyncStorage.clear();
  await SecureStore.deleteItemAsync("userJwt");
  jest.clearAllMocks();
});

describe("SessionHelper", () => {
  // ChurchAppsSupport#1426: being in a role is not enough to run the kiosk.
  it("keeps only churches where the account has Check-in or Attendance Edit", () => {
    const checkin = withAttendance("checkin", "Checkin");
    const edit = withAttendance("edit", "Edit");
    const viewOnly = withAttendance("viewOnly", "View");
    const otherRole = { church: { id: "giving", name: "giving" }, apis: [{ keyName: "GivingApi", jwt: "g.jwt", permissions: [{ contentType: "Donations", action: "Checkin" }] }] };
    const noApis = { church: { id: "none", name: "none" }, apis: [] };
    expect(SessionHelper.filterChurches([checkin, edit, viewOnly, otherRole, noApis])).toEqual([checkin, edit]);
  });

  it("drops a church without Check-in when a stored session is restored", async () => {
    await SecureStore.setItemAsync("userJwt", "user.jwt");
    (ApiHelper.postAnonymous as jest.Mock).mockResolvedValue({ user: { email: "staff@b1.church", jwt: "fresh.jwt" }, userChurches: [withAttendance("viewOnly", "View")] });
    expect(await SessionHelper.restore()).toEqual([]);
  });

  it("saves the user jwt in SecureStore and never writes @Password", async () => {
    await AsyncStorage.setItem("@Password", "leftover");
    await SessionHelper.save("user.jwt", "staff@b1.church", [church]);
    expect(await SecureStore.getItemAsync("userJwt")).toBe("user.jwt");
    expect(await AsyncStorage.getItem("@Password")).toBeNull();
    expect(await AsyncStorage.getItem("@UserChurches")).toBeNull();
    expect(await AsyncStorage.getItem("@Email")).toBe("staff@b1.church");
    expect(SessionHelper.churches).toEqual([church]);
  });

  it("restores by exchanging the stored jwt, not a password", async () => {
    await SecureStore.setItemAsync("userJwt", "user.jwt");
    (ApiHelper.postAnonymous as jest.Mock).mockResolvedValue({ user: { email: "staff@b1.church", jwt: "fresh.jwt" }, userChurches: [church] });
    const churches = await SessionHelper.restore();
    expect(churches).toEqual([church]);
    expect(ApiHelper.postAnonymous).toHaveBeenCalledWith("/users/login", { jwt: "user.jwt" }, "MembershipApi");
    expect(await SecureStore.getItemAsync("userJwt")).toBe("fresh.jwt");
  });

  it("migrates a leftover plaintext password then deletes it", async () => {
    await AsyncStorage.multiSet([["@Email", "staff@b1.church"], ["@Password", "secret"], ["@UserChurches", "[{}]"]]);
    (ApiHelper.postAnonymous as jest.Mock).mockResolvedValue({ user: { email: "staff@b1.church", jwt: "user.jwt" }, userChurches: [church] });
    const churches = await SessionHelper.restore();
    expect(churches).toEqual([church]);
    expect(ApiHelper.postAnonymous).toHaveBeenCalledWith("/users/login", { email: "staff@b1.church", password: "secret" }, "MembershipApi");
    expect(await AsyncStorage.getItem("@Password")).toBeNull();
    expect(await AsyncStorage.getItem("@UserChurches")).toBeNull();
    expect(await SecureStore.getItemAsync("userJwt")).toBe("user.jwt");
  });

  it("clears the jwt and leftover credential keys", async () => {
    await SessionHelper.save("user.jwt", "staff@b1.church", [church]);
    await SessionHelper.clear();
    expect(await SecureStore.getItemAsync("userJwt")).toBeNull();
    expect(await AsyncStorage.getItem("@Email")).toBeNull();
    expect(SessionHelper.churches).toEqual([]);
  });
});

describe("a station that starts before the network", () => {
  const saved = JSON.stringify({ api: "local", church: { id: "1", name: "Demo" }, key: "station-key", id: "station-1" });
  beforeEach(() => SecureStore.setItemAsync("stationCredentials", saved));
  afterEach(async () => {
    await SecureStore.deleteItemAsync("stationCredentials");
    CachedData.device = undefined;
  });

  it.each([
    ["no network", () => Promise.reject(new TypeError("Network request failed"))],
    ["a server error", () => Promise.reject(new Error("HTTP 503: Unavailable"))],
    ["a Wi-Fi sign-in page", () => Promise.resolve("<html></html>")]
  ])("keeps its registration through %s and restores on retry", async (_label, answer) => {
    (ApiHelper.get as jest.Mock).mockImplementationOnce(answer);
    expect(await SessionHelper.restore()).toBe("offline");
    expect(await SecureStore.getItemAsync("stationCredentials")).toBe(saved);
    (ApiHelper.get as jest.Mock).mockResolvedValueOnce({ id: "station-1", churchId: "1", name: "Entrance", mode: "self" });
    expect(await SessionHelper.restore()).toEqual([{ church: { id: "1", name: "Demo" } }]);
    expect(CachedData.device?.id).toBe("station-1");
  });

  it.each(["401", "403"])("goes to login when the server rejects it with %s", async status => {
    (ApiHelper.get as jest.Mock).mockRejectedValueOnce(new Error("HTTP " + status + ": {}"));
    expect(await SessionHelper.restore()).toBeNull();
    expect(await SecureStore.getItemAsync("stationCredentials")).toBeNull();
  });
});

it("keeps a staff session through a network failure but not a rejected login", async () => {
  await SecureStore.setItemAsync("userJwt", "user.jwt");
  (ApiHelper.postAnonymous as jest.Mock).mockRejectedValueOnce(new TypeError("Network request failed"));
  expect(await SessionHelper.restore()).toBe("offline");
  expect(await SecureStore.getItemAsync("userJwt")).toBe("user.jwt");
  (ApiHelper.postAnonymous as jest.Mock).mockRejectedValueOnce(new Error("HTTP 401: {}"));
  expect(await SessionHelper.restore()).toBeNull();
});

test("staff recovery is scoped to the signed-in user, API, church and service and is cleared on logout", async () => {
  await SessionHelper.save("user.jwt", "staff@b1.church", [church], "staff-1");
  CachedData.userChurch = church;
  CachedData.stationMode = "self";
  expect(SessionHelper.arrivalScope("first")).toBe("");
  CachedData.stationMode = "manned";
  const first = SessionHelper.arrivalScope("first");
  const second = SessionHelper.arrivalScope("second");
  await arrivals(first, "0123");
  await arrivals(second, "4567");
  expect(await arrivalCounts([first, second])).toEqual(new Map([[first, 1], [second, 1]]));
  (ApiHelper.isJwtExpired as jest.Mock).mockReturnValueOnce(true);
  expect(SessionHelper.arrivalScope("first")).toBe("");
  CachedData.userChurch = withAttendance("different", "Checkin");
  expect(await arrivals(SessionHelper.arrivalScope("first"))).toEqual([]);
  CachedData.userChurch = church;
  await SessionHelper.save("other.jwt", "other@b1.church", [church], "staff-2");
  const other = SessionHelper.arrivalScope("first");
  expect(await arrivals(other)).toEqual([]);
  await arrivals(other, "1234");
  await SessionHelper.clear();
  expect(await arrivals(other)).toEqual([]);
  expect(await arrivalCounts([first])).toEqual(new Map([[first, 1]]));
  expect(CachedData.stationMode).toBe("self");
  expect(SessionHelper.arrivalScope("first")).toBe("");
  await SessionHelper.save("user.jwt", "staff@b1.church", [church], "staff-1");
  await SessionHelper.clear();
  expect(await arrivalCounts([first, second])).toEqual(new Map());
});

it("signing out leaves nothing of the last church on the station", async () => {
  await AsyncStorage.multiSet([["@KioskPIN", "2468"], ["@SelectedChurchId", "1"], ["@ChurchAppearance", "{}"], ["@CheckinTheme", "{}"], ["@Printer", "{}"]]);
  await SecureStore.setItemAsync("userJwt", "user.jwt");
  CachedData.kioskPin = "2468";
  await SessionHelper.signOut();
  expect(await SecureStore.getItemAsync("userJwt")).toBeNull();
  expect(CachedData.kioskPin).toBe("");
  expect(await AsyncStorage.getAllKeys()).toEqual(["@Printer"]);
});
