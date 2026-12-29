import { build, targetInputs } from "@tsonic/host/build";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = new URL("../", import.meta.url);
const writer = resolve(process.argv[2] ?? "../../compilers/rust");
const target = targetInputs(pathToFileURL(writer + "/"));
const reader = targetInputs(root);
const declarations = await readFile(join(writer, "compiler/target.d.ts"), "utf8");
const projection = await readFile(new URL("compiler/reader.d.ts", root), "utf8");

// The bootstrap selects definitions of one target root. Create that root in
// memory. The writer checkout is never edited or loaded as a separate compiler.
const imports = `import { checkedOperations as projectEntries, checkedShape as projectShape,
    checkedFailure as projectFailure, type CheckedFailure, checkedAliases as projectAliases, type NamedShape, type Operation, type Shape } from "./program-reader.js";`;
const exports = `
export function checkedFailure(program: Program, instance: string, module: string, factory: string): CheckedFailure | null {
    return projectFailure(program, instance, module, factory);
}
export function checkedAliases(program: Program): List<NamedShape> { return projectAliases(program); }
export function checkedOperations(program: Program): List<Operation> { return projectEntries(program); }
export function checkedShape(program: Program, index: uint32): Shape { return projectShape(program, index); }
`;

async function extend(add, map) {
    const modules = new Map();
    const link = (name, path) => {
        if (modules.has(name) && modules.get(name) !== path) {
            throw Error("Conflicting import " + name);
        }
        modules.set(name, path);
    };
    await target.extend((path, bytes, external) => {
        if (path === "src/index.ts") {
            const entry = [imports, bytes.toString(), exports].join("\n");
            add("src/host-entries.ts", Buffer.from(entry), null);
        } else {
            add(path, bytes, external);
        }
    }, link);
    await reader.extend((path, bytes, external) => {
        if (external) {
            return;
        } // The writer supplied the identical shared format declaration.
        if (path !== "src/index.ts") {
            throw Error("Undeclared reader module " + path);
        }
        add("src/program-reader.ts", bytes, null);
    }, link);
    for (const [name, path] of modules) {
        map(name, path);
    }
}

await mkdir(".temp", { recursive: true });
const types = join(await mkdtemp(".temp/entries-"), "host.d.ts");
await writeFile(types, declarations + "\n" + projection);
await build({
    bootstrap: "sha512-/k8CRiofrOlihJ9TpxLUo8OscfWUnYDb1yuzSTvTWq/aNxQLVeQLLvVfzuDv4QuRqiTg6eDSTboIi6HM6rAT/A==",
    roots: ["src", "compiler", "scripts", join(writer, "src"), join(writer, "compiler")],
    instance: "@tsonic/checked-program-reader",
    ...target,
    extend,
    target: "src/host-entries.ts",
    types,
});
