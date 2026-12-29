import { fileURLToPath } from "node:url";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { identity, platformFiles, verifyImport } from "./files.mjs";

if (process.argv.length !== 4) {
    throw new Error("Usage: node build/platform/verify.mjs INPUT NEW_RUNTIME");
}
const source = resolve(process.argv[2]);
const directory = resolve(process.argv[3]);
const manifest = JSON.parse(await readFile(join(source, "project.json"), "utf8"));
const reviewed = identity(manifest.modules);
const files = await platformFiles(fileURLToPath(new URL("../../dist/compiler", import.meta.url)));
await mkdir(directory);
await mkdir(join(directory, "platform"));
for (const [name, contents] of files) {
    await writeFile(join(directory, name), contents, { flag: "wx" });
}
const evidence = await verifyImport(directory, reviewed);
await writeFile(join(directory, "evidence.json"), JSON.stringify(evidence, null, 2) + "\n", { flag: "wx" });
console.log(
    "Verified inert Node import",
    process.version,
    Object.keys(evidence.symbols).length,
    "exports",
    reviewed.dependencyClosure,
);
