import AsyncStorage from "@react-native-async-storage/async-storage";
import { ApiHelper } from "../ApiHelper";
import { loadLabelTemplates } from "../loadLabelTemplates";

jest.mock("../ApiHelper", () => ({ ApiHelper: { get: jest.fn() } }));

afterEach(async () => {
  jest.restoreAllMocks();
  await AsyncStorage.clear();
});

it("only uses offline templates from the same church", async () => {
  const templates = [{ id: "saved" }];
  jest.mocked(ApiHelper.get).mockResolvedValueOnce(templates).mockRejectedValue(new Error("offline"));
  await loadLabelTemplates("one");
  expect(await loadLabelTemplates("two")).toEqual([]);
  expect(await loadLabelTemplates()).toEqual([]);
  expect(await loadLabelTemplates("one")).toEqual(templates);
});

it("keeps fresh templates when the cache is full", async () => {
  const templates = [{ id: "fresh" }];
  jest.mocked(ApiHelper.get).mockResolvedValueOnce(templates);
  jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(new Error("storage full"));
  expect(await loadLabelTemplates("one")).toEqual(templates);
});
