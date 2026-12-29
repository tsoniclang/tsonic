// Emission and execution of the shared library cases on Node.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import * as api from "@tsonic/javascript";
import { prepared, providers, write } from "../../build/project.mjs";

const { caseFolder } = await import(new URL("../test/cases/emitted.mjs", import.meta.resolve("@tsonic/host/build")));

const { frameSource, withCaseDriver } = await import(
    new URL("../test/program/entry/executor.mjs", import.meta.resolve("@tsonic/host/build"))
);

// Install the selected driver before the first library seals the sources.
export const caseAPI = withCaseDriver(api, frameSource);

// The module cases name these operations in their own declarations.
function fixtureName(source, name, method) {
    if (source === "native.ts" && name === "get") {
        return method ? "echo" : "forward";
    }
    if (source === "native.ts" && name === "pass") {
        return "same";
    }
    if (source === "entry" && name === "read") {
        return "truth";
    }
    return name === "abs(int32)" ? "magnitude" : name === "abs(boolean)" ? "truth" : name;
}

export function links(request, options) {
    const functions = providers(api, request);
    const later = functions.find(
        site =>
            site.id === "turn#later" || (site.instance === "app" && site.source === "turn" && site.name === "later"),
    );
    if (later) {
        api.linkFunction(
            options,
            later.id,
            "function",
            api.libraryExport("node:timers/promises", "named", "setImmediate"),
        );
        api.linkValue(options, "task", 1);
        api.linkValue(options, "same", 0);
    }
    // The retention control forwards its owned input unchanged.
    const forward = functions.find(
        site =>
            site.id === "entry#foreign" ||
            (site.instance === "app" && site.source === "entry" && site.name === "foreign"),
    );
    if (forward) {
        api.linkFunction(options, forward.id, "native", api.libraryExport("./boundary.mjs", "named", "same"));
    }
    const native = functions.filter(
        site =>
            site.id.startsWith("boundary#") ||
            (site.instance === "driver" && site.source === "executor.ts") ||
            (site.instance === "app" &&
                (site.source === "boundary" ||
                    site.source === "native.ts" ||
                    (site.source === "entry" && site.name === "read"))),
    );
    for (const { id, method, name: declared, constructs, declaringClass, source } of native) {
        const operation = id.startsWith("boundary#")
            ? id.slice("boundary#".length)
            : constructs
              ? declaringClass
              : declared;
        const make = constructs || operation.endsWith(".constructor");
        const name = make ? operation.split(".")[0] : operation.split(".").at(-1);
        const symbol = fixtureName(source, name, method);
        api.linkFunction(
            options,
            id,
            make ? "native new" : "native",
            api.libraryExport("./boundary.mjs", method && !make ? "object" : "named", symbol),
        );
    }
    return forward !== undefined || native.length !== 0;
}

export async function emit(program, root, names) {
    const options = api.createOptions(false);
    const choices = api.createChoices();
    for (const name of names) {
        api.selectName(choices, root, name);
    }
    const request = prepared(api, program, choices);
    const native = links(request, options);
    const { project, diagnostic, internal } = api.emitJavaScript(request, options);
    if (diagnostic !== null) {
        return { failed: diagnostic.code + " " + diagnostic.message + (internal ? ": " + internal.cause.stack : "") };
    }
    const folder = join(await caseFolder(), "out");
    const extra = new Map();
    if (native) {
        extra.set("boundary.mjs", await readFile(new URL("./boundary.mjs", import.meta.url)));
    }
    await write(folder, project, { runtime: "dist/runtime", extra });
    return { folder, exports: project.exports };
}
