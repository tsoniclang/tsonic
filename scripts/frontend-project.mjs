// Export the portable library and its typed caller for an isolated rebuild.
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { frontend } from "../bootstrap/project.mjs";

if (process.argv.length !== 3) throw new Error("Usage: node scripts/frontend-project.mjs NEW_DIRECTORY");
const output = resolve(process.argv[2]);
const { files, spec } = await frontend();
await mkdir(output);
for (const { path, bytes } of files) {
    const file = join(output, "src", path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes, { flag: "wx" });
}
await copyFile(new URL("../bootstrap/input.ts", import.meta.url), join(output, "input.ts"));
await writeFile(join(output, "project.json"), JSON.stringify(spec, null, 2) + "\n", { flag: "wx" });
