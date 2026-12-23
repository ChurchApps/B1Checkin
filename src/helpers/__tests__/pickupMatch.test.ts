import { PickupMatchHelper } from "../PickupMatchHelper";
import { HouseholdPickupInterface } from "../Interfaces";

const people: HouseholdPickupInterface[] = [
  { id: "1", name: "Grandma Edna", relationship: "Grandmother", status: "trusted" },
  { id: "2", name: "Rick Sanders", status: "notAuthorized" }
];

describe("PickupMatchHelper.isMatch", () => {
  it("matches exact and case-insensitive", () => {
    expect(PickupMatchHelper.isMatch("Rick Sanders", "Rick Sanders")).toBe(true);
    expect(PickupMatchHelper.isMatch("rick sanders", "Rick Sanders")).toBe(true);
    expect(PickupMatchHelper.isMatch("RICK SANDERS", "Rick Sanders")).toBe(true);
  });

  it("matches punctuation/spacing noise and reordered tokens", () => {
    expect(PickupMatchHelper.isMatch("Sanders, Rick", "Rick Sanders")).toBe(true);
    expect(PickupMatchHelper.isMatch("Rick  Sanders", "Rick Sanders")).toBe(true);
  });

  it("matches minor typos and partial names", () => {
    expect(PickupMatchHelper.isMatch("Rick Sander", "Rick Sanders")).toBe(true);
    expect(PickupMatchHelper.isMatch("Rik Sanders", "Rick Sanders")).toBe(true);
  });

  it("does not match unrelated names or too-short input", () => {
    expect(PickupMatchHelper.isMatch("Grandma Edna", "Rick Sanders")).toBe(false);
    expect(PickupMatchHelper.isMatch("John Smith", "Rick Sanders")).toBe(false);
    expect(PickupMatchHelper.isMatch("R", "Rick Sanders")).toBe(false);
  });
});

describe("PickupMatchHelper.isMatch in every alphabet", () => {
  const match = (typed: string, barred: string) => PickupMatchHelper.isMatch(typed, barred);

  it.each([
    ["accents", "Jose Garcia", "José García"],
    ["accents typed for a plain name", "José García", "Jose Garcia"],
    ["decomposed accents", "Jose\u0301 Garci\u0301a", "José García"],
    ["letters that do not decompose", "Soren Strasse", "Søren Straße"],
    ["Vietnamese", "Nguyen Van Duc", "Nguyễn Văn Đức"],
    ["Korean", "김민수", "김민수"],
    ["Korean with a space", "김 민수", "김민수"],
    ["Korean saved given name first", "김민수", "민수 김"],
    ["Korean with one mistyped letter", "김민주", "김민수"],
    ["Korean given name only", "민수", "김민수"],
    ["Chinese", "王小明", "王小明"],
    ["Chinese saved given name first", "王小明", "小明 王"],
    ["Chinese with a space", "王 小明", "王小明"],
    ["Russian", "иван петров", "Иван Петров"],
    ["Russian surname first", "Петров Иван", "Иван Петров"],
    ["Russian without the patronymic, surname first", "Петров Иван", "Иван Сергеевич Петров"],
    ["Russian typo", "Иван Питров", "Иван Петров"],
    ["Russian й and ё", "Андреи Семенов", "Андрей Семёнов"],
    ["Hindi", "राम कुमार", "राम कुमार"],
    ["Hindi surname first", "कुमार राम", "राम कुमार"],
    ["Hindi without the nukta", "जाकिर खान", "ज़ाकिर ख़ान"],
    ["Latin surname first without the middle name", "Sanders Rick", "Rick James Sanders"]
  ])("matches %s", (_label, typed, barred) => {
    expect(match(typed, barred)).toBe(true);
  });

  it.each([
    ["Korean", "박지호", "김민수"],
    ["Korean, same surname", "김지호", "김민수"],
    ["Chinese", "李小龙", "王小明"],
    ["Chinese, same surname", "王大伟", "王小明"],
    ["Chinese, two characters", "李伟", "王芳"],
    ["Russian", "Мария Соколова", "Иван Петров"],
    ["Hindi", "सीता शर्मा", "राम कुमार"],
    ["Hindi, short names", "राम", "रवि"],
    ["different alphabets", "Anna Lee", "김민수"]
  ])("does not match a different person: %s", (_label, typed, barred) => {
    expect(match(typed, barred)).toBe(false);
  });

  it("never matches a name made only of punctuation", () => {
    expect(match("--", "김민수")).toBe(false);
  });
});

describe("PickupMatchHelper.findNotAuthorized", () => {
  it("flags a not-authorized match", () => {
    const hit = PickupMatchHelper.findNotAuthorized("Rick Sanders", people);
    expect(hit?.id).toBe("2");
  });

  it("ignores trusted entries even on an exact name match", () => {
    expect(PickupMatchHelper.findNotAuthorized("Grandma Edna", people)).toBeNull();
  });

  it("returns null when nothing matches or list empty", () => {
    expect(PickupMatchHelper.findNotAuthorized("Mary Smith", people)).toBeNull();
    expect(PickupMatchHelper.findNotAuthorized("Rick Sanders", [])).toBeNull();
  });
});
