// Shared calls use the actual runtime. This operation stays pending until the loop runs again.
import * as api from "@tsonic/mojo";
import { boundaryFiles, linkBoundary } from "./boundary.mjs";
import { targetFiles } from "./target.mjs";
import { runJoined } from "./join.mjs";

import { caseApi, linkDriver } from "./driver.mjs";
export { caseApi, linkDriver, driverSite } from "./driver.mjs";

export function emit(assembly, root, names) {
    const { program } = assembly;
    const options = api.createOptions();
    for (const name of names) {
        api.selectName(options, root, name);
    }
    const used = linkBoundary(program, options, linkDriver(program, options));
    const { project, diagnostic } = api.emitMojo(assembly, options);
    return diagnostic === null
        ? { files: boundaryFiles(project.files, used), exports: project.manifest.exports }
        : { failed: diagnostic.code + " " + diagnostic.message };
}

export const runAll = (rows, warnings) =>
    runJoined(rows.map(({ name, output, calls }) => ({ name, ...output, calls, warnings: warnings?.get(name) })));

const { compiler } = await import(new URL("../test/cases/current.mjs", import.meta.resolve("@tsonic/host/build")));

export function engine() {
    const current = compiler(caseApi, emit);
    return { ...current, prepare: project => current.prepare(targetFiles(project)) };
}
