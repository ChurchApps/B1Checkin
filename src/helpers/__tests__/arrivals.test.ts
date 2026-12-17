import { arrivals, expiry, maxWaiting, updateQueue } from "../Arrivals";
import { endpoint } from "../SelfHost";

test("retains leading zeros and separates families sharing a suffix", () => {
  const a = updateQueue([], "1", "0123", 100);
  const both = updateQueue(a, "1", "0123", 120);
  expect(both.length).toBe(2);
  expect(updateQueue(both, "1", a[0], 150)).toEqual([{ scope: "1", digits: "0123", at: 120 }]);
  expect(updateQueue(both, "2", a[0], 150)).toEqual(both);
});

test("removes expired and future entries on access", () => {
  const rows = updateQueue([], "a", "0101", 101);
  expect(updateQueue(rows, "a", undefined, 100)).toEqual([]);
  expect(updateQueue(rows, "a", undefined, 101 + expiry)).toEqual([]);
});

test("never retains full phone numbers or silently drops an entry", () => {
  expect(() => updateQueue([], "a", "1234567890")).toThrow();
  expect(() => updateQueue([], "", "1234")).toThrow();
  const full = Array(maxWaiting).fill({ scope: "a", digits: "0101", at: Date.now() });
  expect(() => updateQueue(full, "a", "0102")).toThrow();
});

test("serializes simultaneous writes and isolates service queues", async () => {
  await Promise.all([arrivals("a", "0101"), arrivals("b", "0102"), arrivals("a", "0103")]);
  expect((await arrivals("a")).map(row => row.digits)).toEqual(["0101", "0103"]);
  expect((await arrivals("b")).map(row => row.digits)).toEqual(["0102"]);
});

test("self-host endpoints require HTTPS outside loopback", () => {
  expect(endpoint("https://church.example/api/")).toBe("https://church.example/api");
  expect(endpoint("http://127.0.0.1:9090")).toBe("http://127.0.0.1:9090");
  for (const url of [undefined, "http://church.example", "https://user:pw@host", "https://host/?token=secret"]) {
    expect(() => endpoint(url)).toThrow();
  }
});
