import { emitClient } from "./boundary/frame.mjs";
import { boundary } from "./boundary/links.mjs";
import * as api from "@tsonic/rust";

export const shared = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const { compiler, build } = await shared("current.mjs");
const { projectOf } = await shared("read.mjs");

const { caseFrame, withCaseDriver } = await import(
    new URL("../test/program/entry/executor.mjs", import.meta.resolve("@tsonic/host/build"))
);

export const caseApi = withCaseDriver(api, caseFrame);

export function sourceProject(application, text = null, imports = [], filename = "main.ts") {
    const instance = text === null ? "project" : "app";
    const modules = text === null ? [] : [{ instance, module: filename, text }];
    const roots = text === null ? [] : [[instance, filename]];
    const source = build(
        caseApi,
        projectOf({ modules, roots, library: !application, ambient: { [instance]: ["lang:all", ...imports] } }),
    );
    if (text !== null) {
        api.nativeEnding(source, ".rs");
    }
    return source;
}

export function emit(assembly, root, names) {
    const options = api.createOptions();
    for (const name of names) {
        api.selectNamedEntry(options, root, name);
    }
    const { project, diagnostic } = selected(assembly, options);
    return diagnostic === null ? project : { failed: diagnostic.code + " " + diagnostic.message };
}

export function selected(assembly, options) {
    const support = boundary(assembly.program, options);
    const { project, diagnostic } = emitClient(assembly, options);
    return { diagnostic, project: support && project ? { ...project, support } : project };
}

export function engine() {
    return compiler(caseApi, emit);
}
