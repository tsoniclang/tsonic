import { boundary } from "./boundary/links.mjs";
import * as api from "@tsonic/rust";

export const shared = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const { compiler, build } = await shared("current.mjs");
const { limits } = await shared("read.mjs");

export function sourceProject(application) {
    return build(api, { modules: [], roots: [], maps: [], library: !application, limits });
}

export function emit(program, root, names) {
    const options = api.createOptions();
    const wanted = new Set(names);
    api.programEntries(program).forEach(({ root: module, name }, index) => {
        if (root === module && wanted.has(name)) api.selectEntry(options, index);
    });
    const support = boundary(program, options);
    const { project, diagnostic } = api.emitRust(program, options);
    if (diagnostic !== null) return { failed: diagnostic.code + " " + diagnostic.message };
    return support === null ? project : { ...project, support };
}

export function engine() { return compiler(api, emit); }
