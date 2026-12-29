// Shared calls use the actual runtime. This operation stays pending until the loop runs again.
import * as api from "@tsonic/mojo";
import { boundaryFiles, linkBoundary } from "./boundary.mjs";
import { targetFiles } from "./target.mjs";
import { runJoined } from "./join.mjs";

export const turn = site => site.instance === "app" && site.source === "turn" && site.name === "later";

export function linkTurn(options, id) {
    api.linkFunction(options, id, "support", "", "later");
    api.linkNeeds(options, false, true, "");
}

export function linkDriver(program, options) {
    const linked = new Set();
    for (const site of api.externalClasses(program)) {
        if (site.name === "Executor" && site.instance === "driver") {
            api.linkClass(options, site.id, "native.loop", "Executor");
            linked.add(site.id);
        }
    }
    return linked;
}

export function emit(program, root, names) {
    const options = api.createOptions();
    for (const name of names) {
        api.selectName(options, root, name);
    }
    const later = api.externals(program).find(turn);
    if (later) {
        linkTurn(options, later.id);
    }
    const used = linkBoundary(program, options, linkDriver(program, options));
    const { project, diagnostic } = api.emitMojo(program, options);
    return diagnostic === null
        ? { files: boundaryFiles(project.files, used), exports: project.manifest.exports }
        : { failed: diagnostic.code + " " + diagnostic.message };
}

export const runAll = (rows, warnings) =>
    runJoined(rows.map(({ name, output, calls }) => ({ name, ...output, calls, warnings: warnings?.get(name) })));

const { compiler } = await import(new URL("../test/cases/current.mjs", import.meta.resolve("@tsonic/host/build")));

const { addFrame, addExecutor } = await import(
    new URL("../test/program/entry/executor.mjs", import.meta.resolve("@tsonic/host/build"))
);

export function checkWithDriver(project) {
    addFrame(api, project);
    addExecutor(api, project);
    return api.checkSource(project);
}

export function engine() {
    const current = compiler({ ...api, checkSource: checkWithDriver }, emit);
    return { ...current, prepare: project => current.prepare(targetFiles(project)) };
}
