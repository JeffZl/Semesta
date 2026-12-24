// Copies the Chinese font from its npm package to public/, where only Chinese pages link to it.
// Runs after every install, so the files are not kept in Git.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = new URL("../node_modules/@fontsource-variable/noto-sans-sc/", import.meta.url);
const target = new URL("../public/fonts/noto-sans-sc/", import.meta.url);

if (existsSync(source)) {
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  for (const name of ["index.css", "files", "LICENSE"]) {
    cpSync(new URL(name, source), fileURLToPath(new URL(name, target)), { recursive: true });
  }
}
