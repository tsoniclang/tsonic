import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { createContext, SourceTextModule } from "node:vm";

const index = import.meta.resolve("@tsonic/host");
const root = new URL("./", index).href;
const reader = pathToFileURL(join(JSON.parse(readFileSync(".temp/reader.json","utf8")), "views.mjs")).href;
const readerRoot = new URL("./", reader).href;
const context = createContext({ TextDecoder });
const loaded = new Map();

function load(identifier) {
    assert.ok(identifier.startsWith(root) || identifier.startsWith(readerRoot), identifier);
    if (!loaded.has(identifier)) {
        const source = readFileSync(new URL(identifier), "utf8");
        loaded.set(identifier, new SourceTextModule(source, { context, identifier }));
    }
    return loaded.get(identifier);
}

// The only file reads belong to this linker. No globals for Node, IO or
// compilation tools are available to the caller or the checked package.
const example = "const result: int32 = 6 * 7; export function main(): void {}";
const client = new SourceTextModule(`
    import { checkSource, EvaluationLimits, ModuleKey, ProjectLimits, ProjectRoot, SourceInput, SourceProject } from "reader";
    import * as api from "@tsonic/host";
    const key = new ModuleKey("client", "entry");
    const limits = new ProjectLimits(1, 1024, 256, 10, 128, 100000, 10, new EvaluationLimits(1000, 50, 65536));
    const bytes = new Uint8Array([${[...new TextEncoder().encode(example)]}]);
    const id = api.moduleKey("client", "entry");
    const budget = api.projectLimits(1, 1024, 256, 10, 128, 100000, 10, 1000, 50, 65536);
    const app = api.application(id,[api.source(id, "entry.ts", bytes, null)],[],budget,true);
    const checked = api.checkSource(app);
    if (api.outcomeKind(checked) !== "Accepted" || api.entryName(checked,0) !== "main") throw Error("Package check failed");
    const input = new SourceInput(key, "entry.ts", "entry.ts", bytes);
    const project = new SourceProject(ProjectRoot.application(key), [input], [], limits);
    const program = checkSource(project).program();
    const source = program.source(program.root().module()).value();
    const first = source.node(source.root()).value().children().at(0);
    const value = program.use(first, program.contexts(first).value().at(0)).value().constant();
    export const answer = [program.entry(program.root().entry()).value().name(), value.kind(), value.low()];
`, { context });
await client.link((specifier, parent) => {
    if (parent === client && specifier === "@tsonic/host") return load(index);
    if (parent === client && specifier === "reader") return load(reader);
    assert.match(specifier, /^\.{1,2}\//);
    return load(new URL(specifier, parent.identifier).href);
});
await client.evaluate();
console.log(JSON.stringify(client.namespace.answer));
