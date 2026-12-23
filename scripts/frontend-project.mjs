// Writes the frontend for a rebuild without this repository: its sources, and in project.json the modules with functions
// without a body. Each of these has its text and the rules of its functions by their names, as in a `<name>.rules.json`.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { frontend } from "../bootstrap/project.mjs";
import { namesOf } from "../bootstrap/statements.mjs";

if (process.argv.length !== 3) throw new Error("Usage: node scripts/frontend-project.mjs NEW_DIRECTORY");
const output = resolve(process.argv[2]);
// The compilers that read this know the names of the language. Only 0.2.0 needs the imports.
const { files, spec } = await frontend(undefined, undefined, false);
await mkdir(output);
for (const { path, bytes } of files) {
    const file = join(output, "src", path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes, { flag: "wx" });
}
const modules = spec.modules.map(row => ({ source: row.source, text: row.text, rules: Object.fromEntries(namesOf(row).named.map(({ name, facts }) => [name, facts])) }));
await writeFile(join(output, "project.json"), JSON.stringify({ ...spec, modules }, null, 2) + "\n", { flag: "wx" });
