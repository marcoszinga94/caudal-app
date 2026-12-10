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
writeFileSync(target, `${header}export const blueprint: unknown = ${json};\n`);
console.log("[blueprint] embebido en src/lib/cardano/blueprint.generated.ts");
