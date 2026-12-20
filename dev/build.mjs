import { buildSync } from "esbuild";
import { writeFileSync, cpSync, mkdirSync, copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const dest = resolve(
  process.argv[2] || join(root, ".aws-sam", "preview", "ApiFunction"),
);
const src = join(dest, "src");
const out = join(src, "public");
mkdirSync(out, { recursive: true });
writeFileSync(
  join(dest, "api.mjs"),
  "export { handler } from './src/api.mjs';\n",
);
buildSync({
  entryPoints: [join(root, "dev", "identity.mjs")],
  platform: "node",
  format: "esm",
  bundle: true,
  outfile: join(src, "identity.mjs"),
});
for (const name of ["api.mjs", "common.mjs", "triage.mjs", "assets"])
  cpSync(join(root, "src", name), join(src, name), { recursive: true });
for (const name of ["index.html", "care.css", "winter-nav.png"])
  copyFileSync(join(root, "dev", name), join(out, name));
buildSync({
  entryPoints: [join(root, "dev", "app.jsx")],
  bundle: true,
  minify: true,
  jsx: "automatic",
  define: { __HOSTED__: "true" },
  outfile: join(out, "app.js"),
});
