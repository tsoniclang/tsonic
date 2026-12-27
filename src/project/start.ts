import { concat } from "../platform/format.js";
import { JavaScriptFile } from "./files.js";
import type { JavaScriptExport } from "./manifest.js";

export const startPath = "start.mjs";

// Node reads the name of a source map when it compiles a module, so the maps are switched on before the module is loaded.
// A package can name the file as its command.
const head = "#!/usr/bin/env node\nimport { setSourceMapsSupport } from \"node:module\";\n";
const maps = "setSourceMapsSupport(true, { nodeModules: true });\n";

// The file that loads the module with `main` and calls it. If `main` gives a task, the file waits for its outcome as a promise.
export function startModule(main: JavaScriptExport, waits: boolean): JavaScriptFile {
    const loads = concat(concat("const { ", main.name), concat(concat(" } = await import(\"./", main.module), "\");\n"));
    const call = concat(waits ? "await " : "", concat(main.name, "();\n"));
    return new JavaScriptFile(startPath, concat(concat(head, maps), concat(loads, call)), null, "");
}
