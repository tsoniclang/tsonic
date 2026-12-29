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

const frameFunctions = new Set(["registerFrame", "wakeFrame", "stopFrame"]);
export const driverSite = site =>
    site.instance === "driver" && (site.name === "Executor" || frameFunctions.has(site.name));

export function linkDriver(program, options) {
    const linked = new Set();
    for (const site of api.externalClasses(program)) {
        if (driverSite(site)) {
            api.linkClass(options, site.id, "native.loop", "Executor");
            linked.add(site.id);
        }
    }
    for (const site of api.externals(program)) {
        if (driverSite(site)) {
            api.linkFunction(options, site.id, "support", "", site.name);
            if (site.name === "registerFrame") {
                api.linkCallback(options, 0, "support", "CasePoll");
                api.linkCallback(options, 1, "support", "CaseEnd");
            }
            api.linkNeeds(options, site.fails, false, "");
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

const { caseFrame, withCaseDriver } = await import(
    new URL("../test/program/entry/executor.mjs", import.meta.resolve("@tsonic/host/build"))
);

export const caseApi = withCaseDriver(api, caseFrame);

export function engine() {
    const current = compiler(caseApi, emit);
    return { ...current, prepare: project => current.prepare(targetFiles(project)) };
}
