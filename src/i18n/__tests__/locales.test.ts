import fs from "fs";
import path from "path";
import i18n from "../index";

type Texts = Record<string, any>;
const dir = path.join(__dirname, "..", "locales");
const flatten = (texts: Texts, prefix = ""): Record<string, string> =>
  Object.entries(texts).reduce((all, [k, v]) => ({ ...all, ...(typeof v === "string" ? { [prefix + k]: v } : flatten(v, prefix + k + ".")) }), {});
const read = (file: string) => flatten(JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")));
const en = read("en.json");
const placeholders = (text = "") => (text.match(/{{\w+}}/g) || []).sort();

// Texting parents moved to B1Admin; these strings are left over and no screen shows them.
const unused = /^(admin|checkout)\.(page|noProvider|broadcast|emergencyBroadcast)/;
const keys = Object.keys(en).filter(k => !unused.test(k));

describe.each(fs.readdirSync(dir).filter(f => f.endsWith(".json") && f !== "en.json"))("%s", file => {
  const texts = read(file);
  const language = file.replace(".json", "");

  it("is offered", () => {
    expect(i18n.hasResourceBundle(language, "translation")).toBe(true);
  });

  it("translates every phrase and keeps its placeholders", () => {
    for (const key of keys) {
      expect([key, texts[key]]).toEqual([key, expect.stringMatching(/\S/)]);
      expect([key, placeholders(texts[key])]).toEqual([key, placeholders(en[key])]);
      // A sentence identical to the English one was never translated.
      if (en[key].split(" ").length > 2) expect([key, texts[key]]).not.toEqual([key, en[key]]);
    }
  });

  it("has every plural form its language needs", () => {
    for (const base of ["lookup.resultsFound", "selectGroup.groupCount"]) {
      for (const count of [1, 2, 5, 21]) {
        const form = new Intl.PluralRules(language).select(count);
        expect([base, form, texts[`${base}_${form}`]]).toEqual([base, form, expect.stringContaining("{{count}}")]);
      }
    }
  });
});

const languageFor = (languageCode: string) => {
  let language = "";
  jest.isolateModules(() => {
    jest.doMock("expo-localization", () => ({ getLocales: () => [{ languageCode }] }));
    language = require("../index").default.language;
  });
  return language;
};

it.each(["cs", "nl", "ss", "sv"])("starts in %s on a device set to it", code => {
  expect(languageFor(code)).toBe(code);
});

it("starts in English for a language it does not have", () => {
  expect(languageFor("xx")).toBe("en");
});
