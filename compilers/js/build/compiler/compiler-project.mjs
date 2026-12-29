import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { accepted, collect } from "../project.mjs";
import { targetSources } from "@tsonic/host/build";

const instance = "@tsonic/javascript";

// The portable inventory includes the exact text of the platform modules reviewed for this build.
async function inventory(input) {
    const spec = JSON.parse(await readFile(join(input, "project.json"), "utf8"));
    if (JSON.stringify(spec.sources) !== JSON.stringify(spec.roots) || spec.packageInstance !== "@tsonic/host") {
        throw new Error("Invalid portable inventory");
    }
    return spec;
}

// The compiler as a project. Every file is a root, so all bodies are checked. `combined` adds the files of this repository.
async function compilerProject(api, input, combined) {
    const spec = await inventory(input),
        host = spec.packageInstance;
    const declared = new Map(spec.modules.map(row => [row.source, row.text]));
    if (declared.size !== spec.modules.length) {
        throw new Error("Duplicate platform declaration");
    }
    const roots = [],
        mappings = new Map();
    const add = (owner, path, bytes) => roots.push({ instance: owner, module: path, bytes, named: null });
    for (const path of spec.sources) {
        if (!/^(?:[a-z0-9-]+\/)*[a-z0-9-]+\.ts$/.test(path)) {
            throw new Error("Invalid portable root " + path);
        }
        const bytes = await readFile(join(input, "src", path));
        if (declared.has(path) && !bytes.equals(Buffer.from(declared.get(path)))) {
            throw new Error("Changed platform declaration " + path);
        }
        add(host, path, bytes);
        declared.delete(path);
    }
    if (declared.size !== 0) {
        throw new Error("Incomplete platform declarations");
    }
    if (combined) {
        await targetSources(
            new URL("../..", import.meta.url),
            (path, bytes) => add(instance, path, bytes),
            (specifier, path) => mappings.set(specifier, { instance: host, module: path }),
        );
    }
    // Every file is a root, so the only questions are the names `@folder/name` of the frontend.
    const library = (owner, specifier) => (owner === instance ? (mappings.get(specifier) ?? null) : null);
    const project = await collect(api, false, roots, { library });
    return {
        project,
        declarations: spec.modules,
        interfaces: combined
            ? [
                  [host, "index.ts"],
                  [instance, "src/index.ts"],
              ]
            : [[host, "index.ts"]],
    };
}

// Checks the compiler with `api`, a compiler of any generation, and emits it if there is a destination.
export async function compile(api, input, combined, runtime, destination) {
    const { project, declarations, interfaces } = await compilerProject(api, input, combined);
    const assembly = accepted(api, project);
    console.log(
        "Accepted",
        api.programModules(assembly.program).length,
        "modules",
        api.programEntries(assembly.program).length,
        "entries",
    );
    if (destination === undefined) {
        return;
    }
    const { generate } = await import("./generate.mjs");
    await generate(api, assembly, { declarations, interfaces }, runtime, destination);
}
