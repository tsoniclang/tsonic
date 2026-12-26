import * as api from "@tsonic/rust";

export const shared = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const { compiler } = await shared("current.mjs");

export function emit(program, root, names) {
    const options = api.createOptions();
    const wanted = new Set(names);
    api.programEntries(program).forEach(({ root: module, name }, index) => {
        if (root === module && wanted.has(name)) api.selectEntry(options, index);
    });
    const { project, diagnostic } = api.emitRust(program, options);
    if (diagnostic !== null) return { failed: diagnostic.code + " " + diagnostic.message };
    return project;
}

export function engine() { return compiler(api, emit); }
