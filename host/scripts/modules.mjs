export function requireModule(name) {
    if (typeof name !== "string" || !name.split("/").every(part => /^[\p{ID_Start}_][\p{ID_Continue}-]*$/u.test(part))) {
        throw Error("invalid module path " + String(name));
    }
}

export function validateSources({ sources = {}, internal = [] }) {
    if (!sources || typeof sources !== "object" || ![Object.prototype, null].includes(Object.getPrototypeOf(sources))) {
        throw Error("Expected consumer sources by module");
    }
    const seen = new Set();
    for (const [name, path] of Object.entries(sources)) {
        requireModule(name);
        if (typeof path !== "string" || !/^[^./\\]+\.ts$/u.test(path.split("/").at(-1))) {
            throw Error("Expected shared Tsonic source for " + name);
        }
        if (seen.has(path)) throw Error("Repeated consumer source " + path);
        seen.add(path);
    }
    if (!Array.isArray(internal) || new Set(internal).size !== internal.length) {
        throw Error("Expected distinct internal modules");
    }
    for (const name of internal) requireModule(name);
}

export function packageModules(shared, operations, { sources = new Map(), internal = [] }) {
    const modules = new Set(operations.map(row => row.parts.join("/")));
    const first = new Set(), occupied = new Set();
    function reserve(name) {
        const key = name.normalize("NFC").toLowerCase();
        if (occupied.has(key)) throw Error("Conflicting consumer module " + name);
        occupied.add(key);
        first.add(key.split("/")[0]);
    }
    for (const name of modules) reserve(name);
    for (const [name, contents] of sources) {
        reserve(name);
        modules.add(name);
        shared.set("src/" + name + ".ts", contents);
    }
    for (const name of internal) {
        if (!modules.has(name)) throw Error("Unknown internal module " + name);
    }
    let folder = "wire";
    for (let suffix = 1; first.has(folder); suffix++) folder = "wire" + suffix;
    return folder;
}
