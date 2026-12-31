import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { compilerModule } from "./load.mjs";

// The build tool only serializes the selected files. The running compiler
// chooses the module graph, representation, names and binding conventions.
export function emit(api, { result, entryRoots, target, hostRoot }, provider) {
    const program = api.checkedProgram(result);
    const evidence = api.nodeEvidence(provider.artifact, provider.dependencyClosure, provider.witness);
    const remaining = new Set(Object.keys(provider.platform));
    const bindings = [];
    for (let i = 0, count = api.declarationCount(result); i < count; ++i) {
        const item = api.nodeProvider(program, i, evidence);
        if (!item) {
            continue;
        }
        const symbol = item.binding.symbol;
        const implementation = provider.platform[symbol];
        if (!remaining.delete(symbol) || typeof implementation !== "function" || implementation.length !== item.arity) {
            throw Error("Invalid platform operation " + symbol);
        }
        bindings.push(item.binding);
    }
    // A client has no compiler entry and uses only a part of the platform.
    if (hostRoot === null) {
        remaining.clear();
    }
    if (target === null) {
        for (const key of ["concat", "decimal", "binaryDigits", "integerDigits"]) {
            remaining.delete(key);
        }
    }
    if (remaining.size) {
        throw Error("Unused platform operations " + [...remaining]);
    }
    const selected = [];
    for (let i = 0, count = api.entryCount(result); i < count; ++i) {
        for (const root of entryRoots) {
            const entry = api.publicEntry(program, i, root);
            if (entry !== null) {
                selected.push(entry);
            }
        }
    }
    const output = api.emitJavaScript(program, api.nodeOptions(selected, bindings, []));
    if (output.diagnostic !== null) {
        const { code, message } = output.diagnostic;
        const site = api.diagnosticSite(output.diagnostic);
        throw Error([code, message, site && site.source + "@" + site.start].filter(Boolean).join(" "));
    }
    return { project: output.project, site: binding => api.bindingSite(program, binding) };
}

export async function writeCompiler(directory, { project, site }, provider) {
    await mkdir(directory);
    const write = (file, bytes) => writeFile(join(directory, file), bytes, { flag: "wx" });
    for (const file of project.files) {
        if (!compilerModule(file.path)) {
            throw Error("Invalid compiler file " + file.path);
        }
        await mkdir(dirname(join(directory, file.path)), { recursive: true });
        await write(file.path, file.text);
    }
    await mkdir(join(directory, "platform"));
    for (const [path, bytes] of provider.files) {
        await write(path, bytes);
    }
    const entries = project.exports.map(({ module, name, parameters, result }) => ({
        module,
        name,
        parameters,
        result,
    }));
    const bindings = project.bindings.map(binding => {
        const { source, start } = site(binding);
        const { revision, specifier, symbol, convention, evidence } = binding;
        const { artifact, dependencyClosure, importOnlyRun, inert, profile } = evidence;
        return {
            source,
            start,
            revision,
            specifier,
            symbol,
            convention,
            evidence: { artifact, dependencyClosure, importOnlyRun, inert, profile },
        };
    });
    const manifest = { profile: "Node", launcher: project.launcher, entries, bindings };
    await write("manifest.json", JSON.stringify(manifest, null, 2) + "\n");
    return entries;
}
