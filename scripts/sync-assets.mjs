import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const src = join(root, "..", "pixel-112", "public");
const dest = join(root, "app");

if (!existsSync(join(src, "tools"))) {
  if (existsSync(join(dest, "tools", "index.html"))) {
    console.log("No sibling pixel-112/public found; using committed app/ assets.");
    process.exit(0);
  }
  throw new Error("找不到 app/tools，也找不到 ../pixel-112/public/tools");
}

rmSync(dest, { recursive: true, force: true });
mkdirSync(join(dest, "tools"), { recursive: true });
cpSync(join(src, "tools"), join(dest, "tools"), { recursive: true });
for (const file of ["checks.js", "yz.svg"]) {
  cpSync(join(src, file), join(dest, file));
}
console.log("Synced local tools into", dest);
