import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const skip = new Set(["node_modules", ".next", "out", "public", "dist", ".git"]);

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (/\.(tsx|ts)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

let changed = 0;
for (const file of walk(root)) {
  const rel = path.relative(root, file).replace(/\\/g, "/");
  if (rel === "hooks/use-i18n.ts") continue;

  const original = fs.readFileSync(file, "utf8");
  if (!original.includes("useExtracted") || !original.includes("next-intl")) {
    continue;
  }

  let next = original.replace(
    /import\s*\{\s*useExtracted\s*\}\s*from\s*["']next-intl["']\s*;?/g,
    'import { useExtracted } from "@/hooks/use-i18n";',
  );

  next = next.replace(
    /import\s*\{([^}]*)\}\s*from\s*["']next-intl["']\s*;?/g,
    (match, inner) => {
      if (!/\buseExtracted\b/.test(inner)) return match;
      const parts = inner
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      const rest = parts.filter((p) => p !== "useExtracted");
      const lines = [];
      if (rest.length) {
        lines.push(`import { ${rest.join(", ")} } from "next-intl";`);
      }
      lines.push('import { useExtracted } from "@/hooks/use-i18n";');
      return lines.join("\n");
    },
  );

  if (next !== original) {
    fs.writeFileSync(file, next);
    changed += 1;
    console.log("fixed", rel);
  }
}

console.log(`changed ${changed}`);
