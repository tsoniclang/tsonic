import { copyFile, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { join, relative, resolve } from "node:path";
import { buildClient } from "../../bootstrap/client.mjs";
import { compile } from "@tsonic/host/build";
import { operations, source, symbol } from "./operations.mjs";

const parent = resolve(".temp");
await mkdir(parent, {recursive:true});
const root = await mkdtemp(join(parent,"reader-"));
const path = "observations.ts";
const owners = !process.argv.includes("--public");
const linked = process.argv[3] && await import(pathToFileURL(resolve(process.argv[3])));
const options = linked ? linked.target : {};
const fields = {};
const contract = await operations();
const stages = process.argv.includes("--stages");
if (stages) {
    const available = new Set([
        "ChargeSite", "Diagnostic", "Diagnostics", "EvaluationLimits", "ExternalModule", "ExternalOperation",
        "ExternalParameter", "InputIssue", "LimitIssue", "Location", "ModuleKey", "ModuleMapping", "ProjectLimits",
        "ProjectRoot", "RelatedSites", "SourceInput", "SourceProject", "Span",
    ]);
    contract.classes = contract.classes.filter(name => available.has(name));
    contract.methods = contract.methods.filter(method => available.has(method.owner));
}
const text = source(contract, stages ? "@index" : "@tsonic/host");
await writeFile(join(root,path), text);
const files = new Map([[path, text]]);
const mappings = new Map();
if (owners) {
    const { probes } = await import("../owners/probes.mjs");
    const extra = await probes((name, file) => mappings.set(name, file));
    files.set("owners.ts", extra.text);
    await writeFile(join(root,"owners.ts"), extra.text);
    contract.methods.push(...extra.methods);
    Object.assign(fields,extra.fields);
}
const directory = join(root, "compiler");
const entries = stages
    ? await buildClient([...files.keys()].map(file => relative(process.cwd(), join(root, file))), directory)
    : await compile(directory, root, {
        instance: "test/reader",
        ...options,
        bridges: [...(options.bridges ?? []), ...files.keys()],
        async extend(add,map) {
            if (options.extend) await options.extend(add,map);
            for (const [file, contents] of files) add(file, Buffer.from(contents));
            for (const [name, file] of mappings) map(name, file);
        }
    });
const modules = new Map(entries.map(entry => [entry.name,entry.module]));
const bindings = [];
const modes = new Map(entries.map(entry => [entry.name,entry.parameters]));
for (const method of contract.methods) {
    const id = symbol(method);
    if (!modules.has(id)) throw Error("Missing reader export " + id);
    const output = method.result.replace(/^origins<(.+), this>$/, "$1").replace(/^borrow<(.+)>$/, "$1").replace(/ \| null$/, "");
    bindings.push({ id, owner:method.owner, name:method.name, factory:method.factory, output,
        constant:method.constant, modes:modes.get(id),
        defaults:method.args.flatMap((p,i) => p.optional ? [[i, p.id === "prelude" ? true : null]] : []) });
}
const lines = [...modules].map(([name,module]) => 'export { ' + name + ' } from "./compiler/' + module + '";');
lines.push('export * as platform from "./compiler/platform.mjs";');
lines.push("export const fields = " + JSON.stringify(fields) + ";");
lines.push("export const bindings = " + JSON.stringify(bindings) + ";");
await writeFile(join(root,"index.mjs"),lines.join("\n") + "\n");
await copyFile(new URL("views.mjs",import.meta.url), join(root,"views.mjs"));
await writeFile(join(parent,"reader.json"),JSON.stringify(root));
