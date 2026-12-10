// Loads every module so syntax and import errors show up before a deploy.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

for (const dir of ["src/lib", "src/functions"]) {
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".js"))) {
    await import(pathToFileURL(join(dir, file)).href);
    console.log(`ok ${dir}/${file}`);
  }
}
