import { ApiHelper } from "../ApiHelper";
import { ErrorHelper } from "../ErrorHelper";

jest.mock("../ErrorHelper", () => ({ ErrorHelper: { logError: jest.fn() } }));

describe("ApiHelper.isJwtExpired", () => {
  it("accepts an unpadded base64url payload containing a hyphen", () => {
    // {"name":"🏡","exp":4102444800}
    expect(ApiHelper.isJwtExpired("header.eyJuYW1lIjoi8J-PoSIsImV4cCI6NDEwMjQ0NDgwMH0.signature")).toBe(false);
  });

  it("distinguishes expiration at the epoch from no expiry", () => {
    expect(ApiHelper.isJwtExpired("header.eyJleHAiOjB9.signature")).toBe(true);
    expect(ApiHelper.isJwtExpired("header.e30.signature")).toBe(false);
  });
});

describe("API failures", () => {
  const original = ApiHelper.apiConfigs;

  beforeEach(() => {
    ApiHelper.apiConfigs = [{ keyName: "MembershipApi", url: "http://localhost", jwt: "", permissions: [] }];
    (ErrorHelper.logError as jest.Mock).mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    ApiHelper.apiConfigs = original;
  });

  it("reports HTTP errors only once", async () => {
    jest.spyOn(global, "fetch").mockResolvedValue({ ok: false, status: 500, text: async () => "failure" } as Response);
    await expect(ApiHelper.get("/test", "MembershipApi")).rejects.toThrow("HTTP 500: failure");
    expect(ErrorHelper.logError).toHaveBeenCalledTimes(1);
  });

  it("keeps names and phone numbers out of the error log", async () => {
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("Network request failed"));
    await expect(ApiHelper.get("/people/search/phone?number=5550101", "MembershipApi")).rejects.toThrow();
    expect(ErrorHelper.logError).toHaveBeenCalledWith("ApiHelper", "Request failed: http://localhost/people/search/phone - Network request failed");
  });

  it("sends the token only on authenticated requests", async () => {
    const fetched = jest.spyOn(global, "fetch").mockResolvedValue({ ok: true, status: 200, text: async () => "" } as Response);
    ApiHelper.setDefaultPermissions("header.e30.signature");
    expect(await ApiHelper.post("/visits", [1], "MembershipApi")).toEqual({});
    await ApiHelper.postAnonymous("/users/login", {}, "MembershipApi");
    const [signedIn, anonymous] = fetched.mock.calls.map(([, options]) => options);
    expect(signedIn).toMatchObject({ method: "POST", body: "[1]", headers: { Authorization: "Bearer header.e30.signature", "Content-Type": "application/json" } });
    expect(anonymous?.headers).not.toHaveProperty("Authorization");
  });

  it("keeps the timeout active while the body is downloading", async () => {
    jest.useFakeTimers();
    jest.spyOn(global, "fetch").mockImplementation(async (_, options) => ({
      ok: true,
      text: () => new Promise((_, reject) => options?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))
    } as Response));
    const result = expect(ApiHelper.get("/test", "MembershipApi")).rejects.toThrow("aborted");
    await jest.advanceTimersByTimeAsync(ApiHelper.requestTimeoutMs);
    await result;
  });
});
