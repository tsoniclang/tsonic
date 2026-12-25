// Compiles projects with a compiler that has the interface of this repository and a backend.
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build, outcomeOf } from "../cases/current.mjs";

function select(api, program, options, { roots, exports }) {
    const modules = api.programModules(program);
    const position = ([instance, module]) => modules.findIndex(row => row.instance === instance && row.module === module);
    if (Array.isArray(exports)) {
        for (const name of exports) api.selectName(options, position(roots[0]), name);
        return;
    }
    const chosen = new Set(exports.roots.map(position));
    for (const [i, entry] of api.programEntries(program).entries()) if (chosen.has(entry.root)) api.selectEntry(options, i);
}

function link(api, program, options, providers) {
    const place = ({ source, start }) => source + "@" + start;
    const ids = new Map(api.externals(program).map(site => [place(site), site.id]));
    for (const row of providers) {
        const id = ids.get(place(row));
        if (id !== undefined) api.linkFunction(options, id, "native", row.specifier, "named", row.symbol);
    }
}

// `api` has the functions of the compiler, and `publish` writes an output into a new folder. A backend has it in `scripts/project.mjs`.
export function adapted(api, publish) {
    return {
        prepare: project => build(api, project),
        check: input => api.checkSource(input),
        outcome: result => outcomeOf(api, result),
        accepted: result => result.program !== null,
        emit({ program }, project) {
            const options = api.createOptions(project.worker);
            select(api, program, options, project);
            link(api, program, options, project.providers);
            const { project: output, diagnostic } = api.emitJavaScript(program, options);
            if (output === null) return { refused: diagnostic.code, message: diagnostic.message };
            return { exports: output.exports, publish: path => publish(path, output) };
        },
    };
}

export async function current(folder) {
    const at = name => join(resolve(folder), name), load = name => import(pathToFileURL(at(name)));
    const [api, { write }] = await Promise.all([load("dist/index.js"), load("scripts/project.mjs")]);
    return adapted(api, (path, output) => write(path, output, { runtime: at("dist/runtime") }));
}
