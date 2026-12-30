/**
 * Prepare env for build + Cloudflare Pages deploy.
 *
 * - Resolves NEXT_PUBLIC_ACCESS_KEY from `.env`, falling back to `.env.example`
 * - For production/preview deploy: ensures a real Turnstile widget and writes
 *   sitekey into `.env.production.local` (build-time) + Pages secret (runtime)
 * - Users do not need to keep Turnstile keys in `.env`
 *
 * Usage:
 *   node scripts/prepare-deploy-env.mjs
 *   node scripts/prepare-deploy-env.mjs --mode preview
 *   node scripts/prepare-deploy-env.mjs --mode production
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(".");
const ENV_PATH = path.join(ROOT, ".env");
const EXAMPLE_PATH = path.join(ROOT, ".env.example");
const PRODUCTION_LOCAL_PATH = path.join(ROOT, ".env.production.local");

const PLACEHOLDER_ACCESS = new Set([
  "",
  "your_secret_password_here",
  "changeme",
  "change-me",
]);

const TEST_SITEKEY = "1x00000000000000000000AA";
const TEST_SECRET = "1x0000000000000000000000000000000AA";

function arg(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

const mode = arg("mode", "production"); // production | preview | local
const projectName = arg("project", "office-website");
const widgetName = arg("widget-name", projectName);

function parseEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  const text = fs.readFileSync(filePath, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

function isPlaceholderAccess(value) {
  if (value == null) return true;
  return PLACEHOLDER_ACCESS.has(String(value).trim().toLowerCase());
}

function resolveAccessKey(userEnv, exampleEnv) {
  const candidates = [
    userEnv.NEXT_PUBLIC_ACCESS_KEY,
    userEnv.NEXT_PUBLIC_PASSWORD,
    userEnv.ACCESS_KEY,
    userEnv.PASSWORD,
  ];
  for (const c of candidates) {
    if (!isPlaceholderAccess(c)) return String(c).trim();
  }
  const fallback =
    exampleEnv.NEXT_PUBLIC_ACCESS_KEY ||
    exampleEnv.NEXT_PUBLIC_PASSWORD ||
    exampleEnv.ACCESS_KEY;
  if (!isPlaceholderAccess(fallback)) return String(fallback).trim();
  throw new Error(
    "No access key found. Set NEXT_PUBLIC_ACCESS_KEY in .env (or the default in .env.example).",
  );
}

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: opts.stdio || ["ignore", "pipe", "pipe"],
    shell: process.platform === "win32",
    env: { ...process.env, ...(opts.env || {}) },
  });
}

function wranglerJson(args) {
  const output = run(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["wrangler", ...args, "--json"],
  );
  const startObj = output.indexOf("{");
  const startArr = output.indexOf("[");
  let start = -1;
  if (startObj >= 0 && startArr >= 0) start = Math.min(startObj, startArr);
  else start = Math.max(startObj, startArr);
  if (start < 0) {
    throw new Error(`No JSON in wrangler output:\n${output.slice(0, 500)}`);
  }
  return JSON.parse(output.slice(start));
}

function putPagesSecret(key, value) {
  const isWin = process.platform === "win32";
  execFileSync(
    isWin ? "npx.cmd" : "npx",
    ["wrangler", "pages", "secret", "put", key, "--project-name", projectName],
    {
      encoding: "utf8",
      input: value,
      shell: isWin,
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
  console.log(`Pages secret set: ${key}`);
}

function listTurnstileWidgets() {
  try {
    const data = wranglerJson(["turnstile", "widget", "list"]);
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.result)) return data.result;
    if (Array.isArray(data?.widgets)) return data.widgets;
    return [];
  } catch (err) {
    console.warn("turnstile widget list failed:", err.message || err);
    return [];
  }
}

function createTurnstileWidget(domains) {
  const args = [
    "turnstile",
    "widget",
    "create",
    widgetName,
    "--mode",
    "managed",
    "--json",
  ];
  for (const d of domains) {
    args.push("--domain", d);
  }
  return wranglerJson(args);
}

function getTurnstileWidget(sitekey) {
  return wranglerJson(["turnstile", "widget", "get", sitekey]);
}

function updateTurnstileDomains(sitekey, domains) {
  const args = ["turnstile", "widget", "update", sitekey, "--json"];
  for (const d of domains) {
    args.push("--domain", d);
  }
  return wranglerJson(args);
}

function ensureTurnstile(domains) {
  const widgets = listTurnstileWidgets();
  const existing = widgets.find((w) => w.name === widgetName);

  if (existing?.sitekey) {
    const full = getTurnstileWidget(existing.sitekey);
    const sitekey = full.sitekey || existing.sitekey;
    const secret = full.secret;
    if (!secret) {
      throw new Error(
        `Turnstile widget ${sitekey} has no secret in API response; recreate it.`,
      );
    }
    const have = new Set(full.domains || existing.domains || []);
    const missing = domains.filter((d) => !have.has(d));
    if (missing.length) {
      console.log(`Updating Turnstile domains (+${missing.join(", ")})`);
      updateTurnstileDomains(sitekey, [...have, ...domains]);
    }
    return { sitekey, secret, reused: true };
  }

  const created = createTurnstileWidget(domains);
  const sitekey = created.sitekey || created.result?.sitekey;
  const secret = created.secret || created.result?.secret;
  if (!sitekey || !secret) {
    throw new Error(
      `Turnstile create did not return sitekey/secret: ${JSON.stringify(created)}`,
    );
  }
  return { sitekey, secret, reused: false };
}

function writeProductionLocal(vars) {
  const lines = [
    "# Generated by scripts/prepare-deploy-env.mjs — do not commit.",
    `# mode=${mode}`,
    ...Object.entries(vars).map(([k, v]) => `${k}=${v}`),
    "",
  ];
  fs.writeFileSync(PRODUCTION_LOCAL_PATH, lines.join("\n"), "utf8");
  console.log(`Wrote ${path.basename(PRODUCTION_LOCAL_PATH)}`);
}

function main() {
  const userEnv = parseEnvFile(ENV_PATH);
  const exampleEnv = parseEnvFile(EXAMPLE_PATH);
  const accessKey = resolveAccessKey(userEnv, exampleEnv);

  console.log(`Access key source: ${fs.existsSync(ENV_PATH) && !isPlaceholderAccess(userEnv.NEXT_PUBLIC_ACCESS_KEY || userEnv.ACCESS_KEY) ? ".env" : ".env.example fallback"}`);

  if (mode === "local") {
    writeProductionLocal({
      NEXT_PUBLIC_ACCESS_KEY: accessKey,
      NEXT_PUBLIC_TURNSTILE_SITE_KEY:
        userEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY || TEST_SITEKEY,
      TURNSTILE_SECRET_KEY: userEnv.TURNSTILE_SECRET_KEY || TEST_SECRET,
    });
    console.log("Local mode: using test Turnstile keys unless provided in .env");
    return;
  }

  const domainMap = {
    "office-website-ltd": [
      "ltd.ycz.me",
      "office-website-ltd.pages.dev",
      "preview.office-website-ltd.pages.dev",
    ],
    "office-website": [
      "o.ycz.me",
      "office-website-3yq.pages.dev",
      "preview.office-website-3yq.pages.dev",
    ],
  };
  const domains =
    domainMap[projectName] ||
    [`${projectName}.pages.dev`, `preview.${projectName}.pages.dev`];

  const skipTurnstile = process.argv.includes("--skip-turnstile");

  writeProductionLocal({
    NEXT_PUBLIC_ACCESS_KEY: accessKey,
  });

  // Runtime secrets for Pages Functions (access gate)
  putPagesSecret("ACCESS_KEY", accessKey);
  putPagesSecret("PASSWORD", accessKey);

  if (!skipTurnstile) {
    console.log(`Ensuring Turnstile widget for: ${domains.join(", ")}`);
    const { sitekey, secret, reused } = ensureTurnstile(domains);
    console.log(`Turnstile ${reused ? "reused" : "created"}: ${sitekey}`);
    // Rebuild production local with sitekey for Next build
    writeProductionLocal({
      NEXT_PUBLIC_ACCESS_KEY: accessKey,
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: sitekey,
    });
    putPagesSecret("TURNSTILE_SECRET_KEY", secret);
  } else {
    console.log("Skipped Turnstile (--skip-turnstile)");
  }

  console.log("Deploy env ready.");
}

main();
