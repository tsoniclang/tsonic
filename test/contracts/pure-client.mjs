import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, SourceTextModule } from "node:vm";

const index = import.meta.resolve("@tsonic/host");
const root = new URL("./", index).href;
const context = createContext({ TextDecoder });
const loaded = new Map();

function load(identifier) {
    assert.ok(identifier.startsWith(root), identifier);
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
    import { checkSource, EvaluationLimits, ModuleKey, ProjectLimits, ProjectRoot, SourceInput, SourceProject } from "@tsonic/host";
    const key = new ModuleKey("client", "entry");
    const limits = new ProjectLimits(1, 1024, 256, 10, 128, 100000, 10, new EvaluationLimits(1000, 50, 65536));
    const bytes = new Uint8Array([${[...new TextEncoder().encode(example)]}]);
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
    assert.match(specifier, /^\.{1,2}\//);
    return load(new URL(specifier, parent.identifier).href);
});
await client.evaluate();
console.log(JSON.stringify(client.namespace.answer));
