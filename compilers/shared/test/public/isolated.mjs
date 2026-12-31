// Runs the package in a context without Node, files or a console. Only this linker reads files.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, SourceTextModule } from "node:vm";

const index = import.meta.resolve("@tsonic/host"),
    root = new URL("./", index).href;
const context = createContext({ TextDecoder });
const loaded = new Map();

function load(identifier) {
    assert.ok(identifier.startsWith(root), identifier);
    if (!loaded.has(identifier)) {
        loaded.set(
            identifier,
            new SourceTextModule(readFileSync(new URL(identifier), "utf8"), { context, identifier }),
        );
    }
    return loaded.get(identifier);
}

const bytes = text => "new Uint8Array([" + new TextEncoder().encode(text) + "])";
const client = new SourceTextModule(
    `
    import * as api from "@tsonic/host";
    function check(bytes) {
        const project = api.createProject(false);
        api.limitSource(project, 1, 1024, 256, 10);
        api.limitAnalysis(project, 128, 100000, 10);
        api.limitEvaluation(project, 1000, 50, 65536);
        api.addModule(project, "client", "entry", bytes);
        api.addRoot(project, "client", "entry");
        return api.checkSource(project);
    }
    const accepted = check(${bytes("export function run(): int32 { return 42; }")});
    const refused = check(${bytes("export function run(): int32 { return false; }")});
    export const answer = [api.programEntries(accepted.assembly.program).map(entry => entry.name), refused.diagnostics.map(row => row.code)];
`,
    { context },
);
await client.link((specifier, parent) => {
    if (parent === client && specifier === "@tsonic/host") {
        return load(index);
    }
    assert.match(specifier, /^\.{1,2}\//);
    return load(new URL(specifier, parent.identifier).href);
});
await client.evaluate();
console.log(JSON.stringify(client.namespace.answer));
