import { findHouseholdGuest } from "../GuestMatchHelper";
import { PersonInterface } from "../Interfaces";

const person = (id: string, first: string, last: string, householdId = "home", membershipStatus = "Guest"): PersonInterface =>
  ({ id, householdId, membershipStatus, name: { first, last, display: first + " " + last } });

describe("findHouseholdGuest", () => {
  it("reuses an exact name in the same household, ignoring case and spacing", () => {
    expect(findHouseholdGuest(" ann ", "SMITH", "home", [person("1", "Ann", "Smith")])?.id).toBe("1");
  });

  it("never reuses a partial match", () => {
    expect(findHouseholdGuest("Ann", "Smith", "home", [person("1", "Joann", "Smith"), person("2", "Ann", "Smithson")])).toBeNull();
  });

  it("never reuses the same name from another household", () => {
    expect(findHouseholdGuest("Ann", "Smith", "home", [person("1", "Ann", "Smith", "other")])).toBeNull();
    expect(findHouseholdGuest("Ann", "Smith", "", [person("1", "Ann", "Smith", "")])).toBeNull();
  });

  it("does not check in a deceased person with the same name", () => {
    expect(findHouseholdGuest("Ann", "Smith", "home", [person("1", "Ann", "Smith", "home", "Deceased")])).toBeNull();
  });
});
