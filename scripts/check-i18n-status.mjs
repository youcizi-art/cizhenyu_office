import fs from "node:fs";
const en = JSON.parse(fs.readFileSync("messages/en.json", "utf8"));
function f(o, p = "", a = {}) {
  for (const [k, v] of Object.entries(o || {})) {
    const n = p ? `${p}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) f(v, n, a);
    else a[n] = v;
  }
  return a;
}
const ef = f(en);
const rows = [];
for (const file of fs.readdirSync("messages").filter((x) => x.endsWith(".json") && x !== "en.json")) {
  const flat = f(JSON.parse(fs.readFileSync(`messages/${file}`, "utf8")));
  let same = 0,
    miss = 0,
    tr = 0;
  for (const [k, v] of Object.entries(ef)) {
    if (flat[k] === undefined) miss++;
    else if (flat[k] === v) same++;
    else tr++;
  }
  rows.push({
    file,
    tr,
    same,
    miss,
    pct: Math.round((tr / Object.keys(ef).length) * 100),
  });
}
rows.sort((a, b) => a.pct - b.pct);
console.log("en", Object.keys(ef).length);
for (const r of rows) {
  console.log(
    r.file.padEnd(12),
    String(r.pct).padStart(3) + "%",
    "tr=" + r.tr,
    "sameEn=" + r.same,
    "miss=" + r.miss,
  );
}
