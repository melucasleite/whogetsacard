// Downloads Google's libaddressinput country data (the dataset Chrome and
// Android use for address forms) and writes the compact rules file the app
// reads. Run with `yarn address-data` when you want to refresh it.
//
// Data: https://github.com/google/libaddressinput (CC-BY 4.0).

import { writeFile } from "node:fs/promises";

const BASE = "https://chromium-i18n.appspot.com/ssl-address/data";
const OUT = new URL("../lib/address/rules.json", import.meta.url);

async function get(path) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${BASE}${path}`);
      if (!res.ok) throw new Error(`${res.status} for ${path}`);
      return await res.json();
    } catch (error) {
      if (attempt === 4) throw error;
      await new Promise((r) => setTimeout(r, 500 * attempt));
    }
  }
}

const split = (value) => (value ? value.split("~") : []);
const names = new Intl.DisplayNames(["en"], { type: "region" });

const index = await get("");
const codes = split(index.countries);
const rules = {};

const queue = [...codes];
await Promise.all(
  Array.from({ length: 12 }, async () => {
    for (let code = queue.shift(); code; code = queue.shift()) {
      const d = await get(`/${code}`);
      const keys = split(d.sub_keys);
      const subNames = split(d.sub_names);
      const subLatin = split(d.sub_lnames);
      const rule = { name: names.of(code) ?? d.name };
      if (d.fmt) rule.fmt = d.fmt;
      if (d.lfmt) rule.lfmt = d.lfmt;
      if (d.require) rule.require = d.require;
      if (d.upper) rule.upper = d.upper;
      if (d.zip) rule.zip = d.zip;
      if (d.zipex) rule.zipex = d.zipex.split(",")[0];
      if (d.state_name_type) rule.stateLabel = d.state_name_type;
      if (d.locality_name_type) rule.cityLabel = d.locality_name_type;
      if (d.sublocality_name_type) rule.districtLabel = d.sublocality_name_type;
      if (d.zip_name_type) rule.zipLabel = d.zip_name_type;
      if (keys.length) {
        // [key, local name, latin name]; empty strings when they equal the key.
        rule.subs = keys.map((key, i) => [
          key,
          subNames[i] && subNames[i] !== key ? subNames[i] : "",
          subLatin[i] && subLatin[i] !== key ? subLatin[i] : "",
        ]);
      }
      rules[code] = rule;
    }
  }),
);

const sorted = Object.fromEntries(
  Object.keys(rules)
    .sort()
    .map((code) => [code, rules[code]]),
);
await writeFile(OUT, JSON.stringify(sorted) + "\n");
console.log(`Wrote ${Object.keys(sorted).length} countries to ${OUT.pathname}`);
