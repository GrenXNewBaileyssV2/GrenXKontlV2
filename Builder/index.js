import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mods = {};

for (const file of fs.readdirSync(__dirname)) {
  if (!file.endsWith(".js") || file === "index.js") continue;
  const name = file.replace(/\.js$/, "");
  const m = await import(`./${file}`);
  mods[name] = m.default || m;
}

export default mods;
