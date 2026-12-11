// Copia el blueprint de on-chain a un módulo TypeScript para que el frontend
// pueda derivar los scripts sin leer archivos en runtime.
//
//   blueprint/plutus.json  ->  src/lib/cardano/blueprint.generated.ts
//
// Si el blueprint no existe todavía (on-chain sin build), genera un módulo con
// `blueprint = null` para que la app degrade con un mensaje claro.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const source = resolve(root, "blueprint/plutus.json");
const target = resolve(root, "src/lib/cardano/blueprint.generated.ts");

const header =
  "// Generado por scripts/bundle-blueprint.mjs. No editar a mano.\n" +
  "// Regenerar con: npm run bundle-blueprint\n\n";

mkdirSync(dirname(target), { recursive: true });

if (!existsSync(source)) {
  writeFileSync(target, `${header}export const blueprint: unknown = null;\n`);
  console.warn(
    "[blueprint] no hay blueprint/plutus.json; copialo desde el repo de contratos.",
  );
  process.exit(0);
}

const json = readFileSync(source, "utf8").trim();

let data;
try {
  data = JSON.parse(json);
} catch (error) {
  console.error(`[blueprint] JSON inválido: ${error.message}`);
  process.exit(1);
}

if (!data || !Array.isArray(data.validators) || data.validators.length === 0) {
  console.error("[blueprint] el blueprint no tiene validadores.");
  process.exit(1);
}

// Emitimos una cadena JSON y la parseamos en runtime: evita interpolar JSON
// crudo como objeto literal (__proto__, propiedades especiales).
const literal = JSON.stringify(JSON.stringify(data));
writeFileSync(target, `${header}export const blueprint: unknown = JSON.parse(${literal});\n`);
console.log("[blueprint] embebido en src/lib/cardano/blueprint.generated.ts");
