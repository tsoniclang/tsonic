import * as api from "@tsonic/rust";
import { fileURLToPath } from "node:url";

const modulePath = JSON.stringify(fileURLToPath(new URL("./frame.rs", import.meta.url)));
export const frameModule = "\n#[path = " + modulePath + "]\npub mod case_driver;\n";
const native = new Map([
    ["registerFrame", ["register", ["Fn", "Fn", "direct"]]],
    ["wakeFrame", ["wake", ["direct"]]],
    ["stopFrame", ["stop", ["direct"]]],
    ["constructor", ["Executor::default", []]],
    ["enter", ["Executor::enter", ["&", "FnOnce(&,direct)"]]],
    ["close", ["Executor::close", ["&mut"]]],
]);

// Some link tests emit twice with the same options, adding a missing provider in between.
const installed = new WeakSet();

export function linkFrame(program, options, uniform) {
    if (installed.has(options)) {
        return;
    }
    installed.add(options);
    for (const site of api.externalClasses(program)) {
        if (site.instance === "driver" && site.source === "executor.ts" && site.name === "Executor") {
            api.linkClass(options, site.id, "crate::case_driver::Executor");
            api.linkTrait(options, site.id, "core::clone::Clone");
        }
    }
    for (const [i, site] of api.externals(program).entries()) {
        if (site.instance !== "driver" || !["frame.ts", "executor.ts"].includes(site.source)) {
            continue;
        }
        const [name, inputs] = native.get(site.name === "Executor" ? "constructor" : site.name);
        const path = "crate::case_driver::" + name;
        if (uniform) {
            api.linkFunction(options, site.id, path);
        } else {
            api.linkApplication(options, program, i, path);
        }
        for (const form of inputs) {
            api.linkValue(options, form);
        }
        api.linkValue(options, "direct");
        api.linkNeeds(options, site.fails ? "failure" : "none", null, null, "safe");
    }
}

export function emitUniform(assembly, options) {
    return emitClient(assembly, options, true);
}

export function emitClient(assembly, options, uniform = false) {
    linkFrame(assembly.program, options, uniform);
    const result = api.emitRust(assembly, options);
    const project = result.project;
    if (!project?.files.some(file => file.text.includes("crate::case_driver::"))) {
        return result;
    }
    const files = project.files.map(file => {
        if (file.path !== "lib.rs" && file.path !== "main.rs") {
            return file;
        }
        return { ...file, text: file.text + frameModule };
    });
    return { ...result, project: { ...project, files, frame: true } };
}
