// Emission and execution of the shared library cases on Node.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import * as api from "@tsonic/javascript";
import { write } from "../../scripts/project.mjs";

const { caseFolder } = await import(new URL("../test/cases/emitted.mjs", import.meta.resolve("@tsonic/host/build")));

export function links(program, options) {
    const functions = api.externals(program);
    if (functions.some(({ id }) => id === "turn#later")) {
        api.linkFunction(options, "turn#later", "function", "node:timers/promises", "named", "setImmediate");
        api.linkValue(options, "task", 1);
        api.linkValue(options, "same", 0);
    }
    const native = functions.filter(({ id }) => id.startsWith("boundary#"));
    for (const { id, method } of native) {
        const operation = id.slice("boundary#".length);
        const make = operation.endsWith(".constructor");
        const name = make ? operation.split(".")[0] : operation.split(".").at(-1);
        const symbol = name === "abs(int32)" ? "magnitude" : name === "abs(boolean)" ? "truth" : name;
        api.linkFunction(options, id, make ? "native new" : "native", "./boundary.mjs", method && !make ? "object" : "named", symbol);
    }
    return native.length !== 0;
}

export async function emit(program, root, names) {
    const options = api.createOptions(false);
    for (const name of names) api.selectName(options, root, name);
    const native = links(program, options);
    const { project, diagnostic, internal } = api.emitJavaScript(program, options);
    if (diagnostic !== null) return { failed: diagnostic.code + " " + diagnostic.message + (internal ? ": " + internal.cause.message : "") };
    const folder = join(await caseFolder(), "out");
    const extra = new Map();
    if (native) extra.set("boundary.mjs", await readFile(new URL("./boundary.mjs", import.meta.url)));
    await write(folder, project, { runtime: "dist/runtime", extra });
    return { folder, exports: project.exports };
}
