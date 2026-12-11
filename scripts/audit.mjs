// Gate de dependencias para CI. `npm audit` no tiene allowlist nativa y hoy
// reporta advisories high en dependencias Node de Mesh que no se embeben en el
// bundle del navegador. Este script falla ante cualquier high/critical nuevo y
// verifica que los paquetes exceptuados sigan fuera del bundle.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

// Advisories high conocidos, todos en dependencias Node/CI de @meshsdk/core.
// Se revisan en cada actualización de Mesh; si aparece uno nuevo, el gate falla.
const ALLOWED_HIGH = new Set([
  "GHSA-x8mw-p69m-v3mx", // @fastify/busboy (Node/CI)
  "GHSA-vrm6-8vpv-qv8q", // undici (Node/CI)
  "GHSA-v9p9-hfj2-hcw8", // undici (Node/CI)
  "GHSA-2m5v-pch6-74hx", // undici (Node/CI)
  "GHSA-qrxm-fqhp-jwvm", // undici (Node/CI)
  "GHSA-vxpw-j846-p89q", // undici (Node/CI)
]);

// Si alguno de estos paquetes aparece en el bundle, la excepción deja de ser
// válida y el gate falla.
const NODE_ONLY_PACKAGES = ["undici", "@fastify/busboy"];

const fail = (message) => {
  console.error(`[audit] ${message}`);
  process.exit(1);
};

const run = spawnSync(npm, ["audit", "--json", "--omit=dev"], {
  cwd: root,
  encoding: "utf8",
  maxBuffer: 20 * 1024 * 1024,
  timeout: 120_000,
});

if (!run.stdout || !run.stdout.trim().startsWith("{")) {
  fail(`npm audit no devolvió JSON (exit ${run.status}).\n${run.stderr ?? ""}`);
}

let report;
try {
  report = JSON.parse(run.stdout);
} catch (error) {
  fail(`No pude parsear npm audit: ${error.message}`);
}

const counts = report.metadata?.vulnerabilities ?? {};
const highOrCritical = [];

for (const [name, vuln] of Object.entries(report.vulnerabilities ?? {})) {
  const severity = vuln.severity;
  if (severity !== "high" && severity !== "critical") continue;
  const advisories = (vuln.via ?? [])
    .filter(
      (entry) =>
        typeof entry === "object" &&
        entry !== null &&
        (entry.severity === "high" || entry.severity === "critical"),
    )
    .map((entry) => {
      const url = typeof entry.url === "string" ? entry.url : "";
      const match = url.match(/GHSA-[a-z0-9-]+/i);
      return match?.[0] ?? entry.source ?? "sin-id";
    });
  highOrCritical.push({ name, severity, advisories });
}

const disallowed = highOrCritical.filter(({ severity, advisories }) => {
  if (severity === "critical") return true;
  if (advisories.length === 0) return true;
  return !advisories.every((id) => ALLOWED_HIGH.has(id));
});

// La excepción solo vale si los paquetes Node-only no llegaron al bundle.
const bundle = join(root, "dist", "_astro");
if (existsSync(bundle)) {
  const files = readdirSync(bundle).filter((file) => file.endsWith(".js"));
  for (const file of files) {
    const text = readFileSync(join(bundle, file), "utf8");
    for (const pkg of NODE_ONLY_PACKAGES) {
      if (text.includes(pkg)) {
        fail(`El paquete Node-only "${pkg}" apareció en dist/_astro/${file}.`);
      }
    }
  }
}

console.log(
  `[audit] ${counts.info ?? 0} info, ${counts.low ?? 0} low, ` +
    `${counts.moderate ?? 0} moderate, ${counts.high ?? 0} high, ` +
    `${counts.critical ?? 0} critical`,
);

for (const { name, severity, advisories } of highOrCritical) {
  console.log(`[audit] ${severity} ${name}: ${advisories.join(", ") || "sin id"}`);
}

if (disallowed.length > 0) {
  const list = disallowed
    .map(({ name, severity, advisories }) => `- ${severity} ${name}: ${advisories.join(", ")}`)
    .join("\n");
  fail(`Advisories high/critical no exceptuados:\n${list}`);
}

console.log("[audit] OK: sin high/critical fuera de la allowlist.");
