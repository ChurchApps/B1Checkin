import { ApiHelper } from "../ApiHelper";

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
  const onError = ApiHelper.onError;

  beforeEach(() => {
    ApiHelper.apiConfigs = [{ keyName: "MembershipApi", url: "http://localhost", jwt: "", permissions: [] }];
    ApiHelper.onError = jest.fn();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    ApiHelper.apiConfigs = original;
    ApiHelper.onError = onError;
  });

  it("reports HTTP errors only once", async () => {
    jest.spyOn(global, "fetch").mockResolvedValue({ ok: false, status: 500, text: async () => "failure" } as Response);
    await expect(ApiHelper.get("/test", "MembershipApi")).rejects.toThrow("HTTP 500: failure");
    expect(ApiHelper.onError).toHaveBeenCalledTimes(1);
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
