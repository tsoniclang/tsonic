import { concat } from "../platform/format.js";
import { JavaScriptFile } from "./files.js";
import type { ExternalId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Selection } from "@program/targets/selection/selection";
import { kindVoid } from "@types/domains/domains";
import { codeTask } from "../selection/diagnostic.js";

function selected(program: Program, selection: Selection, external: ExternalId | null): boolean {
    return external === null || (external.position < program.externals() && selection.index.external(external));
}

export function checkDriver(program: Program, selection: Selection): Refusal | null {
    const driver = selection.driver;
    const executor = driver.executor;
    if (executor !== null && executor.position >= program.types.count()) {
        return new Refusal(codeTask, "Invalid executor type", null);
    }
    if (
        !selected(program, selection, driver.uncaught) ||
        !selected(program, selection, driver.host) ||
        !selected(program, selection, driver.claim)
    ) {
        return new Refusal(codeTask, "Missing selected driver external", null);
    }
    const start = driver.start;
    if (start === null) {
        return null;
    }
    if (start.position >= program.instances() || !selection.index.body(selection.bodies.instance(start))) {
        return new Refusal(codeTask, "Missing selected driver start", null);
    }
    const signature = program.instance(start).signature;
    if (signature.receiver || signature.inputs.count !== 0 || !program.types.kind(signature.result).same(kindVoid)) {
        return new Refusal(codeTask, "Driver start must take no inputs and return void", null);
    }
    return null;
}

export const startPath = "start.mjs";

// Node reads the name of a source map when it compiles a module, so the maps are switched on before the module is loaded.
// A package can name the file as its command.
const head = '#!/usr/bin/env node\nimport { setSourceMapsSupport } from "node:module";\n';
const maps = "setSourceMapsSupport(true, { nodeModules: true });\n";

// The file that loads the module with `main` and calls it. If `main` gives a task, the file waits for its outcome as a promise.
export function startModule(path: string, name: string, waits: boolean): JavaScriptFile {
    const loads = concat(concat("const { ", name), concat(concat(' } = await import("./', path), '");\n'));
    const call = concat(waits ? "await " : "", concat(name, "();\n"));
    return new JavaScriptFile(startPath, concat(concat(head, maps), concat(loads, call)), null, "");
}
