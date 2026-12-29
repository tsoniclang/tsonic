import { catalog } from "./catalog.mjs";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { unpack } from "./archive.mjs";
import { declarations } from "./declarations.mjs";
import { emit, writeCompiler } from "./emit.mjs";
import { loadCompiler } from "./load.mjs";
import { contract, describe } from "./project.mjs";
import { runtime } from "./runtime.mjs";

const host = "@tsonic/host",
    owner = "client";
const shared = fileURLToPath(new URL("../", import.meta.url));
const sources = join(shared, "src");

// Check and emit a client with just the modules reachable from its entry files.
// A relative path belongs to the client's package. `@folder/name` is a file of the frontend.
export async function buildClient(clients, compiled, { contracts = [], hostRoots = [] } = {}) {
    const { clientImports } = await import("../scripts/client-imports.mjs");
    const archive = await unpack(dirname(compiled));
    const [api, provider] = await Promise.all([loadCompiler(archive), runtime(archive)]);
    const platform = await catalog(api, dirname(compiled));
    const externals = new Map(declarations(platform).map(module => [join(sources, module.source), module]));
    for (const module of contracts) {
        externals.set(resolve(module.source), module);
    }
    const files = new Map(),
        mapped = new Map();
    async function add(instance, path, location) {
        const name = instance + " " + path;
        if (files.has(name)) {
            return;
        }
        const external = externals.get(location);
        const bytes = external ? Buffer.from(external.text) : await readFile(location);
        files.set(name, { instance, path, bytes, external });
        for (const target of clientImports(location, bytes)) {
            if (target.startsWith(".")) {
                const next = join(dirname(path), target).replace(/\.js$/, ".ts");
                await add(instance, next, instance === host ? join(shared, next) : resolve(next));
            } else if (target.startsWith("@")) {
                const next = join("src", target.slice(1) + ".ts");
                mapped.set(target, next);
                await add(host, next, join(shared, next));
            }
        }
    }
    for (const client of clients) {
        await add(owner, client, resolve(client));
    }
    for (const root of hostRoots) {
        await add(host, root, join(shared, root));
    }
    const list = [...files.values()].sort((a, b) => (a.instance + a.path < b.instance + b.path ? -1 : 1));
    const keys = list.map(file => api.moduleKey(file.instance, file.path));
    const inputs = list.map((file, i) =>
        api.source(keys[i], file.path, file.bytes, contract(api, keys[i], file.external)),
    );
    const mappings = [...mapped].map(([name, path]) => api.mapModule(owner, name, api.moduleKey(host, path)));
    const limits = api.projectLimits(4096, 67108864, 4000000, 10000, 512, 500000000, 100000, 10000000, 256, 33554432);
    const result = api.checkSource(api.library(keys, inputs, mappings, limits, false));
    if (api.outcomeKind(result) !== "Accepted") {
        throw Error(describe(api, result));
    }
    const entryRoots = clients.map(client => list.findIndex(file => file.instance === owner && file.path === client));
    for (const path of hostRoots) {
        entryRoots.push(list.findIndex(file => file.instance === host && file.path === path));
    }
    const output = emit(api, { result, entryRoots, target: null, hostRoot: null }, provider);
    return writeCompiler(compiled, output, provider);
}

// roots belong to the client package. hostRoots name shared fixtures from the compiler root.
export async function compileClient(client, { roots = [], ...options } = {}) {
    await mkdir(resolve(".temp"), { recursive: true });
    const compiled = join(await mkdtemp(resolve(".temp/client-")), "output");
    const entries = await buildClient([client, ...roots], compiled, options);
    const exports = {};
    for (const { module, name } of entries) {
        exports[name] = (await import(pathToFileURL(join(compiled, module))))[name];
    }
    return exports;
}
