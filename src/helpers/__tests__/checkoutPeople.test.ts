import { checkoutPeople, reprintGroups } from "../checkoutPeople";

const visits = [{ id: "v1", personId: "a" }, { id: "v2", personId: "b" }];
const members = [{ id: "a", householdId: "h" }, { id: "b", householdId: "h" }, { id: "adult", householdId: "h" }];

it("selects one visible person per child even for multiple visits", () => {
  expect(checkoutPeople([...visits, { id: "v3", personId: "a" }], members, "h")).toEqual(members.slice(0, 2));
});

it("rejects partial, duplicated and cross-household rosters", () => {
  expect(() => checkoutPeople(visits, members.slice(0, 1), "h")).toThrow();
  expect(() => checkoutPeople(visits, [members[0], members[0]], "h")).toThrow();
  expect(() => checkoutPeople(visits, [members[0], { id: "b", householdId: "other" }], "h")).toThrow();
  expect(() => checkoutPeople([{ id: "v" }], members, "h")).toThrow();
});

it("permits a single guest without inferring that unrelated guests share a household", () => {
  const guests = [{ id: "a" }, { id: "b" }];
  expect(checkoutPeople(visits.slice(0, 1), guests)).toEqual([guests[0]]);
  expect(() => checkoutPeople(visits, guests)).toThrow();
});

it("reprints each visit with its original code and never generates one for missing data", () => {
  const first = { id: "1", securityCode: "ABC2" };
  const second = { id: "2", securityCode: "DEF3" };
  const third = { id: "3", securityCode: "ABC2" };
  const groups = reprintGroups([first, second, third]);
  expect(groups.get("ABC2")).toEqual([first, third]);
  expect(groups.get("DEF3")).toEqual([second]);
  expect(reprintGroups([first, { id: "4" }]).size).toBe(0);
  expect(reprintGroups([{ id: "4", securityCode: "AB" }]).size).toBe(0);
});
