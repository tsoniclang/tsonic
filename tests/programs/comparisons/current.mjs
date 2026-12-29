// Compiles projects with a compiler that has the interface of this repository and a backend.
import { readFile } from "node:fs/promises";
import { link } from "./providers.mjs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build, outcomeOf } from "../../../compilers/shared/test/cases/current.mjs";

function select(api, program, choices, { roots, exports }) {
    const modules = api.programModules(program);
    const position = ([instance, module]) =>
        modules.findIndex(row => row.instance === instance && row.module === module);
    if (Array.isArray(exports)) {
        for (const name of exports) {
            api.selectName(choices, position(roots[0]), name);
        }
        return;
    }
    const chosen = new Set(exports.roots.map(position));
    for (const [i, entry] of api.programEntries(program).entries()) {
        if (chosen.has(entry.root)) {
            api.selectEntry(choices, i);
        }
    }
}

// Selection belongs to the backend. Native links for shared cases come
// from its ordinary case adapter, also for overloads and the test clock.
export function adapted(api, publish, { prepared, providers, emitted }, links) {
    return {
        prepare: project => build(api, project),
        check: input => api.checkSource(input),
        outcome: result => outcomeOf(api, result),
        accepted: result => result.program !== null,
        emit({ program }, project) {
            const choices = api.createChoices(),
                options = api.createOptions(project.worker);
            select(api, program, choices, project);
            const request = prepared(api, program, choices);
            let native = false;
            if (project.providers.length) {
                link(api, options, providers(api, request), project.providers);
            } else if (links) {
                native = links(request, options);
            }
            const output = emitted(api, request, options);
            return { exports: output.exports, publish: path => publish(path, output, native) };
        },
    };
}

export async function current(folder) {
    const at = name => join(resolve(folder), name),
        load = name => import(pathToFileURL(at(name)));
    const [api, project, adapter] = await Promise.all([
        load("dist/index.js"),
        load("scripts/project.mjs"),
        load("test/support/adapter.mjs"),
    ]);
    return adapted(
        api,
        async (path, output, native) => {
            const extra = new Map();
            if (native) {
                extra.set("boundary.mjs", await readFile(at("test/support/boundary.mjs")));
            }
            await project.write(path, output, { runtime: at("dist/runtime"), extra });
        },
        project,
        adapter.links,
    );
}
