// Shared calls use the actual runtime. This operation stays pending until the loop runs again.
import * as api from "@tsonic/mojo";
import { boundaryFiles, linkBoundary } from "./boundary.mjs";
import { targetFiles } from "./target.mjs";
import { runJoined } from "./join.mjs";

export const turn = "turn#later";

export function linkTurn(options) {
    api.linkFunction(options, turn, "support", "", "later");
    api.linkNeeds(options, false, true, "");
}

export function emit(program, root, names) {
    const options = api.createOptions(), wanted = new Set(names);
    api.programEntries(program).forEach((entry, position) => { if (entry.root === root && wanted.has(entry.name)) api.selectEntry(options, position); });
    if (api.externals(program).some(({ id }) => id === turn)) linkTurn(options);
    const used = linkBoundary(program, options);
    const { project, diagnostic } = api.emitMojo(program, options);
    return diagnostic === null ? { files: boundaryFiles(project.files, used), exports: project.manifest.exports } : { failed: diagnostic.code + " " + diagnostic.message };
}

export const runAll = (rows, warnings) => runJoined(rows.map(({ name, output, calls }) =>
    ({ name, ...output, calls, warnings: warnings?.get(name) })));

const { compiler } = await import(new URL("../test/cases/current.mjs", import.meta.resolve("@tsonic/host/build")));

export function engine() {
    const current = compiler(api, emit);
    return { ...current, prepare: project => current.prepare(targetFiles(project)) };
}
