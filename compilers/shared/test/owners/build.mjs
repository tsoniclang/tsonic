// Compiles the functions that the tests of single stages call, and lists how to call them.
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { buildClient } from "../../bootstrap/client.mjs";
import { symbol } from "./operations.mjs";
import { probes } from "./probes.mjs";

const parent = resolve(".temp");
await mkdir(parent, { recursive: true });
const root = await mkdtemp(join(parent, "owners-"));
const { methods, fields, text } = await probes();
await writeFile(join(root, "owners.ts"), text);
const entries = await buildClient([relative(process.cwd(), join(root, "owners.ts"))], join(root, "compiler"));
const modules = new Map(entries.map(entry => [entry.name, entry.module]));
const modes = new Map(entries.map(entry => [entry.name, entry.parameters]));
const bindings = methods.map(method => {
    const id = symbol(method);
    if (!modules.has(id)) {
        throw Error("Missing export " + id);
    }
    const output = method.result
        .replace(/^origins<(.+), this>$/, "$1")
        .replace(/^borrow<(.+)>$/, "$1")
        .replace(/ \| null$/, "");
    return {
        id,
        owner: method.owner,
        name: method.name,
        factory: method.factory,
        output,
        constant: method.constant,
        modes: modes.get(id),
        defaults: method.args.flatMap((input, i) => (input.optional ? [[i, null]] : [])),
    };
});
const lines = [...modules].map(([name, module]) => "export { " + name + ' } from "./compiler/' + module + '";');
lines.push(
    'export * as platform from "./compiler/platform.mjs";',
    "export const fields = " + JSON.stringify(fields) + ";",
    "export const bindings = " + JSON.stringify(bindings) + ";",
);
await writeFile(join(root, "index.mjs"), lines.join("\n") + "\n");
await writeFile(join(parent, "owners.json"), JSON.stringify(root));
