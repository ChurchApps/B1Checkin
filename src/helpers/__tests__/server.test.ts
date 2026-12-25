import AsyncStorage from "@react-native-async-storage/async-storage";
import analytics from "@react-native-firebase/analytics";
import { ApiHelper } from "../ApiHelper";
import { EnvironmentHelper } from "../EnvironmentHelper";
import { FirebaseHelper } from "../FirebaseHelper";
import { GuestRegisterHelper } from "../GuestRegisterHelper";
import { ServerHelper } from "../ServerHelper";

const health = (modules: string[]) => ({ json: async () => ({ status: "healthy", modules }) }) as Response;
const page = { json: async () => { throw new SyntaxError("Unexpected token <"); } } as unknown as Response;

// Answers each address in the map and refuses every other one.
const serve = (answers: Record<string, Response>) => jest.spyOn(global, "fetch").mockImplementation(async url => {
  const answer = answers[String(url)];
  if (!answer) throw new TypeError("Network request failed");
  return answer;
});

beforeEach(async () => {
  await AsyncStorage.clear();
  ServerHelper.address = "";
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

describe("ServerHelper.parse", () => {
  it.each([
    ["church.example.org/api/", "https://church.example.org/api"],
    ["  https://church.example.org/api/health?x=1 ", "https://church.example.org/api"],
    ["https://api.church.example.org:8443/membership", "https://api.church.example.org:8443"],
    ["http://localhost:8084", "http://localhost:8084"]
  ])("reads %s", (typed, api) => expect(ServerHelper.parse(typed)).toBe(api));

  it.each(["", "http://church.example.org", "ftp://church.example.org", "https://user:pass@church.example.org", "not an address"])("refuses %p", typed => {
    expect(() => ServerHelper.parse(typed)).toThrow(expect.objectContaining({ problem: "invalid" }));
  });
});

describe("ServerHelper.find", () => {
  it("finds the API under /api when someone types their site's address", async () => {
    serve({ "https://church.example.org/health": page, "https://church.example.org/api/health": health(["membership", "attendance"]) });
    expect(await ServerHelper.find("church.example.org")).toBe("https://church.example.org/api");
  });

  it("tells a website or another API apart from no answer at all", async () => {
    serve({ "https://church.example.org/health": page });
    await expect(ServerHelper.find("church.example.org")).rejects.toMatchObject({ problem: "notB1" });
    serve({ "https://church.example.org/api/health": health(["lessons"]) });
    await expect(ServerHelper.find("church.example.org/api")).rejects.toMatchObject({ problem: "notB1" });
    serve({});
    await expect(ServerHelper.find("church.example.org")).rejects.toMatchObject({ problem: "unreachable" });
  });
});

describe("a station on its own server", () => {
  const urls = () => ApiHelper.apiConfigs.map(config => config.url);

  it("uses ChurchApps until an address is saved, and again once it is removed", async () => {
    await EnvironmentHelper.init();
    expect(urls()).toEqual(["https://api.churchapps.org/membership", "https://api.churchapps.org/attendance"]);

    await ServerHelper.save("https://church.example.org/api");
    ServerHelper.address = "";
    await EnvironmentHelper.init();
    expect(urls()).toEqual(["https://church.example.org/api/membership", "https://church.example.org/api/attendance"]);
    expect(EnvironmentHelper.ContentRoot).toBe("https://church.example.org/api/content");

    await ServerHelper.save("");
    await EnvironmentHelper.init();
    expect(urls()[0]).toBe("https://api.churchapps.org/membership");
    expect(EnvironmentHelper.ContentRoot).toBe("https://content.churchapps.org");
  });

  it("sends no analytics to ChurchApps and does not offer the hosted guest form", async () => {
    await FirebaseHelper.addOpenScreenEvent("Lookup");
    expect(analytics().logScreenView).toHaveBeenCalledTimes(1);
    expect(GuestRegisterHelper.isAvailable).toBe(true);

    await ServerHelper.save("https://church.example.org/api");
    await FirebaseHelper.addOpenScreenEvent("Lookup");
    expect(analytics().logScreenView).toHaveBeenCalledTimes(1);
    expect(GuestRegisterHelper.isAvailable).toBe(false);
  });
});
