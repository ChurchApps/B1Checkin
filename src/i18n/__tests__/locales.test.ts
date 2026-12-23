import fs from "fs";
import path from "path";

type Texts = Record<string, Record<string, string>>;
const dir = path.join(__dirname, "..", "locales");
const read = (file: string): Texts => JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
const en = read("en.json");
const placeholders = (text: string) => (text.match(/{{\w+}}/g) || []).sort();

// Texting parents moved to B1Admin; these strings are left over and no screen shows them.
const unused = /^(page|noProvider)/;

describe.each(fs.readdirSync(dir).filter(f => f.endsWith(".json") && f !== "en.json"))("%s", file => {
  const texts = read(file);

  it.each(["a11y", "activity", "checkout", "diagnostics", "print", "printerStatus", "station"])("translates %s", section => {
    for (const key of Object.keys(en[section]).filter(k => !unused.test(k))) {
      expect([key, texts[section][key]]).toEqual([key, expect.stringMatching(/\S/)]);
      expect([key, placeholders(texts[section][key])]).toEqual([key, placeholders(en[section][key])]);
    }
  });
});
