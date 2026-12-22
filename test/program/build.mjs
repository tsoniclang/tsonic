import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { unpack } from "../../bootstrap/archive.mjs";
import { declarations } from "../../bootstrap/declarations.mjs";
import { loadCompiler } from "../../bootstrap/load.mjs";
import { writeCompiler } from "../../bootstrap/emit.mjs";
import { check, describe } from "../../bootstrap/project.mjs";
import { runtime } from "../../bootstrap/runtime.mjs";

// Compiles one client and the files it imports. The rest of the compiler need not be complete.
export async function compileClient(client) {
    await mkdir(resolve(".temp"), { recursive: true });
    const directory = await mkdtemp(resolve(".temp/client-"));
    const archive = await unpack(directory);
    const [api, provider] = await Promise.all([loadCompiler(archive), runtime(archive)]);
    const contracts = new Map(declarations().map(module => ["src/" + module.source, module]));
    const files = new Map();
    async function add(path) {
        if (files.has(path)) return;
        const external = contracts.get(path);
        const bytes = external ? Buffer.from(external.text) : await readFile(path);
        files.set(path, { path, bytes, external });
        for (const [, target] of bytes.toString().matchAll(/from "(\.[^"]+)"/g)) await add(join(dirname(path), target).replace(/\.js$/, ".ts"));
    }
    await add(client);
    const list = [...files.values()].sort((a, b) => a.path < b.path ? -1 : 1);
    const spec = { packageInstance: "test/client", roots: list.map(file => file.path) };
    const { result } = await check(api, { spec, files: list }, { standalone: true });
    if (api.outcomeKind(result) !== "Accepted") throw Error(describe(api, result));
    const program = api.checkedProgram(result);
    const evidence = api.nodeEvidence(provider.artifact, provider.dependencyClosure, provider.witness);
    const bindings = [];
    for (let i = 0; i < api.declarationCount(result); i += 1) {
        const item = api.nodeProvider(program, i, evidence);
        if (item) bindings.push(item.binding);
    }
    const root = spec.roots.indexOf(client), selected = [];
    for (let i = 0; i < api.entryCount(result); i += 1) {
        const entry = api.publicEntry(program, i, root);
        if (entry !== null) selected.push(entry);
    }
    const output = api.emitJavaScript(program, api.nodeOptions(selected, bindings, []));
    if (output.diagnostic !== null) throw Error(output.diagnostic.code + " " + output.diagnostic.message);
    const compiled = join(directory, "output");
    await writeCompiler(compiled, { project: output.project, site: binding => api.bindingSite(program, binding) }, provider);
    const exports = {};
    for (const { module, name } of output.project.exports) exports[name] = (await import(pathToFileURL(join(compiled, module))))[name];
    return exports;
}
